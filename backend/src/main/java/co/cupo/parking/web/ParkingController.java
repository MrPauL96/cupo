package co.cupo.parking.web;

import co.cupo.parking.geocode.GeocodeService;
import co.cupo.parking.recommendation.Freshness;
import co.cupo.parking.recommendation.RecommendationService;
import co.cupo.parking.report.ReportService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.parking.weather.WeatherService;
import co.cupo.model.Models.Destination;
import co.cupo.model.Models.ParkingLot;
import co.cupo.model.Models.Spot;
import co.cupo.model.Models.Zone;
import co.cupo.util.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ParkingController {
    private final ParkingStore store;
    private final RecommendationService recommendations;
    private final WeatherService weather;
    private final ReportService reports;
    private final GeocodeService geocode;
    private final RateLimiter limiter;
    private final String adminToken;

    public ParkingController(ParkingStore store, RecommendationService recommendations, WeatherService weather,
                             ReportService reports, GeocodeService geocode, RateLimiter limiter,
                             @Value("${cupo.admin-token:}") String adminToken) {
        this.store = store;
        this.recommendations = recommendations;
        this.weather = weather;
        this.reports = reports;
        this.geocode = geocode;
        this.limiter = limiter;
        this.adminToken = adminToken;
    }

    // ---------- DTOs ----------
    public record SpotDto(int index, boolean occupied, String plate, long minutes, boolean anomaly,
                          long estimatedFee, double lat, double lng) {}
    /** confidence: vivo | estimado | sin_dato. ageMinutes = -1 si no se sabe. */
    public record ZoneDto(int id, String area, String name, boolean bigTrees, long free, int total, List<SpotDto> spots,
                          String confidence, int ageMinutes, String source, int reportsYes, int reportsNo) {}
    public record LotDto(int id, String area, String name, double lat, double lng, int capacity, int free, boolean covered,
                         boolean live, String confidence, int ageMinutes, String source, Integer pricePer30,
                         int reportsYes, int reportsNo) {}
    public record OccupyRequest(String plate) {}
    public record PriceRequest(int pricePer30) {}

    ZoneDto toDto(Zone z) {
        List<SpotDto> spots = new ArrayList<>();
        for (int i = 0; i < z.spots.size(); i++) {
            Spot s = z.spots.get(i);
            double[] p = z.spotPosition(i);
            spots.add(new SpotDto(i, s.occupied, s.plate, s.minutes(), s.anomaly(),
                    s.occupied ? ParkingStore.fee(s.minutes()) : 0, p[0], p[1]));
        }
        var rep = reports.summary("zone", z.id);
        String source = z.source();
        var at = z.updatedAt();
        if (rep.count() > 0 && (at == null || rep.lastAt().isAfter(at))) { source = "conductor"; at = rep.lastAt(); }
        return new ZoneDto(z.id, z.area, z.name, z.bigTrees, z.free(), z.spots.size(), spots,
                Freshness.confidence(true, source, at), Freshness.ageMinutes(at), source, rep.yes(), rep.no());
    }

    LotDto toDto(ParkingLot l) {
        var rep = reports.summary("lot", l.id);
        String source = l.source;
        var at = l.updatedAt;
        if (rep.count() > 0 && (at == null || rep.lastAt().isAfter(at))) { source = "conductor"; at = rep.lastAt(); }
        String conf = Freshness.confidence(l.live, source, at);
        if (!l.live && rep.count() > 0) conf = "vivo";
        return new LotDto(l.id, l.area, l.name, l.lat, l.lng, l.capacity, l.free(), l.covered, l.live,
                conf, Freshness.ageMinutes(at), source, l.pricePer30, rep.yes(), rep.no());
    }

    // ---------- Consultas ----------
    @GetMapping("/zones")
    public List<ZoneDto> zones() {
        synchronized (store) { return store.zones().stream().map(this::toDto).toList(); }
    }

    @GetMapping("/lots")
    public List<LotDto> lots() {
        synchronized (store) { return store.lots().stream().map(this::toDto).toList(); }
    }

    @GetMapping("/destinations")
    public List<Destination> destinations() {
        return store.destinations();
    }

    /** Busca cualquier lugar del Valle de Aburrá por nombre (destinos del piloto y OpenStreetMap). */
    @GetMapping("/geocode")
    public List<GeocodeService.Place> geocode(@RequestParam String q, HttpServletRequest req) {
        if (!limiter.tryAcquire("geo:" + clientIp(req), 30, 60_000)) throw new ReportService.TooMany("Muchas búsquedas seguidas. Espera un momento.");
        return geocode.search(q);
    }

    @GetMapping("/weather")
    public Map<String, Object> weather() {
        return Map.of("rainExpected", weather.rainExpected(null));
    }

    /** Con lat y lng recomienda cerca de ese punto (lugar libre o "cerca de mí"); si no, usa el destino del piloto. */
    @GetMapping("/recommendations")
    public List<RecommendationService.Option> recommend(@RequestParam(defaultValue = "0") int destination,
                                                        @RequestParam(defaultValue = "10") int eta,
                                                        @RequestParam(required = false) Boolean rain,
                                                        @RequestParam(required = false) Double lat,
                                                        @RequestParam(required = false) Double lng,
                                                        @RequestParam(required = false) String name) {
        Destination d = lat != null && lng != null
                ? new Destination(-1, "otro", name == null || name.isBlank() ? "tu destino" : name, List.of(), lat, lng)
                : store.destination(destination);
        return recommendations.recommend(d, eta, weather.rainExpected(rain));
    }

    // ---------- App del auxiliar ----------
    @PostMapping("/zones/{zoneId}/spots/{index}/occupy")
    public SpotDto occupy(@PathVariable int zoneId, @PathVariable int index,
                          @RequestBody(required = false) OccupyRequest req) {
        store.occupy(zoneId, index, req == null ? null : req.plate());
        synchronized (store) { return toDto(store.zone(zoneId)).spots().get(index); }
    }

    @PostMapping("/zones/{zoneId}/spots/{index}/release")
    public Map<String, Object> release(@PathVariable int zoneId, @PathVariable int index) {
        return Map.of("fee", store.release(zoneId, index));
    }

    // ---------- Talanquera de parqueaderos privados ----------
    // Con CUPO_ADMIN_TOKEN configurado, la talanquera debe mandar el encabezado X-Admin-Token.
    @PostMapping("/lots/{lotId}/entry")
    public LotDto entry(@PathVariable int lotId, @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        if (!adminToken.isBlank()) requireAdmin(token);
        synchronized (store) { return toDto(store.gate(lotId, true, "talanquera")); }
    }

    @PostMapping("/lots/{lotId}/exit")
    public LotDto exit(@PathVariable int lotId, @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        if (!adminToken.isBlank()) requireAdmin(token);
        synchronized (store) { return toDto(store.gate(lotId, false, "talanquera")); }
    }

    /** Aparta un cupo en un parqueadero privado por 15 minutos. */
    @PostMapping("/lots/{lotId}/reserve")
    public Map<String, Object> reserve(@PathVariable int lotId) {
        return Map.of("until", store.reserve(lotId).toString());
    }

    /** Fija la tarifa confirmada (por 30 min). Solo con CUPO_ADMIN_TOKEN configurado y enviado en X-Admin-Token. */
    @PutMapping("/lots/{lotId}/price")
    public Map<String, Object> price(@PathVariable int lotId, @RequestBody PriceRequest req,
                                     @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        if (adminToken.isBlank()) throw new Forbidden("Las tarifas no se pueden cambiar: falta configurar CUPO_ADMIN_TOKEN.");
        requireAdmin(token);
        if (req.pricePer30() <= 0 || req.pricePer30() > 100_000) throw new ParkingStore.Conflict("Tarifa fuera de rango.");
        store.setPrice(lotId, req.pricePer30());
        return Map.of("ok", true, "lotId", lotId, "pricePer30", req.pricePer30());
    }

    // ---------- Casos de demo ----------
    @GetMapping("/demo/scenarios")
    public List<co.cupo.model.Models.Scenario> scenarios() {
        return store.scenarios();
    }

    @PostMapping("/demo/scenarios/{id}")
    public Map<String, Object> applyScenario(@PathVariable String id) {
        store.applyScenario(id);
        return Map.of("ok", true);
    }

    @PostMapping("/demo/reset")
    public Map<String, Object> resetScenario() {
        store.resetScenario();
        return Map.of("ok", true);
    }

    // ---------- Utilidades ----------
    public static class Forbidden extends RuntimeException { public Forbidden(String m) { super(m); } }

    private void requireAdmin(String token) {
        boolean ok = token != null && MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8), adminToken.getBytes(StandardCharsets.UTF_8));
        if (!ok) throw new Forbidden("Token inválido.");
    }

    /** IP real del cliente detrás del proxy de Railway. */
    public static String clientIp(HttpServletRequest req) {
        String f = req.getHeader("X-Forwarded-For");
        if (f != null && !f.isBlank()) return f.split(",")[0].trim();
        return req.getRemoteAddr();
    }
}
