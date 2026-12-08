package co.cupo.persist;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface SnapshotRepo extends JpaRepository<OccupancySnapshot, Long> {
    List<OccupancySnapshot> findByKindAndRefIdAndWeekendAndHourOfDayBetweenAndTsAfter(
            String kind, int refId, boolean weekend, int from, int to, Instant since);
}
