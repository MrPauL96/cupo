package co.cupo.agent;

import co.cupo.model.Models.Destination;
import co.cupo.parking.geocode.GeocodeService;
import co.cupo.parking.recommendation.RecommendationService;
import co.cupo.parking.recommendation.RecommendationService.Option;
import co.cupo.parking.store.ParkingStore;
import co.cupo.parking.weather.WeatherService;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Herramientas que el agente puede llamar. Se crea una instancia por pregunta, así guarda
 * la mejor opción encontrada para devolverla a la app (y marcarla en el mapa).
 */
public class CupoTools {
    private final ParkingStore store;
    private final RecommendationService recommendations;
    private final WeatherService weather;
    private final GeocodeService geocode;
    private final Boolean rainOverride;
    private final Double userLat, userLng;

    Option best;
    Option alternative;
    Destination destination;
    String reservedUntil;

    public CupoTools(ParkingStore store, RecommendationService recommendations, WeatherService weather,
                     GeocodeService geocode, Boolean rainOverride, Double userLat, Double userLng) {
        this.store = store;
        this.recommendations = recommendations;
        this.weather = weather;
        this.geocode = geocode;
        this.rainOverride = rainOverride;
        this.userLat = userLat;
        this.userLng = userLng;
    }

    @Tool(description = "Lista los destinos que el piloto conoce de memoria (Laureles, El Poblado, Envigado, Itagüí, Centro, Estadio, Belén y Sabaneta). "
            + "No es una lista cerrada: buscarOpciones también encuentra otros lugares del Valle de Aburrá.")
    public List<String> listarDestinos() {
        return store.destinations().stream().map(Destination::name).toList();
    }

    @Tool(description = "Busca dónde parquear cerca de un lugar del Valle de Aburrá (un destino conocido o cualquier sitio, centro comercial, "
            + "dirección o barrio). Devuelve las mejores opciones ordenadas (zonas azules en la calle y parqueaderos privados) con "
            + "probabilidad de encontrar cupo al llegar, minutos caminando, nivel de riesgo, motivos, qué tan en vivo es el dato y el precio.")
    public Map<String, Object> buscarOpciones(
            @ToolParam(description = "Lugar al que va el conductor, como lo dijo (ej. 'Primer Parque', 'la UPB', 'Carulla de Los Colores')") String destino,
            @ToolParam(description = "Minutos que le faltan para llegar; usa 10 si no lo dijo") int minutosParaLlegar,
            @ToolParam(description = "true si el conductor dice que está lloviendo o va a llover; si no, false") boolean lluvia) {
        var d = geocode.resolve(destino);
        if (d.isEmpty()) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("error", "No encontré ese lugar en el Valle de Aburrá");
            out.put("destinosConocidos", listarDestinos());
            return out;
        }
        return search(d.get(), minutosParaLlegar, lluvia);
    }

    @Tool(description = "Busca dónde parquear cerca de la ubicación actual del conductor. Úsala cuando diga 'cerca de mí', 'por aquí' o 'donde estoy'.")
    public Map<String, Object> buscarCercaDeMi(
            @ToolParam(description = "Minutos que le faltan para parquear; usa 3 si no lo dijo") int minutosParaLlegar,
            @ToolParam(description = "true si está lloviendo o va a llover; si no, false") boolean lluvia) {
        if (userLat == null || userLng == null) {
            return Map.of("error", "No tengo la ubicación del conductor; pregúntale a qué lugar va");
        }
        return search(new Destination(-1, "otro", "tu ubicación", List.of(), userLat, userLng), minutosParaLlegar, lluvia);
    }

    @Tool(description = "Aparta por 15 minutos un cupo en un parqueadero privado con datos en vivo. Solo si el conductor lo pidió con claridad.")
    public Map<String, Object> apartarCupo(
            @ToolParam(description = "Id numérico del parqueadero, el número de la opción 'parqueadero-N' (ej. 4 para 'parqueadero-4')") int idParqueadero) {
        try {
            var until = store.reserve(idParqueadero);
            reservedUntil = until.toString();
            return Map.of("ok", true, "apartadoHasta", reservedUntil);
        } catch (RuntimeException e) {
            return Map.of("ok", false, "error", String.valueOf(e.getMessage()));
        }
    }

    private Map<String, Object> search(Destination d, int minutos, boolean lluvia) {
        Map<String, Object> out = new LinkedHashMap<>();
        boolean rain = lluvia || weather.rainExpected(rainOverride);
        List<Option> options = recommendations.recommend(d, Math.max(0, minutos), rain);
        if (options.isEmpty()) {
            out.put("error", "No hay parqueaderos ni zonas azules registradas cerca de " + d.name());
            return out;
        }
        destination = d;
        best = options.get(0);
        alternative = RecommendationService.alternative(options, best);
        out.put("destino", d.name());
        out.put("lluviaEsperada", rain);
        out.put("mejorOpcion", best.name() + " (" + tipo(best) + ")");
        if (alternative != null) out.put("mejorDelOtroTipo", alternative.name() + " (" + tipo(alternative) + ")");
        out.put("tranquilidad", RecommendationService.calm(best, alternative) + "% de que parquea entre la mejor opción y el plan B");
        out.put("sePuedeApartar", "parqueadero".equals(best.kind()) && !"sin_dato".equals(best.confidence()));
        out.put("opciones", options.stream().limit(4).map(o -> Map.of(
                "id", o.id(),
                "tipo", tipo(o),
                "nombre", o.name(),
                "detalle", o.detail(),
                "probabilidadCupo", o.probability() + "%",
                "minutosCaminando", o.walkMinutes(),
                "riesgo", o.riskLevel(),
                "motivos", o.reasons(),
                "datos", o.dataNote(),
                "precio", o.priceNote())).toList());
        return out;
    }

    private static String tipo(Option o) {
        return "zona".equals(o.kind()) ? "pública, en la calle" : "parqueadero privado";
    }
}
