# Restricciones y compatibilidad en TiDB (T031, FR-010)

**Fecha**: 2026-11-28 | **Servidor**: 8.0.11-TiDB-v8.5.3-serverless (TiDB Cloud Starter) | **Cifrado**: TLSv1.3 | **Base**: `motorix_test`

## Resultado

| Comprobación | Resultado |
|---|---|
| Migraciones | 23 aplicadas; 016, 017 y 020 con variante; segunda corrida: 0 |
| Llaves foráneas | 35 de 35 se cumplen |
| Restricciones `CHECK` | 12 de 12 se cumplen |
| Esquema frente a MySQL local | Equivalente; 13 diferencias aceptadas |
| Suites en TiDB | 12 suites y 246 pruebas, ninguna falla (`04-pruebas-tidb.txt`) |

Ninguna migración ni consulta necesitó cambios además de las tres variantes previstas. Las consultas de productividad y de adopción de precios pasan en TiDB (`reports-services-productivity` y `part-price-adoption`).

## Condición para que se cumplan los `CHECK`

TiDB los trae **desactivados**. Antes de migrar se ejecutó en el editor SQL del proveedor, con la cuenta administradora, `SET GLOBAL tidb_enable_check_constraint = ON;` y fue aceptado.

- Es una variable de toda la instancia: debe estar activada **antes** de migrar `motorix` en la nube.
- Si alguien la desactiva, los `CHECK` dejan de cumplirse; las validaciones de la API siguen vigentes.

## Diferencias aceptadas del esquema

Son 13 índices que existen solo en TiDB para sostener llaves foráneas (en MySQL ese papel lo cubre otro índice que empieza por la misma columna). El detalle está en `04-pruebas-tidb.txt`, paso 1.10.

## Cómo se probó

Cada restricción se intentó romper con una actualización dentro de una transacción que se revierte (`check-schema --probar-restricciones`); no quedan filas.

## Llaves foráneas

| Tabla | Restricción | Resultado |
|---|---|---|
| `vehicles` | `fk_vehicles_client` | Se cumple |
| `appointments` | `fk_appointments_client` | Se cumple |
| `appointments` | `fk_appointments_vehicle` | Se cumple |
| `appointments` | `fk_appointments_creator` | Se cumple |
| `service_orders` | `fk_orders_client` | Se cumple |
| `service_orders` | `fk_orders_vehicle` | Se cumple |
| `service_orders` | `fk_orders_mechanic` | Se cumple |
| `service_orders` | `fk_orders_creator` | Se cumple |
| `order_services` | `fk_order_services_order` | Se cumple |
| `order_services` | `fk_order_services_type` | Se cumple |
| `order_labor` | `fk_order_labor_order` | Se cumple |
| `order_entries` | `fk_order_entries_order` | Se cumple |
| `order_entries` | `fk_order_entries_author` | Se cumple |
| `inventory_movements` | `fk_mov_part` | Se cumple |
| `inventory_movements` | `fk_mov_order` | Se cumple |
| `inventory_movements` | `fk_mov_creator` | Se cumple |
| `maintenance_plans` | `fk_maint_vehicle` | Se cumple |
| `maintenance_plans` | `fk_maint_completer` | Se cumple |
| `maintenance_plans` | `fk_maint_canceller` | Se cumple |
| `maintenance_plans` | `fk_maint_creator` | Se cumple |
| `order_parts` | `fk_op_order` | Se cumple |
| `order_parts` | `fk_op_part` | Se cumple |
| `order_parts` | `fk_op_creator` | Se cumple |
| `payments` | `fk_payments_order` | Se cumple |
| `payments` | `fk_payments_creator` | Se cumple |
| `tickets` | `fk_tickets_order` | Se cumple |
| `tickets` | `fk_tickets_issuer` | Se cumple |
| `notification_reads` | `fk_notification_reads_user` | Se cumple |
| `client_notices` | `fk_client_notices_client` | Se cumple |
| `client_notices` | `fk_client_notices_user` | Se cumple |
| `settings` | `fk_settings_updated_by` | Se cumple |
| `audit_log` | `fk_audit_log_user` | Se cumple |
| `terms_versions` | `fk_terms_versions_publisher` | Se cumple |
| `terms_acceptances` | `fk_terms_acceptances_user` | Se cumple |
| `terms_acceptances` | `fk_terms_acceptances_version` | Se cumple |

## `CHECK`

| Tabla | Restricción | Resultado |
|---|---|---|
| `vehicles` | `ck_vehicles_year` | Se cumple |
| `order_services` | `ck_order_services_amount` | Se cumple |
| `order_labor` | `ck_order_labor_amount` | Se cumple |
| `inventory_movements` | `ck_mov_quantity` | Se cumple |
| `maintenance_plans` | `ck_maint_threshold` | Se cumple |
| `parts` | `ck_part_sale_price` | Se cumple |
| `parts` | `ck_part_sale_price_max` | Se cumple |
| `parts` | `ck_part_purchase_price` | Se cumple |
| `order_parts` | `ck_op_unit_price` | Se cumple |
| `service_types` | `ck_service_types_interval` | Se cumple |
| `service_types` | `ck_service_types_days` | Se cumple |
| `service_types` | `ck_service_types_km` | Se cumple |
