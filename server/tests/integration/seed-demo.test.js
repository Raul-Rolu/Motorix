// Carga de demostración sobre `motorix_test`: contenido (009-despliegue-cumplimiento,
// T078; FR-032, FR-033). ATENCIÓN: como todas las suites de integración, VACÍA las
// tablas de la base de pruebas antes y después.
//
// Las contraseñas se generan al ejecutar las pruebas. La carga se hace una vez con
// la fecha de hoy y las comprobaciones leen su resultado por SQL y por la API.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { crearApp } from '../../app.js';
import { getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const generar = () => `Aa1${randomBytes(12).toString('base64url')}`;
const CLAVES = {
  DEMO_ADMIN_PASSWORD: generar(),
  DEMO_RECEPCION_PASSWORD: generar(),
  DEMO_MECANICO_PASSWORD: generar(),
};
const ESPERA = 180000;

/** `AAAA-MM-DD` en la hora local, con un desfase en días. */
function fecha(desfase = 0) {
  const dia = new Date();
  dia.setDate(dia.getDate() + desfase);
  const dos = (n) => String(n).padStart(2, '0');
  return `${dia.getFullYear()}-${dos(dia.getMonth() + 1)}-${dos(dia.getDate())}`;
}

const cargar = (referencia) =>
  spawnSync(
    process.execPath,
    [
      path.join(raiz, 'database', 'demo', 'seed-demo.mjs'),
      `--confirmar=${nombreBasePruebas()}`,
      `--fecha=${referencia}`,
    ],
    {
      cwd: raiz,
      env: { ...process.env, ...CLAVES, DB_NAME: nombreBasePruebas() },
      encoding: 'utf8',
      timeout: ESPERA,
    }
  );

const filas = async (sql, parametros) => (await getPool().query(sql, parametros))[0];
const valor = async (sql, parametros) => Number(Object.values((await filas(sql, parametros))[0])[0]);
const contar = (tabla, condicion = '1 = 1') => valor(`SELECT COUNT(*) FROM ${tabla} WHERE ${condicion}`);
const agrupar = async (sql) => Object.fromEntries((await filas(sql)).map((f) => [f.clave, Number(f.total)]));

/** Hechos que ya ocurrieron: ninguna de estas fechas puede ser futura. */
const HISTORICOS = [
  ['service_orders', 'created_at'],
  ['service_orders', 'status_changed_at'],
  ['order_entries', 'created_at'],
  ['order_parts', 'created_at'],
  ['inventory_movements', 'created_at'],
  ['payments', 'created_at'],
  ['tickets', 'issued_at'],
  ['maintenance_plans', 'completed_at'],
];

let corrida;
let aceptacionesTrasCargar;

beforeAll(async () => {
  process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
  await prepararBaseDePruebas();
  await limpiarTablas();
  corrida = cargar(fecha());
  aceptacionesTrasCargar = await contar('terms_acceptances');
}, ESPERA + 60000);

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
}, ESPERA);

describe('ejecución', () => {
  test('termina sin errores, informa el destino y no muestra contraseñas', () => {
    expect(`${corrida.status} ${corrida.stderr}`).toBe('0 ');
    expect(corrida.stdout).toContain(`Base: ${nombreBasePruebas()}`);
    for (const clave of Object.values(CLAVES)) {
      expect({ muestraUnaContrasena: corrida.stdout.includes(clave) }).toEqual({ muestraUnaContrasena: false });
    }
  });
});

describe('cantidades y variedad', () => {
  test('tres cuentas activas con sus roles y su alta en la bitácora', async () => {
    expect(await filas('SELECT username, role, active FROM users ORDER BY username')).toEqual([
      { username: 'admin', role: 'ADMIN', active: 1 },
      { username: 'mecanico', role: 'MECHANIC', active: 1 },
      { username: 'recepcion', role: 'RECEPTIONIST', active: 1 },
    ]);
    expect(await contar('audit_log', "action = 'USER_CREATED'")).toBe(3);
  });

  test.each([
    ['settings', 7],
    ['service_types', 4],
    ['clients', 10],
    ['vehicles', 12],
    ['parts', 12],
    ['service_orders', 14],
    ['tickets', 2],
    ['appointments', 10],
    ['maintenance_plans', 6],
  ])('crea las filas previstas en %s', async (tabla, total) => {
    expect(await contar(tabla)).toBe(total);
  });

  test('los clientes usan correos @example.com y hay quien tiene varios vehículos', async () => {
    expect(await contar('clients', "email LIKE '%@example.com'")).toBe(10);
    expect(await filas('SELECT client_id FROM vehicles GROUP BY client_id HAVING COUNT(*) > 1')).not.toHaveLength(0);
  });

  test.each([
    ['2 bajo mínimo', 'is_active = 1 AND stock > 0 AND stock <= min_stock', 2],
    ['1 agotada', 'is_active = 1 AND stock = 0', 1],
    ['1 sin precio de venta', 'sale_price IS NULL', 1],
    ['1 sin precio de compra', 'purchase_price IS NULL', 1],
    ['1 inactiva', 'is_active = 0', 1],
  ])('en el inventario hay %s', async (_caso, condicion, total) => {
    expect(await contar('parts', condicion)).toBe(total);
  });

  test('las órdenes cubren los 7 estados y son del mecánico de demostración', async () => {
    const estados = await agrupar('SELECT status AS clave, COUNT(*) AS total FROM service_orders GROUP BY status');

    expect(Object.keys(estados).sort()).toEqual(
      ['CANCELADA', 'DIAGNOSTICO', 'ENTREGADO', 'EN_REPARACION', 'ESPERANDO_REFACCION', 'RECIBIDO', 'TERMINADO']
    );
    expect(await contar('service_orders o JOIN users u ON u.id = o.mechanic_id', "u.username = 'mecanico'")).toBe(14);
  });

  test('hay cierres del mes anterior y del actual', async () => {
    const cerradas = "status IN ('TERMINADO', 'ENTREGADO')";

    expect(await contar('service_orders', `${cerradas} AND DATE_FORMAT(status_changed_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`)).toBeGreaterThanOrEqual(2);
    expect(await contar('service_orders', `${cerradas} AND DATE_FORMAT(status_changed_at, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')`)).toBeGreaterThanOrEqual(2);
  });

  test('hay 12 cobros o más con los cuatro métodos', async () => {
    expect(await contar('payments')).toBeGreaterThanOrEqual(12);
    const metodos = await agrupar('SELECT method AS clave, COUNT(*) AS total FROM payments GROUP BY method');
    expect(Object.keys(metodos).sort()).toEqual(['CARD', 'CASH', 'MERCADO_PAGO', 'TRANSFER']);
  });

  test('los tickets guardan la instantánea del taller y un folio correlativo del año', async () => {
    const tickets = await filas('SELECT folio, shop_name, shop_address, shop_phone FROM tickets ORDER BY folio');

    for (const ticket of tickets) {
      expect(ticket.folio).toMatch(/^TCK-\d{4}-\d{4}$/);
      expect(ticket.shop_name && ticket.shop_address && ticket.shop_phone).toBeTruthy();
    }
    // La numeración empieza en 1 cada año (en enero los dos tickets caen en años distintos).
    const porAnio = {};
    for (const { folio } of tickets) (porAnio[folio.slice(4, 8)] ??= []).push(Number(folio.slice(-4)));
    for (const numeros of Object.values(porAnio)) expect(numeros).toEqual(numeros.map((_n, indice) => indice + 1));
  });
});

describe('coherencia', () => {
  test('la existencia es la suma de los movimientos y nunca es negativa', async () => {
    const descuadres = await filas(`
      SELECT p.code, p.stock,
             COALESCE(SUM(CASE m.movement_type WHEN 'IN' THEN ABS(m.quantity)
                                               WHEN 'OUT' THEN -ABS(m.quantity)
                                               ELSE m.quantity END), 0) AS acumulado
      FROM parts p LEFT JOIN inventory_movements m ON m.part_id = p.id
      GROUP BY p.id, p.code, p.stock
      HAVING p.stock <> acumulado OR p.stock < 0`);

    expect(descuadres).toEqual([]);
    expect(await contar('parts p', 'NOT EXISTS (SELECT 1 FROM inventory_movements m WHERE m.part_id = p.id)')).toBe(0);
  });

  test('cada uso de refacción tiene su salida y solo uno queda sin precio', async () => {
    expect(await contar('order_parts', 'unit_price IS NULL')).toBe(1);
    expect(await contar('inventory_movements', "movement_type = 'OUT'")).toBe(await contar('order_parts'));
  });

  test('los cobros completados no exceden el total de su orden y las entregadas están liquidadas', async () => {
    const ordenes = await filas(`
      SELECT o.id, o.status,
        (SELECT COALESCE(SUM(amount), 0) FROM order_services s WHERE s.order_id = o.id)
        + (SELECT COALESCE(SUM(amount), 0) FROM order_labor l WHERE l.order_id = o.id)
        + (SELECT COALESCE(SUM(quantity * unit_price), 0) FROM order_parts r WHERE r.order_id = o.id) AS total,
        (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.order_id = o.id AND p.status = 'COMPLETED') AS cobrado
      FROM service_orders o`);

    expect(ordenes.filter((o) => Number(o.cobrado) > Number(o.total))).toEqual([]);
    expect(ordenes.filter((o) => o.status === 'ENTREGADO' && Number(o.cobrado) !== Number(o.total))).toEqual([]);
  });

  test.each(HISTORICOS)('%s.%s nunca está en el futuro', async (tabla, columna) => {
    expect(await contar(tabla, `${columna} > NOW()`)).toBe(0);
  });

  test('nada ocurre antes de crearse su orden', async () => {
    expect(await contar('service_orders', 'status_changed_at < created_at')).toBe(0);
    expect(await contar('payments p JOIN service_orders o ON o.id = p.order_id', 'p.created_at < o.created_at')).toBe(0);
  });

  test('las citas se fechan respecto de la referencia', async () => {
    for (const desfase of [-1, 0, 1]) {
      expect(await contar('appointments', `appointment_date = '${fecha(desfase)}'`)).toBeGreaterThan(0);
    }
  });

  test('publica la versión 2 de los términos sin aceptaciones', async () => {
    expect(await filas('SELECT version FROM terms_versions')).toEqual([{ version: 2 }]);
    expect(aceptacionesTrasCargar).toBe(0);
    expect(await contar('client_notices')).toBe(0);
  });
});

describe('lo que se ve en el sistema', () => {
  const app = crearApp();
  let cabecera;

  beforeAll(async () => {
    const acceso = await request(app)
      .post('/api/auth/login')
      .send({ identificacion: 'admin', contrasena: CLAVES.DEMO_ADMIN_PASSWORD });
    cabecera = { Authorization: `Bearer ${acceso.body.token}` };
    const vigente = await request(app).get('/api/terms/current').set(cabecera);
    await request(app).post('/api/terms/accept').set(cabecera).send({ termsVersionId: vigente.body.vigente?.id });
  });

  const leer = async (ruta) => {
    const respuesta = await request(app).get(ruta).set(cabecera);
    expect({ ruta, estado: respuesta.status }).toEqual({ ruta, estado: 200 });
    return respuesta.body;
  };

  test.each([
    ['recepcion', 'DEMO_RECEPCION_PASSWORD'],
    ['mecanico', 'DEMO_MECANICO_PASSWORD'],
  ])('la cuenta %s entra con su contraseña', async (usuario, variable) => {
    const acceso = await request(app).post('/api/auth/login').send({ identificacion: usuario, contrasena: CLAVES[variable] });

    expect(acceso.status).toBe(200);
  });

  test('aparecen los cinco avisos y solo una orden detenida', async () => {
    const { datos } = await leer('/api/notifications');

    for (const grupo of ['MANTENIMIENTO_VENCIDO', 'MANTENIMIENTO_PROXIMO', 'CITA_DEL_DIA', 'ORDEN_DETENIDA', 'STOCK']) {
      expect({ grupo, hay: datos.some((aviso) => aviso.grupo === grupo) }).toEqual({ grupo, hay: true });
    }
    expect(datos.filter((aviso) => aviso.grupo === 'ORDEN_DETENIDA')).toHaveLength(1);
  });

  test('hay hechos pendientes de avisar de los tres tipos', async () => {
    const { datos } = await leer('/api/client-notices/pending');

    expect([...new Set(datos.map((hecho) => hecho.tipo))].sort()).toEqual(['CITA_MANANA', 'MANTENIMIENTO', 'ORDEN_TERMINADA']);
  });

  test.each(['MES_ACTUAL', 'MES_ANTERIOR'])('los cinco reportes tienen datos (%s)', async (periodo) => {
    const ingresos = await leer(`/api/reports/income?periodo=${periodo}`);
    expect(ingresos.total).toBeGreaterThan(0);

    for (const reporte of ['services', 'productivity', 'parts', 'rotation']) {
      const { datos } = await leer(`/api/reports/${reporte}?periodo=${periodo}`);
      expect({ reporte, filas: datos.length > 0 }).toEqual({ reporte, filas: true });
    }
  });

  test('los tickets muestran el próximo servicio', async () => {
    const conTicket = await filas('SELECT order_id FROM tickets');

    for (const { order_id: orden } of conTicket) {
      expect((await leer(`/api/tickets/${orden}`)).proximoServicio).toBeDefined();
    }
  });
});

describe('con una fecha de referencia futura', () => {
  beforeAll(async () => {
    await limpiarTablas();
    corrida = cargar(fecha(5));
  }, ESPERA + 60000);

  test('termina sin errores', () => {
    expect(`${corrida.status} ${corrida.stderr}`).toBe('0 ');
  });

  test.each(HISTORICOS)('%s.%s sigue sin estar en el futuro', async (tabla, columna) => {
    expect(await contar(tabla, `${columna} > NOW()`)).toBe(0);
  });

  test('las citas se mueven con la referencia', async () => {
    expect(await contar('appointments', `appointment_date = '${fecha(5)}'`)).toBeGreaterThan(0);
  });
});
