package co.cupo.parking.geocode;

import co.cupo.parking.recommendation.RecommendationService;
import co.cupo.parking.store.ParkingStore;
import co.cupo.model.Models.Destination;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Convierte "Carulla de Los Colores" en coordenadas. Primero busca entre los destinos conocidos del piloto y,
 * si no está, consulta Nominatim (OpenStreetMap, gratis) limitado al Valle de Aburrá.
 * Política de Nominatim: máximo 1 consulta por segundo y un User-Agent que identifique la app.
 */
@Service
public class GeocodeService {
    private static final Logger log = LoggerFactory.getLogger(GeocodeService.class);
    /** izquierda,arriba,derecha,abajo del Valle de Aburrá. */
    private static final String VIEWBOX = "-75.75,6.40,-75.45,6.10";

    public record Place(String name, double lat, double lng) {}

    private final ParkingStore store;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final boolean enabled;
    private long lastCall;
    private final Map<String, List<Place>> cache = Collections.synchronizedMap(new LinkedHashMap<>(64, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, List<Place>> e) { return size() > 500; }
    });

    public GeocodeService(ParkingStore store, @Value("${cupo.geocode.enabled:true}") boolean enabled) {
        this.store = store;
        this.enabled = enabled;
    }

    /** Lugares que coinciden con el texto: primero los conocidos del piloto, luego los de OpenStreetMap. */
    public List<Place> search(String text) {
        if (text == null || text.isBlank() || text.length() > 120) return List.of();
        List<Place> out = new ArrayList<>();
        store.findDestination(text).ifPresent(d -> out.add(new Place(d.name(), d.lat(), d.lng())));
        if (!enabled) return out;
        String key = ParkingStore.normalize(text);
        List<Place> remote = cache.get(key);
        if (remote == null) {
            remote = fetch(text);
            if (!remote.isEmpty()) cache.put(key, remote);
        }
        for (Place p : remote) if (out.stream().noneMatch(o -> RecommendationService.haversineMeters(o.lat, o.lng, p.lat, p.lng) < 60)) out.add(p);
        return out.size() > 5 ? out.subList(0, 5) : out;
    }

    /** El mejor lugar para el texto, ya como destino listo para recomendar (id -1 = lugar libre). */
    public Optional<Destination> resolve(String text) {
        var known = store.findDestination(text);
        if (known.isPresent()) return known;
        return search(text).stream().findFirst().map(p -> new Destination(-1, areaNear(p.lat, p.lng), p.name, List.of(), p.lat, p.lng));
    }

    /** Barrio del destino conocido más cercano (a menos de 1,5 km); si no, "otro". */
    String areaNear(double lat, double lng) {
        Destination best = null;
        double bestD = 1500;
        for (Destination d : store.destinations()) {
            double m = RecommendationService.haversineMeters(lat, lng, d.lat(), d.lng());
            if (m < bestD) { bestD = m; best = d; }
        }
        return best == null ? "otro" : best.area();
    }

    private List<Place> fetch(String text) {
        try {
            synchronized (this) {
                long wait = 1100 - (System.currentTimeMillis() - lastCall);
                if (wait > 0) Thread.sleep(wait);
                lastCall = System.currentTimeMillis();
            }
            String url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=co&bounded=1&viewbox=" + VIEWBOX
                    + "&q=" + URLEncoder.encode(text, StandardCharsets.UTF_8);
            HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5))
                    .header("User-Agent", "CupoApp/1.0 (piloto de parqueaderos Medellin)").header("Accept-Language", "es").GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                log.warn("Geocodificador respondió {}", res.statusCode());
                return List.of();
            }
            List<Place> out = new ArrayList<>();
            for (JsonNode n : json.readTree(res.body())) {
                String name = n.hasNonNull("name") && !n.get("name").asText().isBlank() ? n.get("name").asText()
                        : n.path("display_name").asText("").split(",")[0].trim();
                out.add(new Place(name, n.path("lat").asDouble(), n.path("lon").asDouble()));
            }
            return out;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return List.of();
        } catch (Exception e) {
            log.warn("No pude geocodificar '{}': {}", text, e.getMessage());
            return List.of();
        }
    }
}
