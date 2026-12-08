package co.cupo.persist;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Cada cambio de ocupación que llega a Cupo (auxiliar, talanquera, conductor o simulador). Solo se agrega,
 * nunca se edita: es el histórico real con el que después se entrena el modelo.
 */
@Entity
@Table(name = "occupancy_event", indexes = {
        @Index(name = "ix_event_target", columnList = "kind, refId, ts"),
        @Index(name = "ix_event_device", columnList = "deviceId, ts")})
public class OccupancyEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Instant ts;
    /** auxiliar | talanquera | conductor | simulador | caso */
    @Column(length = 20)
    public String source;
    /** zone | lot */
    @Column(length = 8)
    public String kind;
    public int refId;
    public Integer spotIndex;
    /** Para cupos y reportes: true = ocupado/lleno, false = libre. */
    public Boolean occupied;
    /** Para talanqueras: cuántos carros quedaron dentro. */
    public Integer usedCount;
    @Column(length = 64)
    public String deviceId;
    public Double lat;
    public Double lng;

    public OccupancyEvent() {}

    public OccupancyEvent(String source, String kind, int refId) {
        this.ts = Instant.now();
        this.source = source;
        this.kind = kind;
        this.refId = refId;
    }
}
