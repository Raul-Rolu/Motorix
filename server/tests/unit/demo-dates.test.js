// Fechas de la carga de demostración (009-despliegue-cumplimiento, T082; FR-033;
// data-model.md, «Fechas»). Funciones puras: no usa la base de datos.
import { buildCalendar, parseDate } from '../../../database/demo/dates.mjs';
import { ORDERS } from '../../../database/demo/data.mjs';

const ago = (daysBefore, hour = 10) => ({ daysBefore, hour });
const thisMonth = (daysBefore, hour = 10) => ({ month: 'current', daysBefore, hour });
const lastMonth = (day, hour = 10) => ({ month: 'previous', day, hour });

describe('fecha de referencia', () => {
  test('acepta una fecha real con el formato AAAA-MM-DD', () => {
    expect(parseDate('2026-11-30')).toBe('2026-11-30');
    expect(parseDate('2028-02-29')).toBe('2028-02-29');
  });

  test.each(['30-11-2026', '2026-02-30', '2026-13-01', '2026-1-5', '', 'hoy'])('rechaza «%s»', (texto) => {
    expect(() => parseDate(texto)).toThrow(/--fecha/);
  });
});

describe('con una referencia posterior a hoy', () => {
  const calendario = buildCalendar({ now: '2026-11-28 15:00:00', reference: '2026-11-30' });

  test('los hechos se toman respecto de ahora', () => {
    expect(calendario.at(ago(0, 10))).toBe('2026-11-28 10:00:00');
    expect(calendario.at(ago(6, 10))).toBe('2026-11-22 10:00:00');
    expect(calendario.at(thisMonth(9, 9))).toBe('2026-11-19 09:00:00');
    expect(calendario.at(lastMonth(5, 9))).toBe('2026-10-05 09:00:00');
  });

  test('una hora de hoy que aún no llega se queda en ahora', () => {
    expect(calendario.at(ago(0, 18))).toBe('2026-11-28 15:00:00');
  });

  test('las citas y los mantenimientos siguen a la referencia', () => {
    expect(calendario.onDay(0)).toBe('2026-11-30');
    expect(calendario.onDay(-1)).toBe('2026-11-29');
    expect(calendario.onDay(5)).toBe('2026-12-05');
    expect(calendario.onDay(-20)).toBe('2026-11-10');
  });
});

describe('límites de mes y de año', () => {
  test('al inicio del mes, los hechos del mes actual no pasan al anterior', () => {
    const calendario = buildCalendar({ now: '2026-12-02 20:00:00', reference: '2026-12-02' });

    expect(calendario.at(thisMonth(9, 9))).toBe('2026-12-01 09:00:00');
    expect(calendario.at(ago(6, 10))).toBe('2026-11-26 10:00:00');
    expect(calendario.at(lastMonth(13, 9))).toBe('2026-11-13 09:00:00');
  });

  test('en enero, el mes anterior es diciembre del año previo', () => {
    const calendario = buildCalendar({ now: '2027-01-15 12:00:00', reference: '2027-01-15' });

    expect(calendario.at(lastMonth(5, 9))).toBe('2026-12-05 09:00:00');
  });

  test('con una referencia pasada nada queda después de ella', () => {
    const calendario = buildCalendar({ now: '2026-11-28 15:00:00', reference: '2026-11-10' });

    expect(calendario.at(ago(0, 15))).toBe('2026-11-10 15:00:00');
    expect(calendario.at(ago(2, 9))).toBe('2026-11-08 09:00:00');
    expect(calendario.onDay(1)).toBe('2026-11-11');
  });

  test('el inventario inicial es anterior a cualquier orden', () => {
    const calendario = buildCalendar({ now: '2026-11-28 15:00:00', reference: '2026-11-30' });

    for (const orden of ORDERS) expect(calendario.opening <= calendario.at(orden.createdAt)).toBe(true);
  });
});

describe('coherencia de las órdenes en cualquier día de carga', () => {
  test.each([
    '2026-11-01 00:05:00',
    '2026-11-03 08:00:00',
    '2026-11-29 23:59:00',
    '2027-01-01 07:00:00',
    '2027-03-15 12:00:00',
  ])('cargando el %s nada es futuro ni anterior a su orden', (ahora) => {
    const calendario = buildCalendar({ now: ahora, reference: ahora.slice(0, 10) });

    for (const orden of ORDERS) {
      const creada = calendario.at(orden.createdAt);
      const cambio = calendario.at(orden.statusChangedAt);
      expect({ orden: orden.reason, valida: creada <= cambio && cambio <= ahora }).toEqual({ orden: orden.reason, valida: true });
      for (const pago of orden.payments) {
        const momento = calendario.at(pago.at);
        expect({ orden: orden.reason, valida: creada <= momento && momento <= ahora }).toEqual({ orden: orden.reason, valida: true });
      }
    }
  });
});
