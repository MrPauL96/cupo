package co.cupo.persist;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

/** Foto periódica de cuántos cupos libres había en una cuadra o parqueadero con datos reales. Base del histórico por hora. */
@Entity
@Table(name = "occupancy_snapshot", indexes = @Index(name = "ix_snap_target", columnList = "kind, refId, weekend, hourOfDay"))
public class OccupancySnapshot {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Instant ts;
    @Column(length = 8)
    public String kind;
    public int refId;
    public int hourOfDay;
    public boolean weekend;
    public int freeCount;
    public int totalCount;

    public OccupancySnapshot() {}
}
