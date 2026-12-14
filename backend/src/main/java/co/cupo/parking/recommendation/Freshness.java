package co.cupo.parking.recommendation;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;

/** Qué tan confiable y reciente es un dato de cupo. */
public final class Freshness {
    private Freshness() {}

    /** Fuentes que vienen de la realidad (no del simulador ni de los datos de ejemplo). */
    public static final Set<String> REAL = Set.of("auxiliar", "talanquera", "conductor", "parqueadero");
    /** Pasado este tiempo un dato real deja de contar como "en vivo". */
    public static final long LIVE_MINUTES = 30;

    /** vivo = dato real de hace poco · estimado = ejemplo o dato viejo · sin_dato = sin talanquera ni reportes. */
    public static String confidence(boolean live, String source, Instant at) {
        if (!live) return "sin_dato";
        if (at != null && REAL.contains(source) && ageMinutes(at) <= LIVE_MINUTES) return "vivo";
        return "estimado";
    }

    public static int ageMinutes(Instant at) {
        return at == null ? -1 : (int) Math.max(0, Duration.between(at, Instant.now()).toMinutes());
    }

    /** Frase corta y honesta sobre el origen del dato, para la app y para el agente. */
    public static String note(String confidence, String source, Instant at) {
        int age = ageMinutes(at);
        String quien = switch (source == null ? "" : source) {
            case "auxiliar" -> "el auxiliar de zona";
            case "talanquera" -> "la talanquera";
            case "conductor" -> "conductores";
            case "parqueadero" -> "el parqueadero";
            default -> "";
        };
        return switch (confidence) {
            case "vivo" -> "En vivo: reportado por " + quien + " hace " + age + " min";
            case "sin_dato" -> "Sin datos en vivo: estimación por hora";
            default -> quien.isEmpty() ? "Datos de ejemplo" : "Último dato de " + quien + " hace " + age + " min";
        };
    }
}
