/**
 * Comprobación de que la base hace cumplir cada llave foránea y cada CHECK
 * (009-despliegue-cumplimiento, T025; FR-010).
 *
 * Crea un juego mínimo de filas dentro de una transacción, intenta romper cada
 * restricción y SIEMPRE revierte. Solo se usa sobre bases de pruebas (`_test`).
 */
const NO_REFERENCED_ROW = 1452;
const CHECK_VIOLATED = 3819;
const MISSING_ID = 999999999;

const FOREIGN_KEYS = [
  ['vehicles', 'fk_vehicles_client', 'client_id'],
  ['appointments', 'fk_appointments_client', 'client_id'],
  ['appointments', 'fk_appointments_vehicle', 'vehicle_id'],
  ['appointments', 'fk_appointments_creator', 'created_by'],
  ['service_orders', 'fk_orders_client', 'client_id'],
  ['service_orders', 'fk_orders_vehicle', 'vehicle_id'],
  ['service_orders', 'fk_orders_mechanic', 'mechanic_id'],
  ['service_orders', 'fk_orders_creator', 'created_by'],
  ['order_services', 'fk_order_services_order', 'order_id'],
  ['order_services', 'fk_order_services_type', 'service_type_id'],
  ['order_labor', 'fk_order_labor_order', 'order_id'],
  ['order_entries', 'fk_order_entries_order', 'order_id'],
  ['order_entries', 'fk_order_entries_author', 'created_by'],
  ['inventory_movements', 'fk_mov_part', 'part_id'],
  ['inventory_movements', 'fk_mov_order', 'order_id'],
  ['inventory_movements', 'fk_mov_creator', 'created_by'],
  ['maintenance_plans', 'fk_maint_vehicle', 'vehicle_id'],
  ['maintenance_plans', 'fk_maint_completer', 'completed_by'],
  ['maintenance_plans', 'fk_maint_canceller', 'cancelled_by'],
  ['maintenance_plans', 'fk_maint_creator', 'created_by'],
  ['order_parts', 'fk_op_order', 'order_id'],
  ['order_parts', 'fk_op_part', 'part_id'],
  ['order_parts', 'fk_op_creator', 'created_by'],
  ['payments', 'fk_payments_order', 'order_id'],
  ['payments', 'fk_payments_creator', 'created_by'],
  ['tickets', 'fk_tickets_order', 'order_id'],
  ['tickets', 'fk_tickets_issuer', 'issued_by'],
  ['notification_reads', 'fk_notification_reads_user', 'user_id'],
  ['client_notices', 'fk_client_notices_client', 'client_id'],
  ['client_notices', 'fk_client_notices_user', 'notified_by'],
  ['settings', 'fk_settings_updated_by', 'updated_by'],
  ['audit_log', 'fk_audit_log_user', 'user_id'],
  ['terms_versions', 'fk_terms_versions_publisher', 'published_by'],
  ['terms_acceptances', 'fk_terms_acceptances_user', 'user_id'],
  ['terms_acceptances', 'fk_terms_acceptances_version', 'terms_version_id'],
];

const CHECKS = [
  ['vehicles', 'ck_vehicles_year', 'year = 1000'],
  ['order_services', 'ck_order_services_amount', 'amount = -1'],
  ['order_labor', 'ck_order_labor_amount', 'amount = -1'],
  ['inventory_movements', 'ck_mov_quantity', 'quantity = 0'],
  ['maintenance_plans', 'ck_maint_threshold', 'target_date = NULL, target_mileage = NULL'],
  ['parts', 'ck_part_sale_price', 'sale_price = -1'],
  ['parts', 'ck_part_sale_price_max', 'sale_price = 1000000'],
  ['parts', 'ck_part_purchase_price', 'purchase_price = -1'],
  ['order_parts', 'ck_op_unit_price', 'unit_price = -1'],
  ['service_types', 'ck_service_types_interval', 'interval_days = NULL, interval_km = NULL'],
  ['service_types', 'ck_service_types_days', 'interval_days = 0'],
  ['service_types', 'ck_service_types_km', 'interval_km = 0'],
];

/** Inserta una fila por tabla y devuelve cómo localizar cada una. */
async function createFixture(connection) {
  const tag = `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const rows = {};
  const insert = async (table, values) => {
    const columns = Object.keys(values);
    const [result] = await connection.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      Object.values(values)
    );
    rows[table] = ['id', result.insertId];
    return result.insertId;
  };

  const user = await insert('users', { username: tag, email: `${tag}@example.com`, password_hash: '!', full_name: 'Prueba', role: 'ADMIN' });
  const client = await insert('clients', { full_name: 'Prueba', phone: '5500000000' });
  const vehicle = await insert('vehicles', { client_id: client, plates: tag.slice(0, 20), brand: 'M', model: 'M', year: 2020 });
  await insert('appointments', { client_id: client, vehicle_id: vehicle, appointment_date: '2000-01-01', appointment_time: '10:00:00', reason: 'Prueba', created_by: user });
  const order = await insert('service_orders', { client_id: client, vehicle_id: vehicle, mechanic_id: user, mileage_entry: 1, reason: 'Prueba', created_by: user });
  const type = await insert('service_types', { name: tag, interval_days: 1, interval_km: 1 });
  await insert('order_services', { order_id: order, description: 'Prueba', amount: 1, service_type_id: type });
  await insert('order_labor', { order_id: order, description: 'Prueba', amount: 1 });
  await insert('order_entries', { order_id: order, entry_type: 'OBSERVATION', content: 'Prueba', created_by: user });
  const part = await insert('parts', { name: 'Prueba', code: tag, sale_price: 1, purchase_price: 1 });
  await insert('inventory_movements', { part_id: part, movement_type: 'IN', quantity: 1, order_id: order, reason: 'Prueba', created_by: user });
  await insert('maintenance_plans', { vehicle_id: vehicle, description: 'Prueba', target_date: '2000-01-01', completed_by: user, cancelled_by: user, created_by: user });
  await insert('order_parts', { order_id: order, part_id: part, quantity: 1, unit_price: 1, created_by: user });
  await insert('payments', { order_id: order, method: 'CASH', amount: 1, created_by: user });
  await insert('tickets', { order_id: order, folio: tag.slice(0, 16), issued_by: user });
  await insert('notification_reads', { user_id: user, notification_key: tag });
  await insert('client_notices', { client_id: client, notice_type: 'MANTENIMIENTO', fact_id: Math.floor(Math.random() * 1000000000), notified_by: user });
  await connection.query('INSERT INTO settings (setting_key, setting_value, updated_by) VALUES (?, ?, ?)', [tag, 'Prueba', user]);
  rows.settings = ['setting_key', tag];
  await insert('audit_log', { user_id: user, action: 'PRUEBA', entity_type: 'PRUEBA' });
  const version = await insert('terms_versions', { version: 1000000000 + Math.floor(Math.random() * 1000000000), terms_text: 'Prueba', privacy_text: 'Prueba', published_by: user });
  await insert('terms_acceptances', { user_id: user, terms_version_id: version });
  return rows;
}

/** Resultado de intentar una actualización que la restricción debería impedir. */
async function probe(connection, expected, sql, parameters) {
  await connection.query('SAVEPOINT prueba');
  try {
    const [result] = await connection.query(sql, parameters);
    return result.affectedRows > 0 ? 'no se cumple' : 'indeterminado (ninguna fila)';
  } catch (error) {
    return error.errno === expected ? 'se cumple' : `indeterminado (${error.code ?? error.errno})`;
  } finally {
    await connection.query('ROLLBACK TO SAVEPOINT prueba');
  }
}

/** @returns {Promise<{ tipo: 'FK'|'CHECK', tabla: string, nombre: string, resultado: string }[]>} */
export async function probeConstraints(connection) {
  const results = [];
  await connection.query('START TRANSACTION');
  try {
    const rows = await createFixture(connection);
    for (const [table, name, column] of FOREIGN_KEYS) {
      const [key, value] = rows[table];
      const resultado = await probe(connection, NO_REFERENCED_ROW, `UPDATE ${table} SET ${column} = ? WHERE ${key} = ?`, [MISSING_ID, value]);
      results.push({ tipo: 'FK', tabla: table, nombre: name, resultado });
    }
    for (const [table, name, assignment] of CHECKS) {
      const [key, value] = rows[table];
      const resultado = await probe(connection, CHECK_VIOLATED, `UPDATE ${table} SET ${assignment} WHERE ${key} = ?`, [value]);
      results.push({ tipo: 'CHECK', tabla: table, nombre: name, resultado });
    }
  } finally {
    await connection.query('ROLLBACK');
  }
  return results;
}
