-- Variante para TiDB de la migración 017 (009-despliegue-cumplimiento, T020).
-- Cada operación va en su propia sentencia: las restricciones se agregan cuando las
-- columnas ya existen. Mismas definiciones y mismos nombres que el original, que no
-- se edita. Se registra con el nombre original.

ALTER TABLE parts
  ADD COLUMN category ENUM(
    'FRENOS', 'MOTOR', 'SUSPENSION', 'ELECTRICO', 'TRANSMISION',
    'CLIMA', 'NEUMATICOS', 'LUBRICANTES', 'OTRO'
  ) NULL DEFAULT NULL;

ALTER TABLE parts
  ADD COLUMN brand VARCHAR(50) NULL DEFAULT NULL;

ALTER TABLE parts
  ADD COLUMN purchase_price DECIMAL(10,2) NULL DEFAULT NULL;

ALTER TABLE parts
  ADD CONSTRAINT ck_part_purchase_price
    CHECK (purchase_price >= 0 AND purchase_price <= 999999.99);

ALTER TABLE parts
  ADD CONSTRAINT ck_part_sale_price_max CHECK (sale_price <= 999999.99);

-- El estado STALE se agrega al final de la lista, como en el original.
ALTER TABLE payments
  MODIFY status ENUM('PENDING', 'COMPLETED', 'EXPIRED', 'STALE')
    NOT NULL DEFAULT 'COMPLETED';
