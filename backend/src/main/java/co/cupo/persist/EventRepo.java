package co.cupo.persist;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface EventRepo extends JpaRepository<OccupancyEvent, Long> {
    List<OccupancyEvent> findByKindAndRefIdAndSourceAndTsAfter(String kind, int refId, String source, Instant since);

    List<OccupancyEvent> findByDeviceIdAndSourceAndTsAfter(String deviceId, String source, Instant since);
}
