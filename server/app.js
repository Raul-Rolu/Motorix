/**
 * Aplicación Express (T017, Principio II y VI).
 *
 * Monta la salud del servicio, los ruteadores de cada módulo y el manejo
 * centralizado de errores (que debe ir SIEMPRE al final).
 */
import express from 'express';
import { getPool } from './config/db.js';
import { cors } from './middlewares/cors.js';
import { errorHandler } from './middlewares/error-handler.js';
import { createAttemptLimiter } from './middlewares/rate-limit.js';
import { getTrustProxyHops } from './utils/env-check.js';
import { authRoutes } from './routes/auth-routes.js';
import { userRoutes } from './routes/user-routes.js';
import { clientRoutes } from './routes/client-routes.js';
import { vehicleRoutes } from './routes/vehicle-routes.js';
import { orderRoutes } from './routes/order-routes.js';
import { appointmentRoutes } from './routes/appointment-routes.js';
import { maintenanceRoutes } from './routes/maintenance-routes.js';
import { partRoutes } from './routes/part-routes.js';
import { paymentRoutes } from './routes/payment-routes.js';
import { ticketRoutes } from './routes/ticket-routes.js';
import { dashboardRoutes } from './routes/dashboard-routes.js';
import { meRoutes } from './routes/me-routes.js';
import { notificationRoutes } from './routes/notification-routes.js';
import { clientNoticeRoutes } from './routes/client-notice-routes.js';
import { settingsRoutes } from './routes/settings-routes.js';
import { serviceTypeRoutes } from './routes/service-type-routes.js';
import { auditRoutes } from './routes/audit-routes.js';
import { termsRoutes } from './routes/terms-routes.js';
import { reportRoutes } from './routes/report-routes.js';

/** Tiempo máximo que la salud espera a la base antes de darla por caída (FR-015). */
const ESPERA_SALUD_MS = 3000;

/** ¿La base contesta a tiempo? Nunca lanza. */
async function baseResponde() {
  let limite;
  const consulta = (async () => {
    await getPool().query('SELECT 1');
    return true;
  })().catch(() => false);
  const espera = new Promise((resolver) => {
    limite = setTimeout(() => resolver(false), ESPERA_SALUD_MS);
  });
  try {
    return await Promise.race([consulta, espera]);
  } finally {
    clearTimeout(limite);
  }
}

/**
 * @param {{ limiteIntentos?: { max?: number, windowMs?: number } }} [opciones]
 *   `limiteIntentos` solo se usa desde las pruebas: no hay ninguna variable de
 *   entorno que debilite el límite en producción.
 */
export function crearApp({ limiteIntentos } = {}) {
  const app = express();

  // Detrás del proxy del proveedor, el origen real sale de X-Forwarded-For solo
  // para el número de saltos configurado (FR-012).
  app.set('trust proxy', getTrustProxyHops());
  app.use(cors());
  // Antes de leer el cuerpo, para que también cuenten las peticiones mal formadas.
  app.use(['/api/auth/login', '/api/auth/change-password'], createAttemptLimiter(limiteIntentos));
  app.use(express.json());

  // Salud del servicio y de la conexión a la base de datos: 503 si la base falla.
  app.get('/api/health', async (req, res) => {
    if (process.env.LOG_CLIENT_IP === 'true') {
      // Temporal, solo en el registro del servicio, para ajustar TRUST_PROXY.
      const reenviadas = String(req.headers['x-forwarded-for'] ?? '').split(',').filter((v) => v.trim());
      console.log(`[proxy] IP resuelta: ${req.ip} | direcciones en X-Forwarded-For: ${reenviadas.length}`);
    }
    const ok = await baseResponde();
    res.status(ok ? 200 : 503).json({
      servicio: 'motorix-api',
      estado: ok ? 'ok' : 'degradado',
      baseDatos: ok ? 'ok' : 'error',
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/vehicles', vehicleRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/maintenances', maintenanceRoutes);
  app.use('/api/parts', partRoutes);
  // Pagos: los rutas propias incluyen /orders/:id/payments (Sprint 4, T016).
  app.use('/api', paymentRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/me', meRoutes);
  // 007-notificaciones-internas: un router por recurso en su prefijo.
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/client-notices', clientNoticeRoutes);
  // 008-configuracion-seguridad-reportes: configuración del taller (solo ADMIN).
  app.use('/api/settings', settingsRoutes);
  // Catálogo de tipos de servicio: lectura para los tres roles, administración de ADMIN.
  app.use('/api/service-types', serviceTypeRoutes);
  // Bitácora de acciones sensibles: solo consulta y solo ADMIN.
  app.use('/api/audit-log', auditRoutes);
  // Términos y condiciones con aviso de privacidad (compuerta de aceptación en `auth`).
  app.use('/api/terms', termsRoutes);
  // Reportes (solo ADMIN, solo lectura; 008, bloque P3).
  app.use('/api/reports', reportRoutes);

  // Manejo centralizado de errores (al final de la cadena).
  app.use(errorHandler);

  return app;
}
