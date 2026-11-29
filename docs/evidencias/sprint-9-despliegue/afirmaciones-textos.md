# Afirmaciones de los textos legales (versión 2)

Mini-sprint 009, T056 (FR-023 a FR-028, SC-008). Textos revisados: `database/legal/terminos-v2.txt` y `database/legal/aviso-privacidad-v2.txt`. Fecha de esta revisión: 2026-11-28.

**Fuente legal**: Ley Federal de Protección de Datos Personales en Posesión de los Particulares, DOF 20-03-2025, última reforma DOF 14-11-2025, <https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf>. **Consultada el 2026-11-27**.

Estado: **Comprobada** (con prueba o código en este repositorio) · **Pendiente** (depende del despliegue; se confirma en el tramo indicado) · **Procedimiento** (lo hace el taller a mano; no es una función del sistema).

Aprobada por el usuario el 2026-11-28 (paso 3.2), aceptando los pendientes A4, A6, A15 y A17 a A22.

## 1. Afirmaciones sobre el sistema

| # | Afirmación | Comprobación | Estado |
|---|---|---|---|
| A1 | Contraseña de al menos 8 caracteres con mayúscula, minúscula y número | `server/validators/validation-helpers.js` (`cumplePoliticaContrasena`); `server/tests/integration/password-policy.test.js` | Comprobada |
| A2 | La contraseña se guarda como hash, nunca en texto legible | bcrypt en `server/services/user-service.js` y `auth-service.js`; `password-policy.test.js` | Comprobada |
| A3 | La administración crea las cuentas; la aplicación no tiene pantalla para cambiar la contraseña; la administración puede desactivar la cuenta | `server/routes/user-routes.js` (solo `ADMIN`; `PATCH /:id/status`); la edición de cuentas no cambia la contraseña (`client/lib/screens/user_form_screen.dart`); no hay pantalla de cambio en `client/lib/screens/` | Comprobada |
| A4 | Tras 10 intentos fallidos en 15 minutos desde un mismo origen se rechazan accesos y cambios de contraseña | `server/middlewares/rate-limit.js`; `server/tests/contract/rate-limit.contract.test.js` | Comprobada en local; en Render la IP de origen se resuelve bien con `TRUST_PROXY=3` (`15-api-publica.txt`) |
| A5 | Cierre de sesión por inactividad: 30 minutos por omisión, ajustable de 5 a 120 | `server/utils/settings-defaults.js`; `client/lib/providers/session_provider.dart`; `client/test/session_inactivity_test.dart`; `server/tests/integration/session-renewal.test.js` | Comprobada |
| A6 | La versión web no guarda la sesión en el navegador; recargar la cierra | No hay almacenamiento en `client/lib` ni en `client/pubspec.yaml`; observado en el paso 4.9 (`10-web-local.md`) | Comprobada (2026-11-28) |
| A7 | Cada rol ve solo sus funciones; el personal mecánico consulta sus órdenes asignadas y el historial de vehículos | `server/routes/client-routes.js`, `vehicle-routes.js`; `server/services/order-service.js`; pruebas `*-roles.test.js` y `vehicle-history.contract.test.js` | Comprobada |
| A8 | La bitácora registra accesos fallidos (con el identificador escrito, nunca la contraseña), cambios de cuentas, configuración, precios y publicación de términos | `server/utils/audit-detail.js`; `server/tests/unit/audit-detail.test.js`; `server/tests/integration/audit-log.test.js` | Comprobada |
| A9 | La bitácora no se depura; no hay borrado automático de datos | No existe `DELETE FROM audit_log` ni tarea programada de borrado; los únicos `DELETE` son partidas de una orden (`server/models/order.js`) | Comprobada |
| A10 | No hay función para borrar clientes, vehículos ni cuentas; clientes y cuentas pueden quedar inactivos; la rectificación la hace personal autorizado | `server/routes/client-routes.js`, `vehicle-routes.js`, `user-routes.js` (sin `DELETE`; con `PUT` y `PATCH /:id/status`) | Comprobada |
| A11 | Se guarda la fecha en que cada cuenta acepta los términos; con una versión nueva se debe aceptar; rechazar cierra la sesión | `server/tests/integration/terms.test.js` y `publish-terms.test.js`; `client/lib/screens/terms_acceptance_screen.dart`; `client/test/terms_acceptance_test.dart` | Comprobada |
| A12 | Datos tratados (clientes, vehículos, citas, órdenes, pagos, tickets, avisos, personal) | Migraciones en `database/migrations/` (`clients`, `vehicles`, `appointments`, `service_orders`, `payments`, `tickets`, `client_notices`, `users`) | Comprobada |
| A13 | No se solicitan ni guardan datos de tarjeta ni bancarios | `database/migrations/014_create_payments.sql` (solo método, importe, estado y referencia) | Comprobada |
| A14 | No se solicitan datos personales sensibles | Ningún formulario ni columna los pide. Las notas son texto libre: el aviso pide no anotarlos | Comprobada, con ese límite |
| A15 | Los pagos digitales son simulados y no se envían datos a proveedores de pago | `server/services/payment-gateway.js` (simulado salvo `MP_MODE=sandbox`); configuración de la nube `MP_MODE=simulated` sin `MP_ACCESS_TOKEN` (`contracts/configuracion.md`) | Comprobada en código; variables de Render configuradas por el usuario (2026-11-28) |
| A16 | Motorix no envía mensajes por sí mismo; el personal anota los avisos que da | No hay clientes de correo ni mensajería en `server/`; tabla `client_notices` y `client-notices.test.js` | Comprobada |
| A17 | La dirección IP se usa en memoria para limitar intentos y no se guarda en la base; puede anotarse temporalmente en el registro | `server/middlewares/rate-limit.js`; ninguna columna la guarda; `LOG_CLIENT_IP` en `server/app.js` | Comprobada; `LOG_CLIENT_IP` eliminada en Render (2026-11-29) |
| A18 | HTTPS entre navegador y servidor; conexión cifrada con la base | `server/config/db-options.js` y `server/tests/unit/db-options.test.js` (TLS con `DB_SSL=true`, probado contra TiDB en `04-pruebas-tidb.txt`) | Base: comprobada. API pública: HTTPS y redirección desde HTTP comprobadas (2026-11-29). Sitio web: HTTPS y redirección desde HTTP comprobadas (2026-11-29) |
| A19 | Datos alojados fuera de México: TiDB Cloud (AWS `us-west-2`, Estados Unidos) y Render | `03-migraciones-tidb.txt`; `quickstart.md`, paso 0.2 | TiDB: comprobada. Render: región Oregon (Estados Unidos) según el panel, observada por el usuario (2026-11-29) |
| A20 | La versión web puede solicitar tipografías a Google | Paso 4.9 con `flutter run`: motor gráfico y tipografías desde Google. Compilación para publicar, pantalla de acceso: todo desde el propio sitio; conserva la descarga de tipografías de respaldo (`10-web-local.md`) | Frase decidida por el usuario (2026-11-28). Sitio publicado, pantalla de acceso: sin peticiones a otros dominios (`s9-06`, 2026-11-29); las pantallas internas publicadas no se observaron |
| A21 | Enlace «Aviso de privacidad» en la pantalla de acceso y página en `aviso-privacidad.html` | Página: `server/tests/unit/privacy-page.test.js`. Enlace: `client/lib/screens/login_screen.dart` y `client/test/login_privacy_link_test.dart` | Comprobada en pruebas (2026-11-28) y en el sitio publicado: enlace visible y aviso «Versión 2» (2026-11-29) |
| A22 | La instalación puede suspenderse sin uso (alrededor de un minuto en volver) y no garantiza conservar la información | Condiciones del plan gratuito (research) | Suspensión por inactividad: observada el 2026-11-29 (la API despertó en 21.4 s tras más de 2 horas sin uso, medido por el usuario). Que el plan gratuito no garantiza conservar la información: no comprobable |
| A23 | El responsable puede hacer respaldos, guardados fuera del código | `database/scripts/backup-data.mjs` | Comprobada la herramienta; guardarlos fuera es procedimiento |
| A24 | Consentimiento para recordatorios, limitación del uso, solicitudes ARCO, revocación, aviso de vulneraciones | El sistema no los registra ni automatiza: el aviso los describe como trámite del taller | Procedimiento |

## 2. Elementos legales del aviso

| Elemento | Artículo | Apartado del aviso |
|---|---|---|
| Identidad y domicilio | 15, fracción I | 1 y aviso simplificado |
| Datos tratados, señalando los sensibles | 15, fracción II | 2 y aviso simplificado |
| Finalidades, distinguiendo las que requieren consentimiento | 15, fracción III; 7 y 9, fracción IV | 3 y aviso simplificado |
| Opciones para limitar el uso o la divulgación | 15, fracción IV | 4 y aviso simplificado |
| Medios y procedimiento ARCO | 15, fracción V | 5 |
| Comunicación de cambios | 15, fracción VI | 10 |
| Aviso simplificado con fracciones I a IV y sitio del integral | 16, fracción II | Aviso simplificado |
| Consentimiento tácito y su revocación | 7 | 3 y 6 |
| Vulneraciones de seguridad | 19 | 8 |
| Cancelación, bloqueo y excepciones | 24 y 25 | 5 |
| Requisitos de la solicitud (nombre y medio de notificación; identidad o representación; descripción de los datos salvo en acceso; derecho que se ejerce; elementos para localizarlos) | 28 | 5 |
| Persona designada para el trámite | 29 | 5 |
| Datos adicionales de la rectificación | 30 | 5 |
| Cumplimiento del acceso | 32 | 5 |
| Causas de negativa | 33 | 5 |
| Gratuidad y únicos costos (reproducción, copias o envío) | 34 | 5 |
| Transferencias | 35 y 36 | 7 |
| Autoridad: Secretaría Anticorrupción y Buen Gobierno | 2 | 11 |

## 3. Plazos

| Plazo | Artículo | Fuente | Consulta |
|---|---|---|---|
| Responder la solicitud: 20 días hábiles | 31 (días hábiles: artículo 2) | LFPDPPP, Cámara de Diputados | 2026-11-27 |
| Hacer efectiva: 15 días hábiles siguientes a la respuesta | 31 | LFPDPPP | 2026-11-27 |
| Ampliación: una sola vez, por un periodo igual | 31 | LFPDPPP | 2026-11-27 |
| Acudir a la Secretaría: 15 días hábiles siguientes a la respuesta; sin respuesta, a partir de que venza el plazo | 40 | LFPDPPP | 2026-11-27 |
| Solicitud repetida en menos de 12 meses: costo no mayor a tres veces la UMA | 34 | LFPDPPP | 2026-11-27 |

El texto de los artículos citados se volvió a cotejar con la copia descargada el 2026-11-27.

## 4. Datos del responsable

Indicados por el usuario el 2026-11-28 y usados en ambos textos: Raul Francisco; Calle Tulum, Col. Centro, Huauchinango, Puebla (sin número ni código postal); teléfono 0000962416; correo d2339@huauchinango.tecnm.mx (el usuario confirmó el 2026-11-28 que se mantiene). Los textos empiezan con la nota «Documento de ejemplo con datos ficticios, elaborado con fines académicos.».

## 5. Límites conocidos

- El domicilio no tiene número ni código postal, por indicación del usuario.
- La página declara `noindex` y `robots.txt` no bloquea el recorrido, para que los buscadores puedan leer la etiqueta (decisión del usuario del 2026-11-28). `noindex` es una petición a los buscadores: no impide abrir la página a quien tenga la dirección.
- Es un ejercicio académico; no ha tenido revisión legal.
