package co.cupo.parking.report;

import co.cupo.parking.recommendation.Freshness;
import co.cupo.parking.recommendation.RecommendationService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.live.LiveUpdates;
import co.cupo.model.Models.ParkingLot;
import co.cupo.model.Models.Zone;
import co.cupo.persist.EventLog;
import co.cupo.persist.OccupancyEvent;
import co.cupo.persist.EventRepo;
import co.cupo.util.RateLimiter;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Reportes de conductores ("hay cupo" / "está lleno"), estilo Waze. Cada dispositivo cuenta una vez por lugar
 * (vale su reporte más reciente) y el peso baja con el tiempo. Un reporte que contradice un dato fresco del
 * auxiliar o de la talanquera pesa la mitad. Se descartan los que vienen de lejos del lugar.
 */
@Service
public class ReportService {
    /** Distancia máxima entre el conductor y el lugar que reporta. */
    static final double MAX_METERS = 300;
    private static final long WINDOW_MIN = 30;

    public record Rep(String device, boolean hasSpace, Instant at) {}
    public record Summary(int yes, int no, double net, Instant lastAt) {
        public int count() { return yes + no; }
        static final Summary EMPTY = new Summary(0, 0, 0, null);
    }

    public static class TooFar extends RuntimeException { public TooFar(String m) { super(m); } }
    public static class TooMany extends RuntimeException { public TooMany(String m) { super(m); } }

    private final ParkingStore store;
    private final EventLog events;
    private final EventRepo repo;
    private final LiveUpdates live;
    private final RateLimiter limiter;
    private final Map<String, List<Rep>> recent = new ConcurrentHashMap<>();

    public ReportService(ParkingStore store, EventLog events, EventRepo repo, LiveUpdates live, RateLimiter limiter) {
        this.store = store;
        this.events = events;
        this.repo = repo;
        this.live = live;
        this.limiter = limiter;
    }

    static String key(String kind, int id) { return kind + ":" + id; }

    /** Registra un reporte y devuelve el resumen actualizado del lugar. */
    public Summary report(String kind, int id, boolean hasSpace, Double lat, Double lng, String deviceId) {
        if (deviceId == null || deviceId.isBlank() || deviceId.length() > 64) throw new TooFar("Falta el identificador del dispositivo.");
        double[] at = position(kind, id);
        String name = nameOf(kind, id);
        if (lat == null || lng == null) throw new TooFar("Necesito tu ubicación para recibir el reporte.");
        if (RecommendationService.haversineMeters(lat, lng, at[0], at[1]) > MAX_METERS)
            throw new TooFar("Estás muy lejos de ese lugar para reportarlo.");
        if (!limiter.tryAcquire("rep:" + deviceId + ":" + key(kind, id), 1, 120_000))
            throw new TooMany("Ya reportaste este lugar hace poco. Gracias.");
        if (!limiter.tryAcquire("rep:" + deviceId, 30, 3_600_000))
            throw new TooMany("Llegaste al límite de reportes por hora.");

        List<Rep> list = recent.computeIfAbsent(key(kind, id), k -> new ArrayList<>());
        synchronized (list) {
            list.removeIf(r -> r.device.equals(deviceId));
            list.add(new Rep(deviceId, hasSpace, Instant.now()));
        }
        OccupancyEvent e = new OccupancyEvent("conductor", kind, id);
        e.occupied = !hasSpace;
        e.deviceId = deviceId;
        e.lat = lat;
        e.lng = lng;
        events.save(e);

        Summary s = summary(kind, id);
        live.broadcast("Conductor: " + (hasSpace ? "hay cupo" : "está lleno") + " en " + name + ".");
        if (!hasSpace && s.no() == 2) live.alert(("zone".equals(kind) ? "zona-" : "parqueadero-") + id, name + " se llenó, según conductores.");
        return s;
    }

    /** Resumen de los últimos 30 min, con el peso por antigüedad y la regla de contradicción. */
    public Summary summary(String kind, int id) {
        List<Rep> list = recent.get(key(kind, id));
        if (list == null) return Summary.EMPTY;
        Boolean official = officialFree(kind, id);
        int yes = 0, no = 0;
        double net = 0;
        Instant last = null;
        synchronized (list) {
            list.removeIf(r -> Duration.between(r.at, Instant.now()).toMinutes() > WINDOW_MIN);
            for (Rep r : list) {
                double w = Math.exp(-Duration.between(r.at, Instant.now()).toSeconds() / 60.0 / 15.0);
                if (official != null && official != r.hasSpace) w *= 0.5;
                net += r.hasSpace ? w : -w;
                if (r.hasSpace) yes++; else no++;
                if (last == null || r.at.isAfter(last)) last = r.at;
            }
        }
        return new Summary(yes, no, net, last);
    }

    /** Si el auxiliar o la talanquera dieron un dato en los últimos 10 min: true = hay cupo, false = lleno; null = no hay dato fresco. */
    private Boolean officialFree(String kind, int id) {
        synchronized (store) {
            if ("zone".equals(kind)) {
                Zone z = store.zone(id);
                if ("auxiliar".equals(z.source()) && Freshness.ageMinutes(z.updatedAt()) <= 10) return z.free() > 0;
            } else {
                ParkingLot l = store.lot(id);
                if ("talanquera".equals(l.source) && Freshness.ageMinutes(l.updatedAt) <= 10) return l.free() > 0;
            }
        }
        return null;
    }

    /** Aportes de un dispositivo: cuántos esta semana y cuántos coincidieron con lo que reportó otro conductor. */
    public Map<String, Object> stats(String deviceId) {
        Instant since = Instant.now().minus(Duration.ofDays(7));
        List<OccupancyEvent> mine = repo.findByDeviceIdAndSourceAndTsAfter(deviceId, "conductor", since);
        int confirmed = 0;
        for (OccupancyEvent e : mine.stream().limit(50).toList()) {
            boolean coincide = repo.findByKindAndRefIdAndSourceAndTsAfter(e.kind, e.refId, "conductor", e.ts.minus(Duration.ofMinutes(10)))
                    .stream().anyMatch(o -> !deviceId.equals(o.deviceId) && o.occupied != null && o.occupied.equals(e.occupied)
                            && Duration.between(o.ts, e.ts).abs().toMinutes() <= 10);
            if (coincide) confirmed++;
        }
        return Map.of("weekReports", mine.size(), "weekConfirmed", confirmed);
    }

    private double[] position(String kind, int id) {
        synchronized (store) {
            if ("zone".equals(kind)) return store.zone(id).middle();
            if ("lot".equals(kind)) { ParkingLot l = store.lot(id); return new double[]{l.lat, l.lng}; }
        }
        throw new ParkingStore.NotFound("Tipo de lugar desconocido: " + kind);
    }

    private String nameOf(String kind, int id) {
        synchronized (store) {
            return "zone".equals(kind) ? store.zone(id).name : store.lot(id).name.split(" \\(")[0];
        }
    }
}
