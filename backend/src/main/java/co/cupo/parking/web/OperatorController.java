package co.cupo.parking.web;

import co.cupo.parking.report.ReportService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.model.Models.ParkingLot;
import co.cupo.util.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;

/**
 * Modo parqueadero: el administrador de un parqueadero aliado actualiza sus cupos desde el celular.
 * Cada parqueadero tiene un código de 6 dígitos derivado de CUPO_ADMIN_TOKEN; cambiar el token cambia todos los códigos.
 */
@RestController
@RequestMapping("/api")
public class OperatorController {
    private static final long FAIL_WINDOW_MS = 15 * 60_000L;
    private static final int MAX_FAILS = 10;

    private final ParkingStore store;
    private final ParkingController parking;
    private final RateLimiter limiter;
    private final String adminToken;

    public OperatorController(ParkingStore store, ParkingController parking, RateLimiter limiter,
                              @Value("${cupo.admin-token:}") String adminToken) {
        this.store = store;
        this.parking = parking;
        this.limiter = limiter;
        this.adminToken = adminToken;
    }

    public record LoginRequest(int lotId, String code) {}
    public record AdjustRequest(int delta) {}
    public record FreeRequest(int free) {}
    public record CodeDto(int lotId, String name, String area, String code) {}

    @PostMapping("/operator/login")
    public ParkingController.LotDto login(@RequestBody LoginRequest req, HttpServletRequest http) {
        check(req.lotId(), req.code(), http);
        synchronized (store) { return parking.toDto(store.lot(req.lotId())); }
    }

    /** delta = +1 salió un carro (un cupo más), -1 entró un carro. */
    @PostMapping("/operator/lots/{lotId}/adjust")
    public ParkingController.LotDto adjust(@PathVariable int lotId, @RequestBody AdjustRequest req,
                                           @RequestHeader(value = "X-Lot-Code", required = false) String code,
                                           HttpServletRequest http) {
        check(lotId, code, http);
        if (Math.abs(req.delta()) > 50) throw new ParkingStore.Conflict("Cambio demasiado grande.");
        synchronized (store) {
            ParkingLot l = store.lot(lotId);
            int free = Math.max(0, Math.min(l.capacity, l.free() + req.delta()));
            return parking.toDto(store.operatorSetFree(lotId, free));
        }
    }

    @PostMapping("/operator/lots/{lotId}/free")
    public ParkingController.LotDto setFree(@PathVariable int lotId, @RequestBody FreeRequest req,
                                            @RequestHeader(value = "X-Lot-Code", required = false) String code,
                                            HttpServletRequest http) {
        check(lotId, code, http);
        synchronized (store) { return parking.toDto(store.operatorSetFree(lotId, req.free())); }
    }

    @PutMapping("/operator/lots/{lotId}/price")
    public Map<String, Object> price(@PathVariable int lotId, @RequestBody ParkingController.PriceRequest req,
                                     @RequestHeader(value = "X-Lot-Code", required = false) String code,
                                     HttpServletRequest http) {
        check(lotId, code, http);
        if (req.pricePer30() <= 0 || req.pricePer30() > 100_000) throw new ParkingStore.Conflict("Tarifa fuera de rango.");
        store.setPrice(lotId, req.pricePer30());
        return Map.of("ok", true, "lotId", lotId, "pricePer30", req.pricePer30());
    }

    /** Lista de códigos para entregar a cada parqueadero aliado. Solo con X-Admin-Token. */
    @GetMapping("/admin/operator-codes")
    public List<CodeDto> codes(@RequestHeader(value = "X-Admin-Token", required = false) String token) {
        requireConfigured();
        if (token == null || !MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8), adminToken.getBytes(StandardCharsets.UTF_8)))
            throw new ParkingController.Forbidden("Token inválido.");
        return store.lots().stream().map(l -> new CodeDto(l.id, l.name, l.area, code(l.id))).toList();
    }

    private void check(int lotId, String code, HttpServletRequest http) {
        requireConfigured();
        store.lot(lotId);
        String key = "opfail:" + ParkingController.clientIp(http);
        if (limiter.used(key, FAIL_WINDOW_MS) >= MAX_FAILS)
            throw new ReportService.TooMany("Demasiados intentos con código errado. Espera 15 minutos.");
        String expected = code(lotId);
        boolean ok = code != null && MessageDigest.isEqual(code.trim().getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8));
        if (!ok) {
            limiter.tryAcquire(key, Integer.MAX_VALUE, FAIL_WINDOW_MS);
            throw new ParkingController.Forbidden("Código incorrecto para este parqueadero.");
        }
    }

    private void requireConfigured() {
        if (adminToken.isBlank()) throw new ParkingController.Forbidden("El modo parqueadero aún no está activo: falta configurar CUPO_ADMIN_TOKEN en el servidor.");
    }

    String code(int lotId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(adminToken.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] h = mac.doFinal(("lot:" + lotId).getBytes(StandardCharsets.UTF_8));
            int n = ((h[0] & 0x7f) << 24) | ((h[1] & 0xff) << 16) | ((h[2] & 0xff) << 8) | (h[3] & 0xff);
            return String.format("%06d", n % 1_000_000);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
