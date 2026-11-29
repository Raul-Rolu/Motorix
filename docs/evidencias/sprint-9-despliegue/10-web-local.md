# Cliente web probado a mano en local (T073)

Mini-sprint 009, tramo 4. Fecha: 2026-11-28. API local contra `motorix_test`; aplicación web con `flutter run -d chrome --web-port 5000`.

Los resultados son los que reporta el usuario; se indica cuando además se comprobaron de otra forma.

| Paso | Comprobación | Resultado |
|---|---|---|
| 4.5 | Base `motorix_test` recreada, migrada y con datos de ejemplo; API arrancada; salud en 200 | Confirmado por el usuario |
| 4.6 | Pantalla de acceso de la versión web; acceso como administrador; aceptación de los términos versión 2 | Confirmado por el usuario; captura `s9-02-terminos-version2.png`. Consulta de solo lectura en `motorix_test`: versiones 1 (de ejemplo) y 2, con una aceptación de la versión 2 y ninguna de la 1 |
| 4.7 | Exportar los 5 reportes | **Correcto** según el usuario: los 5 muestran «Archivo descargado.» y se abren bien en Excel; captura `s9-03-exportar-csv-web.png` (pestaña Ingresos) |
| 4.8 | Imprimir un ticket | **Correcto** según el usuario: se abre en una pestaña nueva con folio, cliente, partidas, totales y acentos correctos, y la vista de impresión lo muestra completo; captura `s9-04-ticket-web.png`. Observación O1 |
| 4.9 | Dominios de terceros y recarga | Según el usuario: la recarga cerró la sesión; con `-domain:localhost` hay 4 peticiones, todas a Google: `www.gstatic.com` (`canvaskit.js` y `canvaskit.wasm`) y `fonts.gstatic.com` (dos tipografías); captura `s9-05-dominios-web.png`. Ver «Recursos de terceros» |
| 4.10 | Escritorio sin cambios | **Correcto** según el usuario (2026-11-28): CSV con «Archivo guardado en…», ticket TCK-2026-0001 con fecha `05/10/2026 12:10` y pantalla de acceso sin el enlace del aviso |

## Observaciones

| ID | Observación | Detalle | Decisión |
|---|---|---|---|
| O1 | La fila «Fecha» del ticket muestra `2026-10-05T18:10:00.000Z` | El cliente escribe tal cual la fecha que envía la API, en tiempo universal: ni legible ni en hora local. Afecta a la vista del ticket, al documento imprimible y a «Copiar ticket» (`client/lib/screens/ticket_screen.dart` y `client/lib/services/ticket_print.dart`), en escritorio y en web. Ya ocurría antes de este mini-sprint | **Corregir ahora** (usuario, 2026-11-28), con excepción a FR-022 para que cambie también en escritorio. Ver «Corrección de O1» |

## Corrección de O1 (T110, 2026-11-28)

- **Excepción a FR-022**, aprobada por el usuario: el formato de la fecha del ticket cambia también en escritorio.
- **Antes**: `2026-10-05T18:10:00.000Z` (captura `s9-04-ticket-web.png`). **Ahora**: `dd/mm/aaaa hh:mm` en la hora local del equipo; ese ejemplo, en la hora del centro de México, es `05/10/2026 12:10`.
- Lugares: vista del ticket, documento imprimible y «Copiar ticket». La API, la base de datos y la fecha de «Próximo servicio» no cambian.
- Prueba: `client/test/ticket_date_test.dart`, 7 casos. Primero falló porque la función no existía.
- `flutter test`: +369: All tests passed! (362 anteriores y 7 nuevas).
- `flutter analyze`: los mismos 5 avisos `info` de antes, en archivos no modificados.
- Comprobación a mano en web (paso 4.8): **correcta** según el usuario (2026-11-28); la fecha de TCK-2026-0001 aparece como `05/10/2026 12:10` en la aplicación y en el documento imprimible.
- Comprobación en escritorio (paso 4.10): **correcta** según el usuario (2026-11-28).

## Recursos de terceros: desarrollo y compilación para publicar

El paso 4.9 se hizo con `flutter run`, que carga el motor gráfico y las tipografías desde Google. La compilación para publicar usa `--no-web-resources-cdn` (`client/tool/build_web.ps1`).

Comprobación del 2026-11-28: se sirvió `client/build/web` en este equipo y se abrió en Chrome sin ventana, sin caché, durante 30 segundos, anotando cada petición. La compilación es la de la prueba del guion (dirección de ejemplo, anterior a la corrección de la fecha, que no cambia los recursos).

| Pantalla de acceso | Resultado |
|---|---|
| Motor gráfico (`canvaskit.js`, `canvaskit.wasm`) | Servido por el propio sitio |
| Tipografías (Roboto de respaldo e iconos) | Servidas por el propio sitio |
| Peticiones a otros dominios | Ninguna |

Límites: solo se observó la pantalla de acceso. El programa compilado conserva la dirección `fonts.gstatic.com` para descargar tipografías de respaldo si aparece un carácter que las incluidas no cubren. Las pantallas internas se vuelven a observar en el sitio publicado (tramo 6).

**Aviso de privacidad** (apartado 7): el usuario pidió primero «tipografías y componentes gráficos» y, al ver que la compilación para publicar sirve el motor gráfico desde el propio sitio, decidió el 2026-11-28 dejar «tipografías». El texto queda como se aprobó en el tramo 3.

## Incidencia: `motorix_test` vaciada durante las pruebas a mano

Entre los pasos 4.9 y 4.10 el asistente ejecutó `publish-terms.test.js` y `seed-terms.test.js`, que borran todas las filas de `motorix_test`, sin avisar al usuario, que la estaba usando. El primer intento de 4.10 falló con «Credenciales inválidas.»; una consulta de solo lectura mostró 0 cuentas. El usuario recreó la base (23 migraciones, 12 seeds y términos versión 2) y repitió el paso. No afectó a `motorix` local ni a la nube.

**Regla desde ahora**: no se ejecutan pruebas de integración contra `motorix_test` sin avisar antes al usuario.

## Corte del domingo 12:00 (T075)

**No aplica**: los reportes (4.7) y el ticket (4.8) funcionaron en la web, así que no se desactivó ninguna función (2026-11-28).
