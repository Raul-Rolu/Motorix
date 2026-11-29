#!/usr/bin/env node
/**
 * Carga de datos ficticios de demostración (009-despliegue-cumplimiento, T082;
 * FR-030 a FR-035; contrato `contracts/scripts.md`, data-model.md).
 *
 * - Nunca lee `server/.env` por su cuenta: el entorno llega de la terminal o de
 *   `node --env-file`.
 * - Muestra el destino y solo escribe si `--confirmar` es igual a `DB_NAME`.
 * - Valida las contraseñas antes de conectarse y nunca las muestra.
 * - Es repetible: cada entidad se reconoce por su clave natural; lo que ya existe
 *   no se toca, salvo el hash de las tres contraseñas.
 *
 * Uso (requiere `npm ci` en server/):
 *   node [--env-file=<archivo>] database/demo/seed-demo.mjs --confirmar=<base> [--fecha=AAAA-MM-DD]
 */
import { construirDetalle, ENTIDAD_DE } from '../../server/utils/audit-detail.js';
import { generarFolio } from '../../server/services/ticket-folio.js';
import {
  connect,
  describeTarget,
  isMainModule,
  loadDependency,
  parseArgs,
  requireDatabaseEnv,
  runCli,
} from '../scripts/cli.mjs';
import { publishTerms, readLegalTexts } from '../scripts/publish-terms.mjs';
import {
  APPOINTMENTS,
  CLIENTS,
  MAINTENANCES,
  ORDERS,
  PARTS,
  SERVICE_TYPES,
  SETTINGS,
  USERS,
  VEHICLES,
} from './data.mjs';
import { buildCalendar, parseDate } from './dates.mjs';
import { validateDemoPasswords } from './passwords.mjs';

const BCRYPT_COST = 10;

/** Ejecuta `work` en una transacción: todo el agregado o nada. */
async function transaction(connection, work) {
  await connection.query('START TRANSACTION');
  try {
    const result = await work();
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  }
}

async function findId(connection, table, conditions) {
  const columns = Object.keys(conditions);
  const [rows] = await connection.query(
    `SELECT * FROM ${table} WHERE ${columns.map((column) => `${column} = ?`).join(' AND ')} LIMIT 1`,
    columns.map((column) => conditions[column])
  );
  return rows[0] ?? null;
}

/** Inserta una fila (sin identificador propio: lo asigna la base) y devuelve el asignado. */
async function insert(connection, table, row) {
  const columns = Object.keys(row);
  const [result] = await connection.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((column) => row[column])
  );
  return result.insertId;
}

/** Contadores por entidad para el informe final. */
function createReport() {
  const entries = new Map();
  const entry = (name) => {
    if (!entries.has(name)) entries.set(name, { created: 0, existing: 0 });
    return entries.get(name);
  };
  return {
    created: (name) => (entry(name).created += 1),
    existing: (name) => (entry(name).existing += 1),
    lines: () => [...entries].map(([name, { created, existing }]) => `${name}: creados ${created}, existentes ${existing}`),
  };
}

/** Crea lo que falte según su clave natural; devuelve el id. */
async function ensure(context, label, table, key, row) {
  const { connection, report } = context;
  const found = await findId(connection, table, key);
  if (found) {
    report.existing(label);
    return found.id;
  }
  const id = await insert(connection, table, { ...key, ...row });
  report.created(label);
  return id;
}

async function seedUsers(context, passwords) {
  const { connection, report } = context;
  const bcrypt = await loadDependency('bcrypt/bcrypt.js');
  const ids = {};
  for (const { username, email, fullName, role } of USERS) {
    const hash = await bcrypt.hash(passwords[username], BCRYPT_COST);
    ids[username] = await transaction(connection, async () => {
      const found = await findId(connection, 'users', { username });
      if (found) {
        // Única excepción de la repetición: la contraseña pasa a ser la de esta ejecución.
        await connection.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, found.id]);
        report.existing('Cuentas');
        return found.id;
      }
      const id = await insert(connection, 'users', { username, email, password_hash: hash, full_name: fullName, role });
      await insert(connection, 'audit_log', {
        user_id: ids.admin ?? null,
        action: 'USER_CREATED',
        entity_type: ENTIDAD_DE.USER_CREATED,
        entity_id: id,
        detail: construirDetalle('USER_CREATED', { rol: role }),
      });
      report.created('Cuentas');
      return id;
    });
  }
  return ids;
}

async function seedCatalogs(context) {
  const { connection, report, users } = context;
  for (const { key, value } of SETTINGS) {
    // La tabla de ajustes no tiene columna `id`: su clave es la identidad.
    if (await findId(connection, 'settings', { setting_key: key })) {
      report.existing('Ajustes');
    } else {
      await insert(connection, 'settings', { setting_key: key, setting_value: value, updated_by: users.admin });
      report.created('Ajustes');
    }
  }

  const serviceTypes = {};
  for (const type of SERVICE_TYPES) {
    serviceTypes[type.name] = await ensure(context, 'Tipos de servicio', 'service_types', { name: type.name }, {
      interval_days: type.intervalDays,
      interval_km: type.intervalKm,
    });
  }

  const clients = {};
  for (const client of CLIENTS) {
    clients[client.email] = await ensure(context, 'Clientes', 'clients', { email: client.email }, {
      full_name: client.fullName,
      phone: client.phone,
      notes: client.notes ?? null,
    });
  }

  const vehicles = {};
  for (const vehicle of VEHICLES) {
    await ensure(context, 'Vehículos', 'vehicles', { plates: vehicle.plates }, {
      client_id: clients[vehicle.owner],
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      color: vehicle.color,
    });
    // Se usa el propietario actual: puede haber cambiado desde el sistema.
    vehicles[vehicle.plates] = await findId(connection, 'vehicles', { plates: vehicle.plates });
  }

  return { serviceTypes, vehicles };
}

/** Cada refacción nace con su movimiento de entrada. */
async function seedParts(context) {
  const { connection, report, users, calendar } = context;
  const parts = {};
  for (const part of PARTS) {
    parts[part.code] = await transaction(connection, async () => {
      const found = await findId(connection, 'parts', { code: part.code });
      if (found) {
        report.existing('Refacciones');
        return found.id;
      }
      const id = await insert(connection, 'parts', {
        code: part.code,
        name: part.name,
        category: part.category,
        brand: part.brand,
        stock: part.initialStock,
        min_stock: part.minStock,
        is_active: part.active ? 1 : 0,
        sale_price: part.salePrice,
        purchase_price: part.purchasePrice,
        created_at: calendar.opening,
      });
      await insert(connection, 'inventory_movements', {
        part_id: id,
        movement_type: 'IN',
        quantity: part.initialStock,
        reason: 'Inventario inicial',
        created_by: users.admin,
        created_at: calendar.opening,
      });
      report.created('Refacciones');
      return id;
    });
  }
  return parts;
}

/** Descuenta la existencia, registra el uso con su precio congelado y su salida. */
async function usePart(context, orderId, use, at) {
  const { connection, users, parts } = context;
  const partId = parts[use.code];
  const [rows] = await connection.query('SELECT stock FROM parts WHERE id = ? FOR UPDATE', [partId]);
  const stock = Number(rows[0].stock);
  if (stock < use.quantity) {
    throw new Error(`No hay existencia suficiente de la refacción ${use.code} para crear la orden de demostración.`);
  }
  const salePrice = PARTS.find((part) => part.code === use.code).salePrice;
  await connection.query('UPDATE parts SET stock = ? WHERE id = ?', [stock - use.quantity, partId]);
  await insert(connection, 'order_parts', {
    order_id: orderId,
    part_id: partId,
    quantity: use.quantity,
    unit_price: use.priced === false ? null : salePrice,
    created_by: users.mecanico,
    created_at: at,
  });
  await insert(connection, 'inventory_movements', {
    part_id: partId,
    movement_type: 'OUT',
    quantity: use.quantity,
    order_id: orderId,
    reason: 'Uso en orden de servicio',
    created_by: users.mecanico,
    created_at: at,
  });
}

/** Ticket con la instantánea del taller y el siguiente folio del año. */
async function issueTicket(context, orderId, at) {
  const { connection, users } = context;
  const [settings] = await connection.query("SELECT setting_key, setting_value FROM settings WHERE setting_key LIKE 'shop.%'");
  const shop = Object.fromEntries(settings.map((row) => [row.setting_key, row.setting_value]));
  const year = at.slice(0, 4);
  const [[{ total }]] = await connection.query(
    "SELECT COUNT(*) AS total FROM tickets WHERE folio LIKE CONCAT('TCK-', ?, '-%')",
    [year]
  );
  let sequence = Number(total) + 1;
  while (await findId(connection, 'tickets', { folio: generarFolio(year, sequence) })) sequence += 1;
  await insert(connection, 'tickets', {
    order_id: orderId,
    folio: generarFolio(year, sequence),
    issued_by: users.recepcion,
    issued_at: at,
    shop_name: shop['shop.name'] ?? null,
    shop_address: shop['shop.address'] ?? null,
    shop_phone: shop['shop.phone'] ?? null,
  });
}

/** Cada orden se crea completa en una transacción; si ya existe, no se toca. */
async function seedOrder(context, order) {
  const { connection, report, users, vehicles, serviceTypes, calendar } = context;
  const vehicle = vehicles[order.vehicle];
  await transaction(connection, async () => {
    if (await findId(connection, 'service_orders', { vehicle_id: vehicle.id, reason: order.reason })) {
      report.existing('Órdenes');
      return;
    }
    const createdAt = calendar.at(order.createdAt);
    const changedAt = calendar.at(order.statusChangedAt);
    const orderId = await insert(connection, 'service_orders', {
      client_id: vehicle.client_id,
      vehicle_id: vehicle.id,
      mechanic_id: users[order.mechanic],
      status: order.status,
      previous_state: order.previousState ?? null,
      mileage_entry: order.mileage,
      reason: order.reason,
      cancellation_reason: order.cancellationReason ?? null,
      created_by: users.recepcion,
      created_at: createdAt,
      updated_at: changedAt,
      status_changed_at: changedAt,
    });
    for (const line of order.services) {
      await insert(connection, 'order_services', {
        order_id: orderId,
        description: line.description,
        amount: line.amount,
        service_type_id: line.serviceType ? serviceTypes[line.serviceType] : null,
        created_at: createdAt,
      });
    }
    for (const line of order.labor) {
      await insert(connection, 'order_labor', {
        order_id: orderId,
        description: line.description,
        amount: line.amount,
        created_at: createdAt,
      });
    }
    for (const entry of order.entries) {
      await insert(connection, 'order_entries', {
        order_id: orderId,
        entry_type: entry.type,
        content: entry.content,
        created_by: users.mecanico,
        created_at: createdAt,
      });
    }
    for (const use of order.parts) await usePart(context, orderId, use, createdAt);
    for (const payment of order.payments) {
      await insert(connection, 'payments', {
        order_id: orderId,
        method: payment.method,
        amount: payment.amount,
        status: 'COMPLETED',
        external_reference: payment.reference ?? null,
        created_by: users.recepcion,
        created_at: calendar.at(payment.at),
      });
      report.created('Cobros');
    }
    if (order.ticket) {
      await issueTicket(context, orderId, changedAt);
      report.created('Tickets');
    }
    report.created('Órdenes');
  });
}

async function seedAgenda(context) {
  const { users, vehicles, calendar } = context;
  for (const appointment of APPOINTMENTS) {
    const vehicle = vehicles[appointment.vehicle];
    await ensure(context, 'Citas', 'appointments', { vehicle_id: vehicle.id, reason: appointment.reason }, {
      client_id: vehicle.client_id,
      appointment_date: calendar.onDay(appointment.dayOffset),
      appointment_time: `${appointment.time}:00`,
      status: appointment.status,
      cancellation_reason: appointment.cancellationReason ?? null,
      created_by: users.recepcion,
      created_at: calendar.opening,
    });
  }
  for (const plan of MAINTENANCES) {
    const completed = plan.status === 'COMPLETED';
    await ensure(
      context,
      'Mantenimientos',
      'maintenance_plans',
      { vehicle_id: vehicles[plan.vehicle].id, description: plan.description },
      {
        target_date: plan.dayOffset === undefined ? null : calendar.onDay(plan.dayOffset),
        target_mileage: plan.targetMileage ?? null,
        status: plan.status,
        completed_at: completed ? calendar.at(plan.completedAt) : null,
        completed_by: completed ? users.mecanico : null,
        created_by: users.recepcion,
        created_at: calendar.opening,
      }
    );
  }
}

/**
 * Carga completa sobre una conexión abierta.
 * @returns {Promise<string[]>} Informe de creados y existentes por entidad.
 */
export async function seedDemo(connection, { passwords, reference, texts }) {
  const [[{ now }]] = await connection.query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS now");
  const context = {
    connection,
    report: createReport(),
    calendar: buildCalendar({ now, reference: reference ?? now.slice(0, 10) }),
  };
  context.users = await seedUsers(context, passwords);
  // Antes del resto: si hay otros términos publicados, se detiene aquí.
  const terms = await publishTerms(connection, texts);
  Object.assign(context, await seedCatalogs(context));
  context.parts = await seedParts(context);
  for (const order of ORDERS) await seedOrder(context, order);
  await seedAgenda(context);
  return [
    ...context.report.lines(),
    terms === 'published' ? 'Términos: versión 2 publicada, sin aceptaciones.' : 'Términos: la versión 2 ya existía.',
  ];
}

if (isMainModule(import.meta.url)) {
  runCli('Error en la carga de demostración', async () => {
    const argumentos = parseArgs(process.argv.slice(2), { values: ['confirmar', 'fecha'] });
    requireDatabaseEnv();
    console.log(describeTarget());
    if (argumentos.confirmar !== process.env.DB_NAME) {
      throw new Error('Para cargar confirme la base de destino con --confirmar=<nombre de la base>. No se modificó nada.');
    }
    const reference = argumentos.fecha === undefined ? undefined : parseDate(argumentos.fecha);
    const passwords = await validateDemoPasswords(process.env);
    const texts = await readLegalTexts();

    const connection = await connect();
    try {
      for (const line of await seedDemo(connection, { passwords, reference, texts })) console.log(line);
      console.log('Carga de demostración completada.');
    } finally {
      await connection.end();
    }
  });
}
