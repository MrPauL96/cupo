package co.cupo.util;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

/** Límite de uso por clave (IP, dispositivo...) con ventana deslizante, en memoria. */
@Component
public class RateLimiter {
    private final ConcurrentHashMap<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    /** Devuelve true y cuenta el uso si todavía hay cupo en la ventana; false si ya se pasó. */
    public boolean tryAcquire(String key, int max, long windowMs) {
        long now = System.currentTimeMillis();
        Deque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() > windowMs) q.pollFirst();
            if (q.size() >= max) return false;
            q.addLast(now);
            return true;
        }
    }

    /** Cuántos usos lleva la clave en la ventana, sin contar uno nuevo. */
    public int used(String key, long windowMs) {
        Deque<Long> q = hits.get(key);
        if (q == null) return 0;
        long now = System.currentTimeMillis();
        synchronized (q) {
            return (int) q.stream().filter(t -> now - t <= windowMs).count();
        }
    }

    /** Evita que el mapa crezca sin fin. */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 600_000)
    public void cleanup() {
        long now = System.currentTimeMillis();
        hits.entrySet().removeIf(en -> {
            Deque<Long> q = en.getValue();
            synchronized (q) { return q.isEmpty() || now - q.peekLast() > 86_400_000L; }
        });
    }
}
