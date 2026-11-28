-- Variante para TiDB de la migración 020 (009-despliegue-cumplimiento, T021).
-- La columna, su índice y su llave foránea van en sentencias separadas; el índice
-- se crea antes que la llave para que esta lo reutilice. Mismas definiciones y
-- mismos nombres que el original, que no se edita. Se registra con el nombre
-- original.

CREATE TABLE IF NOT EXISTS service_types (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  interval_days INT UNSIGNED NULL,
  interval_km INT UNSIGNED NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_service_types_name UNIQUE (name),
  CONSTRAINT ck_service_types_interval CHECK (interval_days IS NOT NULL OR interval_km IS NOT NULL),
  CONSTRAINT ck_service_types_days CHECK (interval_days IS NULL OR interval_days > 0),
  CONSTRAINT ck_service_types_km CHECK (interval_km IS NULL OR interval_km > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE order_services
  ADD COLUMN service_type_id INT UNSIGNED NULL;

CREATE INDEX idx_order_services_type ON order_services (service_type_id);

ALTER TABLE order_services
  ADD CONSTRAINT fk_order_services_type FOREIGN KEY (service_type_id) REFERENCES service_types (id);
