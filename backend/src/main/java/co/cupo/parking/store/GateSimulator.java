package co.cupo.parking.store;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.ThreadLocalRandom;

/** Simula carros entrando y saliendo de los parqueaderos privados, como si viniera de la talanquera. */
@Component
@ConditionalOnProperty(name = "cupo.simulator.enabled", havingValue = "true", matchIfMissing = true)
public class GateSimulator {
    private final ParkingStore store;

    public GateSimulator(ParkingStore store) {
        this.store = store;
    }

    @Scheduled(fixedDelay = 5000, initialDelay = 5000)
    public void tick() {
        if (store.simHour() != null) return; // durante un caso de demo no movemos los datos
        ThreadLocalRandom r = ThreadLocalRandom.current();
        var conectados = store.lots().stream().filter(l -> l.live && !l.operated).toList();
        if (conectados.isEmpty()) return;
        store.gate(conectados.get(r.nextInt(conectados.size())).id, r.nextBoolean(), "simulador");
    }
}
