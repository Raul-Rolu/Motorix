# Criterios de éxito del mini-sprint 009

Tarea T107 (FR-038). Estado al **2026-11-29**. Los criterios están en `specs/009-despliegue-cumplimiento/spec.md`; la deuda, en `deuda-tecnica.md`.

Estados: **Cumplido** · **En parte** (algo comprobado y algo no) · **Pendiente** (todavía no toca) · **No cumplido**.

> Los pagos digitales son una demostración simulada y no registran dinero real.

## Resumen

| Criterio | Estado |
|---|---|
| SC-001 Acceso de las tres cuentas en menos de 2 minutos | Pendiente (lunes 30) |
| SC-002 Migraciones en base nueva; segunda corrida 0 | Cumplido |
| SC-003 Doble carga con los mismos conteos | Cumplido |
| SC-004 Sin secretos ni datos personales reales | Cumplido, con una salvedad |
| SC-005 Escenarios locales y lectura pública sin cambios | Cumplido |
| SC-006 Límite de intentos | Cumplido en local |
| SC-007 Reportes y ticket desde el navegador | En parte (completo en local) |
| SC-008 Aviso completo y afirmaciones comprobadas | En parte |
| SC-009 Todas las pruebas pasan | En parte |
| SC-010 Costo cero | Pendiente de confirmar |
| SC-011 Otra persona reproduce el despliegue | No cumplido |
| SC-012 Aviso a un paso y texto igual a la versión 2 | Cumplido |

## Detalle

| Criterio | Evidencia | Lo comprobado | Lo que falta o limita |
|---|---|---|---|
| SC-001 | `19-lectura-final.txt` | El 2026-11-29 las tres cuentas iniciaron sesión desde la API pública en las comprobaciones de lectura, y `admin` desde el sitio | El arranque en frío cronometrado (paso 7.10) |
| SC-002 | `03-migraciones-tidb.txt`, `14-migraciones-nube.txt`, `18-carga-final.txt`, `20-migraciones-local.txt` | Nube: 23 en base nueva (tres veces) y segunda corrida con 0. Local (2026-11-29): 23 en base recién recreada y segunda corrida con 0, las 23 omitidas | — |
| SC-003 | `11-demo-doble-corrida.txt` | Dos cargas locales: 22 tablas y 191 filas iguales | La doble carga se hizo en local, no en TiDB |
| SC-004 | Apartado «Revisión de secretos» | Sin hallazgos de secretos; datos de demostración ficticios | **Salvedad**: los textos legales, cargados en la base, llevan el nombre del responsable y un correo institucional que el usuario decidió conservar; no consta que sean ficticios |
| SC-005 | `13-escenarios-locales.txt`, `17-lectura-publica.txt`, `19-lectura-final.txt` | P1 (38 verificaciones), P2 (71) y P3 (81) sin fallos; 8 de 8 comprobaciones públicas en dos ocasiones, con filas y huellas idénticas antes y después | — |
| SC-006 | `07-api-local.txt`, `06-suite-tramo2.txt`; `server/tests/contract/rate-limit.contract.test.js` | El intento 11 responde 429; detrás de un proxy de confianza otro origen puede entrar | No se probó en la dirección pública, por decisión: cada intento fallido queda en la bitácora |
| SC-007 | `10-web-local.md`, `capturas/17-reportes.png`, `capturas/18-ticket-vista-previa.png` | Local: los 5 reportes se descargan y se abren bien; el ticket llega completo a la vista de impresión del navegador. Público: exportación de un reporte y vista imprimible de un ticket, según el usuario | Público: faltan 4 reportes; no se informó del contenido del archivo exportado ni se imprimió en papel |
| SC-008 | `afirmaciones-textos.md`, `08-textos.txt` | Todos los elementos legales de la lista tienen apartado | A22 (suspensión del servicio) sin observar; A20 (tipografías de Google) observada solo en la pantalla de acceso publicada |
| SC-009 | `21-suite-final.txt`, `12-suites-finales.txt`, `09-suite-web.txt` | Servidor (2026-11-29): corrida completa con 133 de 133 suites y 1700 de 1700 pruebas, sin fallos. Cliente (2026-11-28, sin cambios de código en el cliente desde entonces): 369 pruebas | Las 5 pruebas de navegador de `client/test/web/`, nuevas de este mini-sprint, no se han ejecutado (D2). La corrida del servidor se hizo sobre una base recién recreada; D3 sigue sin corregir |
| SC-010 | `quickstart.md` | Los tres servicios se crearon en planes gratuitos | No se revisaron los paneles de facturación |
| SC-011 | — | — | Nadie más ha reproducido el despliegue |
| SC-012 | `capturas/02-acceso.png`, `capturas/03-aviso.png`, `15-api-publica.txt`; `server/tests/unit/privacy-page.test.js` | Enlace en la pantalla de acceso; la página publicada es igual a la del repositorio y la prueba exige que coincida con el texto de la versión 2 | — |

## Revisión de secretos (T106)

Fecha: 2026-11-29. Hecha por el asistente, sin leer archivos de variables de entorno.

**Búsqueda por patrón** en 667 archivos de texto versionables, las líneas añadidas en los 95 commits del historial y cuatro archivos de la rama `despliegue-web`: cadenas de conexión con contraseña, tokens JWT, llaves privadas, nombre completo del servidor o usuario de TiDB, tokens de Mercado Pago, asignaciones literales de las variables secretas, direcciones IPv4 no reservadas y correos.

| Hallazgo | Revisión |
|---|---|
| Asignaciones de `DB_PASSWORD`, `JWT_SECRET` y `MP_ACCESS_TOKEN` en `server/.env.example` | Textos de ejemplo («cambiar_en_local…») |
| Un token JWT en `server/tests/unit/audit-detail.test.js` | Valor inventado para probar que la bitácora lo omite |
| Correos `@example.com`, `@ejemplo.com`, `@motorix.local` y de otros dominios de prueba o de paquetes | Datos ficticios de pruebas y seeds, y metadatos de dependencias |
| Correo institucional del responsable | En los textos legales, su página, sus pruebas y su evidencia; decisión del usuario |
| Cadenas de conexión, llaves privadas, servidor o usuario de TiDB, direcciones IP | Ninguno |

Repetida tras agregar `20-migraciones-local.txt` y `21-suite-final.txt` (673 archivos): sin tipos de hallazgo nuevos; el correo institucional aparece además en `21-suite-final.txt`, en el nombre de una prueba de los textos legales.

**Capturas**: se revisaron a la vista las 18 de `capturas/` y las cinco `s9-*`. Muestran datos ficticios y las direcciones públicas; ninguna muestra contraseñas, tokens, nombre del servidor de la base ni direcciones IP. `s9-02` a `s9-05` son del entorno local, con datos de ejemplo.

**Límite**: la búsqueda por patrón no reconoce un secreto sin forma conocida. La comparación con los valores reales la ejecuta el usuario en su equipo; su resultado se anota debajo.

<!-- comparacion-valores -->
**Comparación con los valores reales** (2026-11-29, ejecutada por el usuario): 14 valores de motorix-nube.env, motorix-nube-test.env, .env contra 755 archivos, el historial y 43 archivos publicados. Sin coincidencias.
