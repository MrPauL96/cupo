package co.cupo.persist;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Guarda eventos en la base sin frenar al auxiliar ni a la talanquera: se escribe en un hilo aparte.
 * Si la base falla, el evento se pierde pero la app en vivo sigue funcionando.
 */
@Component
public class EventLog {
    private static final Logger log = LoggerFactory.getLogger(EventLog.class);
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "event-log");
        t.setDaemon(true);
        return t;
    });
    private final EventRepo repo;

    public EventLog(EventRepo repo) {
        this.repo = repo;
    }

    public void save(OccupancyEvent e) {
        worker.submit(() -> {
            try {
                repo.save(e);
            } catch (Exception ex) {
                log.warn("No se pudo guardar el evento: {}", ex.getMessage());
            }
        });
    }

    /** Atajo para cambios de cupo y de talanquera. */
    public void spot(String source, int zoneId, int index, boolean occupied) {
        OccupancyEvent e = new OccupancyEvent(source, "zone", zoneId);
        e.spotIndex = index;
        e.occupied = occupied;
        save(e);
    }

    public void gate(String source, int lotId, int used) {
        OccupancyEvent e = new OccupancyEvent(source, "lot", lotId);
        e.usedCount = used;
        save(e);
    }
}
