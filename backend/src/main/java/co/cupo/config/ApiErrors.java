package co.cupo.config;

import co.cupo.parking.report.ReportService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.parking.web.ParkingController;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

/** Errores de la API en un solo lugar: siempre responden {"error": "mensaje en español"}. */
@RestControllerAdvice
public class ApiErrors {
    private static ResponseEntity<Map<String, String>> of(HttpStatus s, RuntimeException e) {
        return ResponseEntity.status(s).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(ParkingStore.NotFound.class)
    public ResponseEntity<Map<String, String>> notFound(RuntimeException e) { return of(HttpStatus.NOT_FOUND, e); }

    @ExceptionHandler(ParkingStore.Conflict.class)
    public ResponseEntity<Map<String, String>> conflict(RuntimeException e) { return of(HttpStatus.CONFLICT, e); }

    @ExceptionHandler(ReportService.TooFar.class)
    public ResponseEntity<Map<String, String>> tooFar(RuntimeException e) { return of(HttpStatus.UNPROCESSABLE_ENTITY, e); }

    @ExceptionHandler(ReportService.TooMany.class)
    public ResponseEntity<Map<String, String>> tooMany(RuntimeException e) { return of(HttpStatus.TOO_MANY_REQUESTS, e); }

    @ExceptionHandler(ParkingController.Forbidden.class)
    public ResponseEntity<Map<String, String>> forbidden(RuntimeException e) { return of(HttpStatus.FORBIDDEN, e); }
}
