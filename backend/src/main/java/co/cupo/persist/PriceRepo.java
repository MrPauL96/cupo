package co.cupo.persist;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PriceRepo extends JpaRepository<LotPrice, Integer> {}
