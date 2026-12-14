package co.cupo.parking.recommendation;

import co.cupo.parking.store.ParkingStore;
import co.cupo.persist.OccupancySnapshot;
import co.cupo.persist.SnapshotRepo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Histórico real por hora: una foto cada 10 min de las cuadras y parqueaderos con datos "en vivo" (auxiliar,
 * talanquera o conductores) y, con eso, la probabilidad histórica de que haya cupo a cierta hora y tipo de día.
 * Es un modelo sencillo (frecuencia suavizada), pensado para reemplazarse por uno entrenado cuando haya meses de datos.
 */
@Service
public class HistoryService {
    private static final Logger log = LoggerFactory.getLogger(HistoryService.class);
    private static final ZoneId MEDELLIN = ZoneId.of("America/Bogota");
    /** Con menos fotos que esto el histórico no se usa: sería inventar precisión. */
    public static final int MIN_SAMPLES = 10;

    public record Prior(double p, int n) {
        /** Cuánto pesa el histórico frente a la fórmula: crece con la cantidad de fotos. */
        public double weight() { return n / (n + 30.0); }
    }

    private record Key(String kind, int refId, boolean weekend, int hour) {}
    private record Cached(Optional<Prior> prior, long at) {}

    private final SnapshotRepo snapshots;
    private final ParkingStore store;
    private final ConcurrentHashMap<Key, Cached> cache = new ConcurrentHashMap<>();

    public HistoryService(SnapshotRepo snapshots, ParkingStore store) {
        this.snapshots = snapshots;
        this.store = store;
    }

    public static boolean isWeekend(ZonedDateTime t) {
        return t.getDayOfWeek() == DayOfWeek.SATURDAY || t.getDayOfWeek() == DayOfWeek.SUNDAY;
    }

    /** Probabilidad histórica de que haya al menos un cupo libre, para esa hora (±1 h) y tipo de día. */
    public Optional<Prior> prior(String kind, int refId, double hour, boolean weekend) {
        int h = ((int) Math.floor(hour) % 24 + 24) % 24;
        Key key = new Key(kind, refId, weekend, h);
        Cached c = cache.get(key);
        if (c != null && System.currentTimeMillis() - c.at < 300_000) return c.prior;
        Optional<Prior> result = Optional.empty();
        try {
            List<OccupancySnapshot> rows = snapshots.findByKindAndRefIdAndWeekendAndHourOfDayBetweenAndTsAfter(
                    kind, refId, weekend, Math.max(0, h - 1), Math.min(23, h + 1), Instant.now().minus(Duration.ofDays(56)));
            if (rows.size() >= MIN_SAMPLES) {
                long withFree = rows.stream().filter(r -> r.freeCount > 0).count();
                result = Optional.of(new Prior((withFree + 1.0) / (rows.size() + 2.0), rows.size()));
            }
        } catch (Exception e) {
            log.debug("Sin histórico: {}", e.getMessage());
        }
        cache.put(key, new Cached(result, System.currentTimeMillis()));
        return result;
    }

    /** Foto periódica: solo de lo que tiene datos reales y recientes, para que el histórico no se llene de ejemplos. */
    @Scheduled(fixedDelay = 600_000, initialDelay = 120_000)
    public void snapshot() {
        ZonedDateTime now = ZonedDateTime.now(MEDELLIN);
        try {
            synchronized (store) {
                for (var z : store.zones()) {
                    if (!"vivo".equals(Freshness.confidence(true, z.source(), z.updatedAt()))) continue;
                    save("zone", z.id, now, (int) z.free(), z.spots.size());
                }
                for (var l : store.lots()) {
                    if (!"vivo".equals(Freshness.confidence(l.live, l.source, l.updatedAt))) continue;
                    save("lot", l.id, now, l.free(), l.capacity);
                }
            }
        } catch (Exception e) {
            log.warn("No se pudo guardar la foto de ocupación: {}", e.getMessage());
        }
    }

    private void save(String kind, int refId, ZonedDateTime now, int free, int total) {
        OccupancySnapshot s = new OccupancySnapshot();
        s.ts = now.toInstant();
        s.kind = kind;
        s.refId = refId;
        s.hourOfDay = now.getHour();
        s.weekend = isWeekend(now);
        s.freeCount = free;
        s.totalCount = total;
        snapshots.save(s);
    }
}
