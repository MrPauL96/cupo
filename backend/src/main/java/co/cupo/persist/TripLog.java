package co.cupo.persist;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** Una recomendación que el conductor decidió seguir, con la probabilidad prometida y lo que pasó después. */
@Entity
@Table(name = "trip_log")
public class TripLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Instant ts;
    @Column(length = 64)
    public String deviceId;
    @Column(length = 40)
    public String optionId;
    public int promised;
    @Column(length = 120)
    public String destName;
    /** true = encontró cupo, false = no encontró, null = no respondió. */
    public Boolean outcome;
    public Instant outcomeTs;

    public TripLog() {}
}
