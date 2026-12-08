package co.cupo.persist;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TripRepo extends JpaRepository<TripLog, Long> {
    List<TripLog> findByOutcomeNotNull();
}
