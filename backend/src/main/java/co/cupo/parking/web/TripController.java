package co.cupo.parking.web;

import co.cupo.parking.store.ParkingStore;
import co.cupo.persist.TripRepo;
import co.cupo.persist.TripLog;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Mide si Cupo acierta: cuando el conductor decide seguir una recomendación se guarda la probabilidad prometida
 * y, al final, si de verdad encontró cupo. /api/metrics/predictions compara lo prometido con lo que pasó.
 */
@RestController
@RequestMapping("/api")
public class TripController {
    private final TripRepo trips;

    public TripController(TripRepo trips) {
        this.trips = trips;
    }

    public record TripRequest(String deviceId, String optionId, int promised, String destName) {}
    public record OutcomeRequest(boolean parked) {}

    @PostMapping("/trips")
    public Map<String, Object> start(@RequestBody TripRequest r) {
        if (r.deviceId() == null || r.deviceId().isBlank() || r.deviceId().length() > 64) throw new ParkingStore.Conflict("Falta el identificador del dispositivo.");
        TripLog t = new TripLog();
        t.ts = Instant.now();
        t.deviceId = r.deviceId();
        t.optionId = r.optionId() == null ? "" : r.optionId().substring(0, Math.min(40, r.optionId().length()));
        t.promised = Math.max(0, Math.min(100, r.promised()));
        t.destName = r.destName() == null ? "" : r.destName().substring(0, Math.min(120, r.destName().length()));
        return Map.of("id", trips.save(t).id);
    }

    @PostMapping("/trips/{id}/outcome")
    public Map<String, Object> outcome(@PathVariable long id, @RequestBody OutcomeRequest r) {
        TripLog t = trips.findById(id).orElseThrow(() -> new ParkingStore.NotFound("Viaje " + id + " no existe"));
        t.outcome = r.parked();
        t.outcomeTs = Instant.now();
        trips.save(t);
        return Map.of("ok", true);
    }

    /** Calibración: por rangos de probabilidad prometida, cuántas veces se encontró cupo de verdad. */
    @GetMapping("/metrics/predictions")
    public Map<String, Object> metrics() {
        List<TripLog> done = trips.findByOutcomeNotNull();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("tripsWithOutcome", done.size());
        if (done.isEmpty()) {
            out.put("note", "Todavía no hay viajes con resultado.");
            return out;
        }
        double promised = done.stream().mapToInt(t -> t.promised).average().orElse(0);
        double actual = done.stream().filter(t -> t.outcome).count() * 100.0 / done.size();
        double brier = done.stream().mapToDouble(t -> Math.pow(t.promised / 100.0 - (t.outcome ? 1 : 0), 2)).average().orElse(0);
        out.put("avgPromised", Math.round(promised * 10) / 10.0);
        out.put("actualRate", Math.round(actual * 10) / 10.0);
        out.put("brier", Math.round(brier * 1000) / 1000.0);
        Map<String, Object> buckets = new LinkedHashMap<>();
        for (int lo = 0; lo < 100; lo += 20) {
            final int from = lo, to = lo + 20;
            List<TripLog> b = done.stream().filter(t -> t.promised >= from && (t.promised < to || (to == 100 && t.promised <= 100))).toList();
            if (b.isEmpty()) continue;
            buckets.put(from + "-" + to, Map.of("n", b.size(), "actualRate", Math.round(b.stream().filter(t -> t.outcome).count() * 1000.0 / b.size()) / 10.0));
        }
        out.put("byPromisedRange", buckets);
        return out;
    }
}
