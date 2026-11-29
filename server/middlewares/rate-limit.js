/**
 * Límite de intentos fallidos (009-despliegue-cumplimiento, T045; FR-013, FR-014,
 * research R-09).
 *
 * Cuenta por origen las respuestas 4xx del inicio de sesión y del cambio de
 * contraseña; las correctas se descuentan. Al superar el límite, rechaza sin
 * llegar al servicio (no revela si la cuenta existe ni escribe en la bitácora).
 * El conteo vive en memoria: se pierde si el servidor se reinicia.
 */
import rateLimit from 'express-rate-limit';
import { errores } from '../utils/errors.js';

export const ATTEMPT_LIMIT = Object.freeze({ max: 10, windowMs: 15 * 60 * 1000 });

export function createAttemptLimiter({ max = ATTEMPT_LIMIT.max, windowMs = ATTEMPT_LIMIT.windowMs } = {}) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    // Un fallo del servidor (5xx) no es un intento fallido de la persona usuaria.
    requestWasSuccessful: (req, res) => res.statusCode < 400 || res.statusCode >= 500,
    handler: (req, res, next) => next(errores.demasiadosIntentos()),
  });
}
