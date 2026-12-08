package co.cupo.persist;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** Tarifa confirmada de un parqueadero privado (por 30 min). Sin fila = tarifa sin confirmar. */
@Entity
@Table(name = "lot_price")
public class LotPrice {
    @Id
    public int lotId;
    public int pricePer30;
    public Instant updatedAt;

    public LotPrice() {}

    public LotPrice(int lotId, int pricePer30) {
        this.lotId = lotId;
        this.pricePer30 = pricePer30;
        this.updatedAt = Instant.now();
    }
}
