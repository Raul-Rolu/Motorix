/**
 * Permiso de origen para el cliente web (009-despliegue-cumplimiento, T044;
 * FR-011, research R-08, contrato «CORS»).
 *
 * Solo los orígenes exactos de `CORS_ORIGIN` (separados por coma) reciben permiso.
 * No hay comodines ni credenciales de navegador: la sesión viaja en la cabecera
 * `Authorization`. Las peticiones sin `Origin` (escritorio, guiones) no cambian.
 */
const METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const HEADERS = 'Authorization, Content-Type';
const MAX_AGE_SECONDS = '600';

/** Orígenes permitidos a partir del texto de la variable (sin barra final). */
export function getAllowedOrigins(value) {
  return new Set(
    String(value ?? '')
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
}

export function cors(allowed = getAllowedOrigins(process.env.CORS_ORIGIN)) {
  return (req, res, next) => {
    const { origin } = req.headers;
    if (!origin) {
      return next();
    }

    const permitted = allowed.has(origin);
    if (permitted) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.vary('Origin');
      // El cliente web lee de aquí el nombre del archivo exportado.
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    }

    if (req.method !== 'OPTIONS') {
      return next();
    }
    if (permitted) {
      res.setHeader('Access-Control-Allow-Methods', METHODS);
      res.setHeader('Access-Control-Allow-Headers', HEADERS);
      res.setHeader('Access-Control-Max-Age', MAX_AGE_SECONDS);
    }
    return res.status(204).end();
  };
}
