# Deuda técnica del mini-sprint 009

Tarea T101 (FR-039, FR-040). Fecha: 2026-11-29. Nada de esta lista está corregido, salvo las partes que indica la sección 5.

> **Los pagos digitales son una demostración simulada.** No se conecta ningún proveedor de pago y **no registran dinero real**. Los importes de «Mercado Pago» que muestran los reportes del sistema publicado son datos ficticios.

## 1. Fuera de alcance (decidido en la especificación)

| ID | Deuda | Riesgo | Base de lo afirmado |
|---|---|---|---|
| F1 | Sin cabeceras de seguridad adicionales (Helmet) | La API anuncia `x-powered-by: Express` y no envía `Strict-Transport-Security` ni `X-Content-Type-Options`. El sitio web recibe esas dos de Render, pero no `Content-Security-Policy` ni protección contra marcos | Cabeceras públicas consultadas el 2026-11-29; `server/package.json` no incluye Helmet |
| F2 | Dos pagos simultáneos pueden exceder el saldo | `registrar` lee lo cobrado y después inserta, sin transacción ni bloqueo: dos solicitudes a la vez podrían cobrar de más | Lectura de `server/services/payment-service.js`; no reproducido |
| F3 | No hay pantalla para cambiar la contraseña | Quien sospeche que su contraseña se conoce no puede cambiarla desde la aplicación; la administración solo puede desactivar la cuenta. Las de demostración se cambian repitiendo la carga | `client/lib/screens/`; términos versión 2, apartado 3 |
| F4 | Textos de plantilla en `index.html` y `manifest.json` | El nombre «motorix_client», la descripción «A new Flutter project.» y el color de plantilla aparecen al instalar o compartir el sitio y antes de que la aplicación ponga su título | `client/web/index.html`, `client/web/manifest.json` |
| F5 | Cobro digital solo simulado; el modo de pruebas del proveedor no se corrige ni se usa | En modo simulado, «verificar» confirma cualquier cobro pendiente sin que haya dinero. En modo `sandbox`, se guarda el identificador de la preferencia pero la verificación busca por referencia externa, así que no se espera que confirme | Lectura de `server/services/payment-gateway.js`; el modo `sandbox` no se ha probado contra el proveedor |
| F6 | La sesión se pierde al recargar y las rutas de la aplicación no comprueban la sesión | Recargar obliga a entrar de nuevo. Una sección puede intentarse abrir por su dirección sin sesión; los datos siguen protegidos porque la API exige sesión (401) | `client/lib/main.dart`; recarga observada (`10-web-local.md`); 401 público (`15-api-publica.txt`). La apertura por dirección no se probó en el navegador |
| F7 | Los contadores de intentos fallidos viven en memoria | Se pierden al reiniciar o suspenderse el servicio gratuito, y el límite vuelve a empezar | `server/middlewares/rate-limit.js`; research |
| F8 | La página pública del aviso se actualiza a mano | Si se publica una versión 3 desde el sistema, la página seguirá mostrando la 2 hasta regenerarla y republicar el cliente. **No publicar versiones durante la revisión** | `quickstart.md`, «Advertencias de operación» |
| F9 | Los guiones de escenarios no se ejecutan contra la dirección pública | En la nube las comprobaciones automáticas son de solo lectura. Se verificó un flujo de escritura, la aceptación de los términos como `admin`; los demás no se han verificado allí de punta a punta | FR-037; `capturas/16-terminos.png`, `22-lectura-publica-2026-11-29.txt` |
| F10 | `docs/design-system.md` no coincide con la aplicación (D1) | El documento define otra paleta, tipografía y tamaños que `client/lib/config/theme.dart`; la aplicación y la página del aviso se desvían del Principio VIII | Decisión del usuario del 2026-11-27: la página del aviso usa los valores reales |

**Funciones desactivadas por falta de tiempo (T075): ninguna.** Los reportes y el ticket funcionaron en la web.

## 2. Deuda de pruebas

| ID | Deuda | Riesgo | Estado |
|---|---|---|---|
| D2 | `flutter test --platform chrome` se queda cargando; las 5 pruebas de `client/test/web/` no se han ejecutado. Causa no determinada | Un cambio en las acciones de navegador podría romperse sin que una prueba automática lo detecte | Verificación sustituta en Chrome, 9 de 9, aceptada por el usuario (`09-suite-web.txt`) |
| D3 | Casi todas las suites de integración vacían `motorix_test` solo después de probar | Con datos previos, la primera suite puede fallar: ocurrió una vez (130 de 131; sola, 46 de 46) | Recrear la base antes de una corrida completa (`12-suites-finales.txt`); así hecha, el 2026-11-29 pasó completa (`21-suite-final.txt`) |

## 3. Defectos vistos en las capturas del sistema publicado

Ya existían antes de este mini-sprint. No afectan a los datos.

| ID | Defecto | Efecto | Captura |
|---|---|---|---|
| O2 | Un mantenimiento **completado** muestra «Faltan -19 día(s)» | Texto contradictorio en la lista (`client/lib/screens/maintenances_screen.dart`) | `capturas/08-mantenimientos.png` |
| O3 | En Configuración, el texto de ayuda de un campo queda encimado con la etiqueta del siguiente | Cuesta leer los límites permitidos | `capturas/13-configuracion.png` |
| O4 | La bitácora muestra los roles en inglés («Rol: MECHANIC») | Texto para el usuario que no está en español (`server/utils/audit-detail.js`) | `capturas/15-bitacora.png` |
| O5 | En el ticket, «Próximo servicio» muestra la fecha como `2027-04-04` y «Fecha» como `dd/mm/aaaa hh:mm` | Formatos distintos en el mismo documento | `capturas/18-ticket-vista-previa.png` |

(O1, la fecha ilegible del ticket, sí se corrigió: `10-web-local.md`.)

## 4. Sin comprobar o pendiente

| Asunto | Detalle |
|---|---|
| Clon limpio | Nadie ha aplicado las migraciones desde un clon recién descargado (análisis, M4) |
| Reproducción por otra persona | Ninguna persona del equipo ha repetido el despliegue siguiendo la guía (SC-011, M8) |
| Exportar e imprimir en la nube | Se exportó un reporte de los 5 y se abrió la vista imprimible de un ticket, sin imprimir en papel (M7) |
| Origen falsificado con proxy | La prueba automática usa `TRUST_PROXY=0`; con proxy se comprobó a mano en Render (M6, `15-api-publica.txt`) |
| Restauración en TiDB | El respaldo se hizo y se comprobó sobre TiDB; la restauración solo está probada en MySQL local |
| Plan gratuito | El servicio puede suspenderse sin uso y no garantiza conservar la información. Una base caída o sin cuota deja la salud en 503 y el proveedor deja de enviar tráfico |
| Revisión legal | Los textos son un ejercicio académico sin revisión de un profesional |

## 5. Errores registrados en Jira

Anteriores a este mini-sprint (proyecto MXP). Revisados el 2026-11-29 leyendo el código, sin reproducirlos en la aplicación. En Jira siguen en «Por hacer», dentro de la épica «Deuda técnica conocida» (MXP-35). Las rutas parten de `client/lib/`, salvo las que empiezan con `server/`.

| ID | Error | ¿Corregido? | Base de lo afirmado |
|---|---|---|---|
| MXP-28 | No se pueden agregar servicios ni mano de obra a una orden desde la aplicación | **En parte**: se agregan servicios, pero no mano de obra. El botón tampoco distingue el rol ni se oculta en las órdenes en estado Recibido | `screens/order_detail_screen.dart` envía siempre `SERVICE`; `widgets/add_service_dialog.dart` |
| MXP-29 | La pantalla de cobro no se recarga sola tras un cambio de saldo | No. Solo «Generar cobro nuevo», tras un cobro desfasado, consulta el saldo actual para el importe | `screens/payment_form_screen.dart` muestra el saldo recibido al abrirse |
| MXP-31 | Recepción ve los botones de alta y edición de refacciones, aunque la API responde 403 | No | `screens/parts_screen.dart` no comprueba el rol; `server/routes/part-routes.js` exige administración |
| MXP-32 | Fechas en formato `aaaa-mm-dd` en pantalla | No, salvo la «Fecha» del ticket. Incluye O5 | `screens/appointments_screen.dart`, `screens/maintenances_screen.dart`, `screens/vehicle_history_screen.dart`; `capturas/18-ticket-vista-previa.png` |
| MXP-33 | El estado del pago aparece en inglés («COMPLETED») | No en la pantalla del ticket. La versión impresa no incluye ese estado | `screens/ticket_screen.dart` |
| MXP-34 | La etiqueta de stock no se refresca | **En parte**: el listado de inventario se actualiza; la ficha de la refacción y el selector de la orden pueden mostrar el valor anterior | `screens/part_form_screen.dart`, `screens/order_detail_screen.dart` |
