package co.cupo.parking.web;

import co.cupo.parking.report.ReportService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Reportes de conductores y sus aportes. No pide registro: el dispositivo se identifica con un código anónimo. */
@RestController
@RequestMapping("/api")
public class ReportController {
    private final ReportService reports;

    public ReportController(ReportService reports) {
        this.reports = reports;
    }

    /** kind = "zone" | "lot"; id = id de la cuadra o del parqueadero. */
    public record ReportRequest(String kind, int id, boolean hasSpace, Double lat, Double lng, String deviceId) {}

    @PostMapping("/reports")
    public Map<String, Object> report(@RequestBody ReportRequest r) {
        var s = reports.report(r.kind(), r.id(), r.hasSpace(), r.lat(), r.lng(), r.deviceId());
        return Map.of("ok", true, "yes", s.yes(), "no", s.no());
    }

    /** Aportes de este dispositivo en los últimos 7 días. */
    @GetMapping("/me/stats")
    public Map<String, Object> stats(@RequestParam String deviceId) {
        return reports.stats(deviceId);
    }
}
