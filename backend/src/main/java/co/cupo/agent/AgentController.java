package co.cupo.agent;

import co.cupo.parking.web.ParkingController;
import co.cupo.util.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agent")
public class AgentController {
    private static final Logger log = LoggerFactory.getLogger(AgentController.class);
    private final AgentService agent;
    private final RateLimiter limiter;
    private final int perIpHour;
    private final int globalDay;

    public AgentController(AgentService agent, RateLimiter limiter,
                           @Value("${cupo.agent.limit.per-ip-hour:15}") int perIpHour,
                           @Value("${cupo.agent.limit.global-day:400}") int globalDay) {
        this.agent = agent;
        this.limiter = limiter;
        this.perIpHour = perIpHour;
        this.globalDay = globalDay;
    }

    /**
     * La app convierte la voz en texto y lo manda aquí. Ej.:
     * {"text": "voy para el Primer Parque, llego en diez minutos", "history": [], "rain": null, "lat": null, "lng": null}
     * Cada IP tiene un límite de consultas con IA por hora y hay un tope global por día; al pasarse, el agente
     * sigue respondiendo con reglas (mode = "reglas") para no gastar el saldo de Anthropic.
     */
    @PostMapping
    public AgentService.AgentReply ask(@RequestBody AgentService.AgentRequest req, HttpServletRequest http) {
        boolean allowAi = agent.aiEnabled();
        if (allowAi) {
            String ip = ParkingController.clientIp(http);
            boolean ipOk = limiter.tryAcquire("ai:ip:" + ip, perIpHour, 3_600_000);
            boolean dayOk = ipOk && limiter.tryAcquire("ai:global", globalDay, 86_400_000);
            if (!ipOk || !dayOk) {
                allowAi = false;
                log.info("Límite de IA alcanzado ({}); respondo con reglas", ipOk ? "global del día" : "IP " + ip);
            }
        }
        return agent.ask(req, allowAi);
    }
}
