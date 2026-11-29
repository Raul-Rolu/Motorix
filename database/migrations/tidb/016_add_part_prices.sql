-- Variante para TiDB de la migración 016 (009-despliegue-cumplimiento, T019).
-- TiDB no admite agregar una columna y su restricción en la misma sentencia, así
-- que cada operación va por separado. Mismas definiciones y mismos nombres que el
-- original, que no se edita. Se registra con el nombre original.

ALTER TABLE parts
  ADD COLUMN sale_price DECIMAL(10,2) NULL DEFAULT NULL;

ALTER TABLE parts
  ADD CONSTRAINT ck_part_sale_price CHECK (sale_price >= 0);

ALTER TABLE order_parts
  ADD COLUMN unit_price DECIMAL(10,2) NULL DEFAULT NULL;

ALTER TABLE order_parts
  ADD CONSTRAINT ck_op_unit_price CHECK (unit_price >= 0);
