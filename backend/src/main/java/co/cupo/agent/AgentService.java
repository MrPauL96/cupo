package co.cupo.agent;

import co.cupo.model.Models.Destination;
import co.cupo.parking.geocode.GeocodeService;
import co.cupo.parking.recommendation.RecommendationService;
import co.cupo.parking.recommendation.RecommendationService.Option;
import co.cupo.parking.store.ParkingStore;
import co.cupo.parking.weather.WeatherService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Agente de voz de Cupo. Con ANTHROPIC_API_KEY usa Claude con tool calling (Spring AI);
 * sin clave, o si el usuario se pasó del límite de consultas, responde con reglas simples para que la demo funcione igual.
 */
@Service
public class AgentService {
    private static final Logger log = LoggerFactory.getLogger(AgentService.class);
    private static final Pattern MINUTES = Pattern.compile("(\\d{1,2})\\s*(min|minutos|minuto)");
    private static final Pattern GOING_TO = Pattern.compile(
            "(?iu)\\b(?:voy|vamos|quiero ir|quiero parquear|necesito parquear|parquear|ll[eé]vame)\\s+(?:para el|para la|para|a la|al|a el|a|en el|en la|en|cerca de)\\s+(.+?)"
                    + "(?=\\s*[,.]|\\s+llego|\\s+en\\s+\\d|\\s+y\\s+(?:est[aá]|va|llueve)|\\s+estoy|\\s+con\\b|$)");
    private static final Pattern SMALL_TALK = Pattern.compile("^(hola|buenas|buenos|buen|hey|gracias|si|no|ok|dale|listo|claro|ayuda|que tal|como)\\b");
    private static final Pattern NEAR_ME = Pattern.compile("cerca de mi|donde estoy|por aqui|cerca de aqui|mi ubicacion|aqui cerca");
    private static final String SYSTEM = """
            Eres Cupo, un asistente de voz que ayuda a conductores del Valle de Aburrá (Medellín, Envigado, Itagüí,
            Sabaneta) a encontrar dónde parquear SIN ESTRÉS. Tu tono transmite calma y seguridad.
            La persona está MANEJANDO: responde en español colombiano, cálido y muy breve, sin listas, sin markdown,
            sin emojis. Siempre usa la herramienta buscarOpciones (o buscarCercaDeMi si pide algo "cerca de mí") antes
            de recomendar; nunca inventes cupos ni lugares. buscarOpciones sabe buscar cualquier lugar del Valle de
            Aburrá, no solo los destinos conocidos: pásale el lugar tal como lo dijo la persona.
            Responde con esta estructura, en máximo cuatro frases cortas:
            1. Si es el primer mensaje de la conversación, empieza con "¡Hola!".
            2. "Te marqué en el mapa la mejor opción": UNA opción (la primera), diciendo si es en la calle (pública)
               o un parqueadero privado, con su probabilidad de cupo y cuántos minutos camina; si aplica, por qué
               (lluvia y árboles, de noche e inseguridad, más económica).
            3. "Tu plan B": la opción de "mejorDelOtroTipo", con su tipo y minutos caminando.
            4. Tranquilidad: si "tranquilidad" es 90 % o más, di que entre las dos es casi seguro que parquea;
               si es menor y "sePuedeApartar" es verdadero, recomienda apartar el cupo ya; si no, que tenga a mano el plan B.
            Sé honesto con los datos: si el campo "datos" de la opción principal dice que es un estimado o que no hay
            datos en vivo, dilo en pocas palabras ("es un estimado"); si dice que es en vivo, puedes decir hace cuánto.
            NUNCA le preguntes los minutos ni si llueve: si no lo dijo, usa 10 minutos (3 si pide "cerca de mí") y
            lluvia en falso, y responde de una vez.
            Solo usa apartarCupo si la persona lo pide con claridad, y solo en parqueaderos privados con datos en vivo.
            Si no sabes el destino, pregunta a dónde va, en una frase.
            Termina preguntando "¿Te llevo?" cuando hayas recomendado un lugar.
            """;

    private final ChatClient chat;
    private final ParkingStore store;
    private final RecommendationService recommendations;
    private final WeatherService weather;
    private final GeocodeService geocode;
    private final boolean aiEnabled;

    public AgentService(ChatClient.Builder builder, ParkingStore store, RecommendationService recommendations,
                        WeatherService weather, GeocodeService geocode,
                        @Value("${spring.ai.anthropic.api-key:sin-clave}") String apiKey) {
        this.chat = builder.defaultSystem(SYSTEM).build();
        this.store = store;
        this.recommendations = recommendations;
        this.weather = weather;
        this.geocode = geocode;
        this.aiEnabled = apiKey != null && !apiKey.isBlank() && !"sin-clave".equals(apiKey);
        log.info("Agente Cupo en modo {}", aiEnabled ? "IA (Claude)" : "reglas (sin ANTHROPIC_API_KEY)");
    }

    public record Turn(String role, String text) {}
    /** lat y lng son opcionales: la ubicación del conductor, para "cerca de mí". */
    public record AgentRequest(String text, List<Turn> history, Boolean rain, Double lat, Double lng) {}
    public record AgentReply(String reply, String mode, Option suggestion, Option alternative, Destination destination,
                             String reservedUntil) {}

    public boolean aiEnabled() { return aiEnabled; }

    public AgentReply ask(AgentRequest req, boolean allowAi) {
        String text = req.text() == null ? "" : req.text().trim();
        if (text.isEmpty()) return new AgentReply("¿A dónde vas?", "reglas", null, null, null, null);
        if (aiEnabled && allowAi) {
            try {
                return askAi(text, req);
            } catch (Exception e) {
                log.warn("Falló la IA, uso reglas: {}", e.getMessage());
            }
        }
        return askRules(text, req.rain(), req.history() == null || req.history().isEmpty(), req.lat(), req.lng());
    }

    private AgentReply askAi(String text, AgentRequest req) {
        CupoTools tools = new CupoTools(store, recommendations, weather, geocode, req.rain(), req.lat(), req.lng());
        List<Message> history = new ArrayList<>();
        if (req.history() != null) {
            // Solo los últimos turnos: suficiente para "sí, llévame" o "¿y otra opción?"
            List<Turn> h = req.history();
            for (Turn t : h.subList(Math.max(0, h.size() - 6), h.size())) {
                if (t.text() == null || t.text().isBlank()) continue;
                history.add("assistant".equals(t.role()) ? new AssistantMessage(t.text()) : new UserMessage(t.text()));
            }
        }
        String reply = chat.prompt()
                .messages(history)
                .user(text)
                .tools(tools)
                .call()
                .content();
        return new AgentReply(reply, "ia", tools.best, tools.alternative, tools.destination, tools.reservedUntil);
    }

    /** Modo sin IA: entiende destino (cualquier lugar o "cerca de mí"), minutos y lluvia con reglas simples. */
    AgentReply askRules(String text, Boolean rainOverride, boolean first, Double lat, Double lng) {
        String hi = first ? "¡Hola! " : "";
        String norm = ParkingStore.normalize(text);
        Destination dest;
        if (lat != null && lng != null && NEAR_ME.matcher(norm).find()) {
            dest = new Destination(-1, "otro", "tu ubicación", List.of(), lat, lng);
        } else {
            var found = store.findDestination(text);
            if (found.isEmpty()) {
                String place = extractPlace(text);
                if (place != null) found = geocode.resolve(place);
            }
            if (found.isEmpty()) {
                return new AgentReply(hi + "¿A dónde vas? Dime un lugar de Medellín, Envigado, Itagüí o Sabaneta.", "reglas", null, null, null, null);
            }
            dest = found.get();
        }
        int eta = 10;
        Matcher m = MINUTES.matcher(text.toLowerCase(Locale.ROOT));
        if (m.find()) eta = Integer.parseInt(m.group(1));
        String t = text.toLowerCase(Locale.ROOT);
        Boolean rain = rainOverride;
        if (t.contains("llov") || t.contains("lluvia") || t.contains("aguacero")) rain = true;
        boolean raining = weather.rainExpected(rain);

        List<Option> options = recommendations.recommend(dest, eta, raining);
        if (options.isEmpty()) {
            return new AgentReply(hi + "Todavía no tengo parqueaderos cerca de " + dest.name() + ". Prueba con otro lugar.", "reglas", null, null, dest, null);
        }
        Option best = options.get(0);
        Option alt = RecommendationService.alternative(options, best);
        int calm = RecommendationService.calm(best, alt);
        StringBuilder sb = new StringBuilder(hi);
        sb.append("Te marqué en el mapa la mejor opción cerca de ").append(dest.name()).append(", ")
                .append(where(best)).append(": ").append(best.name()).append(", con ")
                .append(best.probability()).append("% de probabilidad y a ")
                .append(best.walkMinutes()).append(best.walkMinutes() == 1 ? " minuto" : " minutos").append(" caminando. ");
        if ("sin_dato".equals(best.confidence())) sb.append("Ojo: es un estimado, todavía sin datos en vivo. ");
        if (alt != null) sb.append("Tu plan B, ").append(where(alt)).append(": ").append(alt.name())
                .append(", a ").append(alt.walkMinutes()).append(" min. ");
        if (raining) sb.append("Como está lloviendo, evité las cuadras con árboles grandes. ");
        if (calm >= 90) sb.append("Tranquilo, entre las dos es casi seguro que parqueas. ");
        else if ("parqueadero".equals(best.kind()) && !"sin_dato".equals(best.confidence())) sb.append("Está apretado: te recomiendo apartar el cupo ya. ");
        else sb.append("Está apretado, ten a mano el plan B. ");
        sb.append("¿Te llevo?");
        return new AgentReply(sb.toString(), "reglas", best, alt, dest, null);
    }

    /** "Voy para Plaza Mayor, llego en 10 minutos" → "Plaza Mayor". Null si no parece que nombren un lugar. */
    static String extractPlace(String text) {
        Matcher m = GOING_TO.matcher(text);
        if (m.find()) {
            String p = m.group(1).trim();
            return p.length() >= 3 ? p : null;
        }
        // Sin verbo: solo si es una frase corta que no sea un saludo ("Unicentro", "centro comercial santafe")
        String norm = ParkingStore.normalize(text);
        if (norm.isBlank() || norm.split(" ").length > 4 || SMALL_TALK.matcher(norm).find()) return null;
        return text.trim();
    }

    private static String where(Option o) {
        return "zona".equals(o.kind()) ? "en la calle" : "un parqueadero privado";
    }
}
