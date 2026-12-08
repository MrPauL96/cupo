package co.cupo.persist;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** Último conteo que dio el propio parqueadero desde el modo parqueadero. Con fila = parqueadero aliado. */
@Entity
@Table(name = "lot_state")
public class LotState {
    @Id
    public int lotId;
    public int used;
    public Instant updatedAt;

    public LotState() {}

    public LotState(int lotId, int used, Instant updatedAt) {
        this.lotId = lotId;
        this.used = used;
        this.updatedAt = updatedAt;
    }
}
