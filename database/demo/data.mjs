/**
 * Datos ficticios de demostración (009-despliegue-cumplimiento, T081; FR-032,
 * FR-033; data-model.md, «Conjunto de demostración»).
 *
 * Solo datos, sin identificadores: cada entidad se reconoce por su clave natural.
 * Las contraseñas no están aquí (ver passwords.mjs).
 *
 * Momentos de los hechos históricos, relativos a la fecha base de la carga:
 *   ago(n)      n días antes.
 *   thisMonth(n) n días antes, sin salir del mes de la fecha base.
 *   lastMonth(d) día d del mes anterior.
 * Las citas y los mantenimientos usan `dayOffset`: días respecto de la fecha de
 * referencia.
 */

const ago = (daysBefore, hour = 10) => ({ daysBefore, hour });
const thisMonth = (daysBefore, hour = 10) => ({ month: 'current', daysBefore, hour });
const lastMonth = (day, hour = 10) => ({ month: 'previous', day, hour });

export const USERS = [
  { username: 'admin', email: 'admin@example.com', fullName: 'Administración de Ejemplo', role: 'ADMIN' },
  { username: 'recepcion', email: 'recepcion@example.com', fullName: 'Recepción de Ejemplo', role: 'RECEPTIONIST' },
  { username: 'mecanico', email: 'mecanico@example.com', fullName: 'Mecánica de Ejemplo', role: 'MECHANIC' },
];

export const SETTINGS = [
  { key: 'shop.name', value: 'Motorix' },
  { key: 'shop.address', value: 'Calle de Ejemplo 100, Col. Demostración' },
  { key: 'shop.phone', value: '000-000-0100' },
  { key: 'maintenance.margin_days', value: '30' },
  { key: 'maintenance.margin_km', value: '1000' },
  { key: 'orders.stalled_days', value: '3' },
  { key: 'session.inactivity_minutes', value: '30' },
];

export const SERVICE_TYPES = [
  { name: 'Cambio de aceite', intervalDays: 180, intervalKm: 5000 },
  { name: 'Afinación', intervalDays: 365, intervalKm: 10000 },
  { name: 'Revisión de frenos', intervalDays: 180, intervalKm: null },
  { name: 'Rotación de neumáticos', intervalDays: null, intervalKm: 10000 },
];

export const CLIENTS = [
  { email: 'alma@example.com', fullName: 'Alma Ejemplo Rivera', phone: '000-100-0001', notes: 'Prefiere que la contacten por la tarde.' },
  { email: 'bruno@example.com', fullName: 'Bruno Muestra Salas', phone: '000-100-0002' },
  { email: 'carla@example.com', fullName: 'Carla Prueba Ortiz', phone: '000-100-0003' },
  { email: 'daniel@example.com', fullName: 'Daniel Ficticio Luna', phone: '000-100-0004' },
  { email: 'elena@example.com', fullName: 'Elena Modelo Vega', phone: '000-100-0005' },
  { email: 'fabian@example.com', fullName: 'Fabián Demo Cruz', phone: '000-100-0006' },
  { email: 'gloria@example.com', fullName: 'Gloria Ensayo Pineda', phone: '000-100-0007' },
  { email: 'hugo@example.com', fullName: 'Hugo Maqueta Soto', phone: '000-100-0008' },
  { email: 'irene@example.com', fullName: 'Irene Simulada Campos', phone: '000-100-0009' },
  { email: 'julian@example.com', fullName: 'Julián Boceto Mora', phone: '000-100-0010' },
];

const vehicle = (plates, owner, brand, model, year, color) => ({ plates, owner: `${owner}@example.com`, brand, model, year, color });

export const VEHICLES = [
  vehicle('DEM-001-A', 'alma', 'Nissan', 'Versa', 2019, 'Gris'),
  vehicle('DEM-002-A', 'bruno', 'Chevrolet', 'Aveo', 2018, 'Rojo'),
  vehicle('DEM-003-A', 'carla', 'Volkswagen', 'Jetta', 2020, 'Blanco'),
  vehicle('DEM-004-A', 'daniel', 'Toyota', 'Corolla', 2021, 'Azul'),
  vehicle('DEM-005-A', 'elena', 'Mazda', 'Mazda 3', 2017, 'Negro'),
  vehicle('DEM-006-A', 'fabian', 'Kia', 'Rio', 2022, 'Plata'),
  vehicle('DEM-007-A', 'gloria', 'Ford', 'Ranger', 2016, 'Blanco'),
  vehicle('DEM-008-A', 'hugo', 'Honda', 'Civic', 2019, 'Azul'),
  vehicle('DEM-009-A', 'irene', 'Hyundai', 'Accent', 2020, 'Gris'),
  vehicle('DEM-010-A', 'julian', 'Renault', 'Duster', 2018, 'Verde'),
  vehicle('DEM-011-A', 'alma', 'Suzuki', 'Swift', 2023, 'Rojo'),
  vehicle('DEM-012-A', 'bruno', 'Seat', 'Ibiza', 2021, 'Negro'),
];

const part = (code, name, category, minStock, initialStock, salePrice, purchasePrice, active = true) =>
  ({ code, name, category, brand: 'Marca de ejemplo', minStock, initialStock, salePrice, purchasePrice, active });

export const PARTS = [
  part('FRN-DEM-01', 'Balatas delanteras', 'FRENOS', 4, 12, 650, 420),
  part('ACE-DEM-02', 'Aceite 5W-30 (litro)', 'LUBRICANTES', 10, 40, 180, 120),
  part('FIL-DEM-03', 'Filtro de aceite', 'MOTOR', 5, 20, 150, 90),
  part('FIL-DEM-04', 'Filtro de aire', 'MOTOR', 4, 10, 220, 140),
  part('BUJ-DEM-05', 'Bujía de iridio', 'ELECTRICO', 8, 24, 120, 75),
  part('BAT-DEM-06', 'Batería de 12 V', 'ELECTRICO', 3, 4, 2100, 1500),
  part('AMO-DEM-07', 'Amortiguador delantero', 'SUSPENSION', 4, 6, 1250, 850),
  part('ANT-DEM-08', 'Anticongelante (galón)', 'CLIMA', 3, 2, 260, 170),
  part('BAN-DEM-09', 'Banda de accesorios', 'MOTOR', 2, 8, null, 180),
  part('LLA-DEM-10', 'Llanta 185/65 R15', 'NEUMATICOS', 4, 12, 1450, null),
  part('CLU-DEM-11', 'Kit de embrague', 'TRANSMISION', 1, 3, 3200, 2300),
  part('ESC-DEM-12', 'Escobillas limpiadoras', 'OTRO', 2, 5, 190, 110, false),
];

const line = (description, amount, serviceType) => ({ description, amount, ...(serviceType && { serviceType }) });
const use = (code, quantity) => ({ code, quantity });
const pay = (method, amount, at, reference) => ({ method, amount, at, ...(reference && { reference }) });
const note = (type, content) => ({ type, content });

const order = (vehiclePlates, reason, status, mileage, createdAt, statusChangedAt, detail = {}) => ({
  vehicle: vehiclePlates,
  reason,
  status,
  mechanic: 'mecanico',
  mileage,
  createdAt,
  statusChangedAt,
  services: [],
  labor: [],
  parts: [],
  entries: [],
  payments: [],
  ticket: false,
  ...detail,
});

export const ORDERS = [
  order('DEM-001-A', 'Cambio de aceite y filtros', 'ENTREGADO', 40000, lastMonth(5, 9), lastMonth(6, 13), {
    services: [line('Cambio de aceite', 450, 'Cambio de aceite')],
    labor: [line('Mano de obra', 250)],
    parts: [use('ACE-DEM-02', 4), use('FIL-DEM-03', 1)],
    entries: [note('DIAGNOSTIC', 'Aceite degradado y filtro saturado.'), note('RECOMMENDATION', 'Regresar en seis meses.')],
    payments: [pay('CASH', 1570, lastMonth(6, 12))],
    ticket: true,
  }),
  order('DEM-002-A', 'Cambio de balatas delanteras', 'ENTREGADO', 55000, lastMonth(12, 9), lastMonth(13, 17), {
    services: [line('Revisión y cambio de frenos', 500, 'Revisión de frenos')],
    labor: [line('Mano de obra', 400)],
    parts: [use('FRN-DEM-01', 1)],
    entries: [note('DIAGNOSTIC', 'Balatas delanteras al límite.')],
    payments: [pay('CARD', 800, lastMonth(12, 11)), pay('TRANSFER', 750, lastMonth(13, 16))],
  }),
  order('DEM-003-A', 'Afinación mayor', 'ENTREGADO', 61000, thisMonth(9, 9), thisMonth(8, 17), {
    services: [line('Afinación', 900, 'Afinación')],
    labor: [line('Mano de obra', 500)],
    parts: [use('BUJ-DEM-05', 4), use('FIL-DEM-04', 1)],
    entries: [note('DIAGNOSTIC', 'Bujías desgastadas.'), note('OBSERVATION', 'Se probó en carretera.')],
    payments: [pay('TRANSFER', 1000, thisMonth(9, 11)), pay('MERCADO_PAGO', 1100, thisMonth(8, 16), 'DEMO-SIM-0001')],
    ticket: true,
  }),
  order('DEM-004-A', 'Cambio de batería', 'ENTREGADO', 28500, thisMonth(4, 9), thisMonth(3, 12), {
    services: [line('Diagnóstico eléctrico', 200)],
    labor: [line('Mano de obra', 150)],
    parts: [use('BAT-DEM-06', 1)],
    entries: [note('DIAGNOSTIC', 'La batería no retiene carga.')],
    payments: [pay('CARD', 2450, thisMonth(3, 11))],
  }),
  order('DEM-005-A', 'Cambio de amortiguadores', 'TERMINADO', 87000, thisMonth(5, 9), thisMonth(1, 14), {
    services: [line('Suspensión delantera', 600)],
    labor: [line('Mano de obra', 700)],
    parts: [use('AMO-DEM-07', 4)],
    entries: [note('DIAGNOSTIC', 'Amortiguadores con fuga.'), note('RECOMMENDATION', 'Alinear después de 100 km.')],
    payments: [pay('CASH', 2000, thisMonth(5, 11)), pay('CARD', 1500, thisMonth(1, 15))],
  }),
  order('DEM-006-A', 'Cambio de llantas', 'TERMINADO', 33000, thisMonth(3, 9), thisMonth(2, 16), {
    services: [line('Rotación y balanceo', 350, 'Rotación de neumáticos')],
    labor: [line('Mano de obra', 200)],
    parts: [use('LLA-DEM-10', 2)],
    entries: [note('OBSERVATION', 'Llantas delanteras sin dibujo.')],
    payments: [pay('TRANSFER', 1450, thisMonth(2, 11)), pay('MERCADO_PAGO', 1000, thisMonth(2, 17), 'DEMO-SIM-0002')],
  }),
  order('DEM-007-A', 'Cambio de embrague', 'EN_REPARACION', 142000, ago(2, 9), ago(1, 10), {
    services: [line('Embrague', 900)],
    labor: [line('Mano de obra', 1200)],
    parts: [use('CLU-DEM-11', 1)],
    entries: [note('DIAGNOSTIC', 'El embrague patina en cuesta.')],
    payments: [pay('CASH', 2000, ago(2, 11)), pay('TRANSFER', 500, ago(1, 12))],
  }),
  order('DEM-008-A', 'Fuga de anticongelante', 'EN_REPARACION', 49000, ago(1, 9), ago(0, 8), {
    services: [line('Sistema de enfriamiento', 350)],
    labor: [line('Mano de obra', 300)],
    parts: [use('ANT-DEM-08', 2)],
    entries: [note('DIAGNOSTIC', 'Manguera superior agrietada.')],
    payments: [pay('CARD', 500, ago(1, 11))],
  }),
  order('DEM-009-A', 'Ruido en la banda del motor', 'ESPERANDO_REFACCION', 37500, ago(2, 9), ago(1, 11), {
    previousState: 'EN_REPARACION',
    services: [line('Revisión de bandas', 250)],
    labor: [line('Mano de obra', 200)],
    parts: [{ ...use('BAN-DEM-09', 1), priced: false }],
    entries: [note('OBSERVATION', 'Falta definir el precio de la banda.')],
  }),
  order('DEM-010-A', 'Testigo de motor encendido', 'DIAGNOSTICO', 73000, ago(7, 9), ago(6, 10), {
    services: [line('Diagnóstico con escáner', 350)],
    entries: [note('OBSERVATION', 'En espera de autorización para revisar sensores.')],
  }),
  order('DEM-011-A', 'Vibración al frenar', 'DIAGNOSTICO', 12000, ago(1, 10), ago(0, 9), {
    services: [line('Revisión de frenos', 300, 'Revisión de frenos')],
    entries: [note('DIAGNOSTIC', 'Discos con deformación leve.')],
  }),
  order('DEM-012-A', 'Revisión previa a viaje', 'RECIBIDO', 26000, ago(0, 8), ago(0, 8)),
  order('DEM-001-A', 'Rotación de neumáticos programada', 'RECIBIDO', 42500, ago(1, 15), ago(1, 15), {
    services: [line('Rotación de neumáticos', 280, 'Rotación de neumáticos')],
  }),
  order('DEM-002-A', 'Pintura de la defensa', 'CANCELADA', 56800, thisMonth(6, 9), thisMonth(5, 12), {
    cancellationReason: 'La persona cliente no autorizó el presupuesto.',
    services: [line('Valoración de pintura', 300)],
  }),
];

const appointment = (vehiclePlates, reason, dayOffset, time, status = 'PROGRAMADA', cancellationReason) =>
  ({ vehicle: vehiclePlates, reason, dayOffset, time, status, ...(cancellationReason && { cancellationReason }) });

export const APPOINTMENTS = [
  appointment('DEM-003-A', 'Revisión posterior a la afinación', -6, '10:00', 'COMPLETADA'),
  appointment('DEM-004-A', 'Prueba de la batería', -2, '09:00', 'COMPLETADA'),
  appointment('DEM-005-A', 'Cotización de suspensión', -1, '11:00', 'COMPLETADA'),
  appointment('DEM-006-A', 'Revisión de dirección', -1, '16:00', 'CANCELADA', 'La persona cliente reprogramó.'),
  appointment('DEM-007-A', 'Entrega de presupuesto', 0, '09:00'),
  appointment('DEM-011-A', 'Seguimiento de frenos', 0, '12:30'),
  appointment('DEM-012-A', 'Servicio de afinación', 1, '10:00'),
  appointment('DEM-008-A', 'Cambio de aceite', 1, '15:00'),
  appointment('DEM-009-A', 'Instalación de la banda', 3, '09:30'),
  appointment('DEM-010-A', 'Revisión del aire acondicionado', 5, '13:00', 'CANCELADA', 'El taller no tenía disponibilidad.'),
];

export const MAINTENANCES = [
  { vehicle: 'DEM-001-A', description: 'Cambio de aceite', dayOffset: -10, status: 'PENDING' },
  { vehicle: 'DEM-003-A', description: 'Rotación de neumáticos', targetMileage: 60800, status: 'PENDING' },
  { vehicle: 'DEM-004-A', description: 'Revisión de frenos', dayOffset: 12, status: 'PENDING' },
  { vehicle: 'DEM-006-A', description: 'Afinación', targetMileage: 33600, status: 'PENDING' },
  { vehicle: 'DEM-002-A', description: 'Cambio de anticongelante', dayOffset: -20, status: 'COMPLETED', completedAt: ago(7, 12) },
  { vehicle: 'DEM-005-A', description: 'Cambio de la banda de distribución', dayOffset: 180, targetMileage: 100000, status: 'PENDING' },
];
