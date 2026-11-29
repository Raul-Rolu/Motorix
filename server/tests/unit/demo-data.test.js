// Conjunto de demostración (009-despliegue-cumplimiento, T081; FR-032, FR-033;
// data-model.md, «Conjunto de demostración»): cantidades, variedad, claves
// naturales y coherencia de los datos. No usa la base de datos.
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
} from '../../../database/demo/data.mjs';
import { DEMO_ACCOUNTS } from '../../../database/demo/passwords.mjs';
import { CLAVES, LIMITES, TELEFONO_PERMITIDO } from '../../utils/settings-defaults.js';

const contar = (lista, campo) =>
  lista.reduce((total, elemento) => ({ ...total, [elemento[campo]]: (total[elemento[campo]] ?? 0) + 1 }), {});
const unicos = (valores) => expect(new Set(valores).size).toBe(valores.length);
const suma = (lineas = []) => lineas.reduce((total, linea) => total + linea.amount, 0);

const refaccion = (code) => PARTS.find((parte) => parte.code === code);
const usos = ORDERS.flatMap((orden) => orden.parts.map((uso) => ({ ...uso, orden })));
const existencia = (parte) =>
  parte.initialStock - usos.filter((uso) => uso.code === parte.code).reduce((total, uso) => total + uso.quantity, 0);
const total = (orden) =>
  suma(orden.services) +
  suma(orden.labor) +
  orden.parts.reduce((acumulado, uso) => acumulado + (uso.priced === false ? 0 : uso.quantity * refaccion(uso.code).salePrice), 0);
const cobrado = (orden) => suma(orden.payments);
const sinPrecio = (orden) => orden.parts.some((uso) => uso.priced === false);
const ACTIVAS = ['RECIBIDO', 'DIAGNOSTICO', 'EN_REPARACION', 'ESPERANDO_REFACCION'];

describe('cantidades y claves naturales', () => {
  test.each([
    ['cuentas', USERS, 3, (u) => u.username],
    ['ajustes', SETTINGS, 7, (s) => s.key],
    ['tipos de servicio', SERVICE_TYPES, 4, (t) => t.name],
    ['clientes', CLIENTS, 10, (c) => c.email],
    ['vehículos', VEHICLES, 12, (v) => v.plates],
    ['refacciones', PARTS, 12, (p) => p.code],
    ['órdenes', ORDERS, 14, (o) => `${o.vehicle}|${o.reason}`],
    ['citas', APPOINTMENTS, 10, (a) => `${a.vehicle}|${a.reason}`],
    ['mantenimientos', MAINTENANCES, 6, (m) => `${m.vehicle}|${m.description}`],
  ])('hay las %s previstas y su clave no se repite', (_nombre, lista, cantidad, clave) => {
    expect(lista).toHaveLength(cantidad);
    unicos(lista.map(clave));
  });

  test('no se fija ningún identificador', () => {
    const todo = [SETTINGS, USERS, SERVICE_TYPES, CLIENTS, VEHICLES, PARTS, ORDERS, APPOINTMENTS, MAINTENANCES];
    expect(JSON.stringify(todo)).not.toMatch(/"(id|\w+Id|\w+_id)":/);
  });

  test('las referencias entre entidades existen', () => {
    const placas = new Set(VEHICLES.map((v) => v.plates));
    const correos = new Set(CLIENTS.map((c) => c.email));
    const tipos = new Set(SERVICE_TYPES.map((t) => t.name));

    for (const vehiculo of VEHICLES) expect(correos.has(vehiculo.owner)).toBe(true);
    for (const fila of [...ORDERS, ...APPOINTMENTS, ...MAINTENANCES]) expect(placas.has(fila.vehicle)).toBe(true);
    for (const uso of usos) expect(refaccion(uso.code)).toBeDefined();
    for (const linea of ORDERS.flatMap((o) => o.services)) {
      if (linea.serviceType) expect(tipos.has(linea.serviceType)).toBe(true);
    }
  });
});

describe('datos evidentemente ficticios', () => {
  test('todos los correos son @example.com (dominio reservado, RFC 2606) y los teléfonos empiezan con 000', () => {
    for (const { email } of [...CLIENTS, ...USERS]) expect(email).toMatch(/^[a-z0-9.]+@example\.com$/);
    for (const { phone } of CLIENTS) expect(phone).toMatch(/^000-\d{3}-\d{4}$/);
  });

  test('las placas empiezan con DEM y las referencias de pago digital son simuladas', () => {
    for (const { plates } of VEHICLES) expect(plates).toMatch(/^DEM-\d{3}-[A-Z]$/);
    for (const pago of ORDERS.flatMap((o) => o.payments)) {
      if (pago.method === 'MERCADO_PAGO') expect(pago.reference).toMatch(/^DEMO-SIM-\d{4}$/);
      else expect(pago.reference).toBeUndefined();
    }
  });

  test('los textos caben en sus columnas', () => {
    const caben = (valores, maximo) => valores.forEach((valor) => expect(valor.length).toBeLessThanOrEqual(maximo));

    caben(CLIENTS.map((c) => c.fullName), 100);
    caben(PARTS.map((p) => p.code), 50);
    caben(SERVICE_TYPES.map((t) => t.name), 80);
    caben([...ORDERS.map((o) => o.reason), ...APPOINTMENTS.map((a) => a.reason), ...MAINTENANCES.map((m) => m.description)], 255);
  });
});

describe('cuentas y configuración', () => {
  test('las cuentas coinciden con las que reciben contraseña', () => {
    expect(USERS.map((u) => u.username)).toEqual(DEMO_ACCOUNTS.map((c) => c.username));
    expect(USERS.map((u) => u.role)).toEqual(['ADMIN', 'RECEPTIONIST', 'MECHANIC']);
    expect(JSON.stringify(USERS)).not.toMatch(/password|hash/i);
  });

  test('los siete ajustes son los del sistema y respetan sus límites', () => {
    expect(SETTINGS.map((s) => s.key).sort()).toEqual(Object.values(CLAVES).sort());
    for (const { key, value } of SETTINGS) {
      expect(typeof value).toBe('string');
      if (LIMITES[key]) {
        expect(Number(value)).toBeGreaterThanOrEqual(LIMITES[key][0]);
        expect(Number(value)).toBeLessThanOrEqual(LIMITES[key][1]);
      }
    }
    expect(SETTINGS.find((s) => s.key === CLAVES.TELEFONO).value).toMatch(TELEFONO_PERMITIDO);
  });

  test('hay tipos con intervalo en días y en kilómetros', () => {
    expect(SERVICE_TYPES.every((t) => t.intervalDays || t.intervalKm)).toBe(true);
    expect(SERVICE_TYPES.some((t) => t.intervalDays)).toBe(true);
    expect(SERVICE_TYPES.some((t) => t.intervalKm)).toBe(true);
  });

  test('hay clientes con más de un vehículo y todos tienen alguno', () => {
    const porCliente = Object.values(contar(VEHICLES, 'owner'));
    expect(porCliente).toHaveLength(CLIENTS.length);
    expect(porCliente.some((n) => n > 1)).toBe(true);
  });
});

describe('inventario', () => {
  const activas = PARTS.filter((p) => p.active);

  test('quedan 2 refacciones bajo mínimo y 1 agotada, y ninguna en negativo', () => {
    for (const parte of PARTS) {
      expect(parte.initialStock).toBeGreaterThan(0);
      expect(existencia(parte)).toBeGreaterThanOrEqual(0);
    }
    expect(activas.filter((p) => existencia(p) === 0)).toHaveLength(1);
    expect(activas.filter((p) => existencia(p) > 0 && existencia(p) <= p.minStock)).toHaveLength(2);
  });

  test('hay 1 sin precio de venta, 1 sin precio de compra y 1 inactiva sin usos', () => {
    expect(PARTS.filter((p) => p.salePrice === null)).toHaveLength(1);
    expect(PARTS.filter((p) => p.purchasePrice === null)).toHaveLength(1);
    expect(PARTS.filter((p) => !p.active)).toHaveLength(1);
    for (const uso of usos) expect(refaccion(uso.code).active).toBe(true);
  });

  test('todo uso lleva precio salvo el caso demostrativo de la refacción sin precio', () => {
    const heredados = usos.filter((uso) => uso.priced === false);
    expect(heredados).toHaveLength(1);
    expect(refaccion(heredados[0].code).salePrice).toBeNull();
    for (const uso of usos.filter((u) => u.priced !== false)) expect(refaccion(uso.code).salePrice).toBeGreaterThan(0);
  });
});

describe('órdenes, cobros y tickets', () => {
  test('cubren los 7 estados, asignadas al mecánico de demostración', () => {
    expect(contar(ORDERS, 'status')).toEqual({
      ENTREGADO: 4, TERMINADO: 2, EN_REPARACION: 2, ESPERANDO_REFACCION: 1, DIAGNOSTICO: 2, RECIBIDO: 2, CANCELADA: 1,
    });
    for (const orden of ORDERS) expect(orden.mechanic).toBe('mecanico');
  });

  test('solo la orden en espera guarda su estado anterior y solo la cancelada su motivo', () => {
    for (const orden of ORDERS) {
      expect(orden.previousState ?? null).toBe(orden.status === 'ESPERANDO_REFACCION' ? 'EN_REPARACION' : null);
      expect(Boolean(orden.cancellationReason)).toBe(orden.status === 'CANCELADA');
    }
  });

  test('hay cierres del mes anterior y del actual', () => {
    const meses = (estado) => ORDERS.filter((o) => o.status === estado).map((o) => o.statusChangedAt.month);
    expect(meses('ENTREGADO').filter((m) => m === 'previous')).toHaveLength(2);
    expect(meses('ENTREGADO').filter((m) => m === 'current')).toHaveLength(2);
    expect(meses('TERMINADO')).toEqual(['current', 'current']);
  });

  test('una sola orden activa está detenida; las demás cambiaron hace un día o menos', () => {
    const dias = Number(SETTINGS.find((s) => s.key === CLAVES.DIAS_ORDEN_DETENIDA).value);
    const activas = ORDERS.filter((o) => ACTIVAS.includes(o.status));
    for (const orden of activas) expect(orden.statusChangedAt.month).toBeUndefined();
    expect(activas.filter((o) => o.statusChangedAt.daysBefore > dias)).toHaveLength(1);
    for (const orden of activas.filter((o) => o.statusChangedAt.daysBefore <= dias)) {
      expect(orden.statusChangedAt.daysBefore).toBeLessThanOrEqual(1);
    }
  });

  test('ningún hecho histórico es futuro ni ocurre antes de crearse su orden', () => {
    // Orden relativo de los momentos: mes anterior (por día) antes que los días recientes.
    const posicion = (m) => (m.month === 'previous' ? -1000 + m.day : -m.daysBefore) * 100 + m.hour;
    const momentos = ORDERS.flatMap((o) => [o.createdAt, o.statusChangedAt, ...o.payments.map((p) => p.at)]);

    for (const momento of momentos) {
      if (momento.month === 'previous') expect(momento.day).toBeGreaterThanOrEqual(1);
      if (momento.month === 'previous') expect(momento.day).toBeLessThanOrEqual(28);
      else expect(momento.daysBefore).toBeGreaterThanOrEqual(0);
    }
    for (const orden of ORDERS) {
      expect(posicion(orden.statusChangedAt)).toBeGreaterThanOrEqual(posicion(orden.createdAt));
      for (const pago of orden.payments) expect(posicion(pago.at)).toBeGreaterThanOrEqual(posicion(orden.createdAt));
    }
  });

  test('el kilometraje de un vehículo no retrocede entre sus órdenes', () => {
    const posicion = (m) => (m.month === 'previous' ? -1000 + m.day : -m.daysBefore);
    for (const { plates } of VEHICLES) {
      const propias = ORDERS.filter((o) => o.vehicle === plates).sort((a, b) => posicion(a.createdAt) - posicion(b.createdAt));
      const kilometros = propias.map((o) => o.mileage);
      expect(kilometros).toEqual([...kilometros].sort((a, b) => a - b));
    }
  });

  test('hay 12 cobros o más con todos los métodos, completos y parciales', () => {
    const pagos = ORDERS.flatMap((o) => o.payments);
    expect(pagos.length).toBeGreaterThanOrEqual(12);
    expect(Object.keys(contar(pagos, 'method')).sort()).toEqual(['CARD', 'CASH', 'MERCADO_PAGO', 'TRANSFER']);
    for (const pago of pagos) expect(pago.amount).toBeGreaterThan(0);

    const conCobros = ORDERS.filter((o) => o.payments.length > 0);
    expect(conCobros.some((o) => cobrado(o) === total(o))).toBe(true);
    expect(conCobros.some((o) => cobrado(o) < total(o))).toBe(true);
  });

  test('ningún cobro excede el total; las entregadas están liquidadas', () => {
    for (const orden of ORDERS) {
      expect({ orden: orden.reason, excede: cobrado(orden) > total(orden) }).toEqual({ orden: orden.reason, excede: false });
      if (orden.status === 'ENTREGADO') expect(cobrado(orden)).toBe(total(orden));
      if (orden.status === 'CANCELADA' || sinPrecio(orden)) expect(orden.payments).toEqual([]);
    }
  });

  test('hay 2 tickets, de órdenes liquidadas y con «Próximo servicio»', () => {
    const conTicket = ORDERS.filter((o) => o.ticket);
    expect(conTicket).toHaveLength(2);
    expect(conTicket.map((o) => o.statusChangedAt.month).sort()).toEqual(['current', 'previous']);
    for (const orden of conTicket) {
      expect(orden.status).toBe('ENTREGADO');
      expect(cobrado(orden)).toBe(total(orden));
      expect(orden.services.some((linea) => linea.serviceType)).toBe(true);
    }
  });
});

describe('citas y mantenimientos', () => {
  test('hay citas del día anterior, del día y del siguiente, completadas y canceladas', () => {
    for (const desfase of [-1, 0, 1]) expect(APPOINTMENTS.some((a) => a.dayOffset === desfase)).toBe(true);
    expect(APPOINTMENTS.some((a) => a.dayOffset === 0 && a.status === 'PROGRAMADA')).toBe(true);
    expect(APPOINTMENTS.some((a) => a.dayOffset === 1 && a.status === 'PROGRAMADA')).toBe(true);
    expect(contar(APPOINTMENTS, 'status').COMPLETADA).toBeGreaterThan(0);
    expect(contar(APPOINTMENTS, 'status').CANCELADA).toBeGreaterThan(0);
    unicos(APPOINTMENTS.map((a) => `${a.vehicle}|${a.dayOffset}|${a.time}`));
    for (const cita of APPOINTMENTS) {
      expect(cita.time).toMatch(/^\d{2}:\d{2}$/);
      expect(Boolean(cita.cancellationReason)).toBe(cita.status === 'CANCELADA');
      if (cita.status === 'COMPLETADA') expect(cita.dayOffset).toBeLessThan(0);
    }
  });

  test('hay mantenimientos vencidos, próximos (por fecha y kilometraje) y completados', () => {
    const margenDias = Number(SETTINGS.find((s) => s.key === CLAVES.MARGEN_DIAS).value);
    const margenKm = Number(SETTINGS.find((s) => s.key === CLAVES.MARGEN_KM).value);
    const kilometraje = (placas) => Math.max(0, ...ORDERS.filter((o) => o.vehicle === placas).map((o) => o.mileage));
    const pendientes = MAINTENANCES.filter((m) => m.status === 'PENDING');

    expect(pendientes.some((m) => m.dayOffset < 0)).toBe(true);
    expect(pendientes.some((m) => m.targetMileage && m.targetMileage <= kilometraje(m.vehicle))).toBe(true);
    expect(pendientes.some((m) => m.dayOffset > 0 && m.dayOffset <= margenDias)).toBe(true);
    expect(
      pendientes.some((m) => m.targetMileage > kilometraje(m.vehicle) && m.targetMileage - kilometraje(m.vehicle) <= margenKm)
    ).toBe(true);
    const completados = MAINTENANCES.filter((m) => m.status === 'COMPLETED');
    expect(completados.length).toBeGreaterThan(0);
    for (const m of completados) expect(m.completedAt.daysBefore).toBeGreaterThanOrEqual(0);
    for (const m of MAINTENANCES) expect(m.dayOffset !== undefined || m.targetMileage !== undefined).toBe(true);
  });
});
