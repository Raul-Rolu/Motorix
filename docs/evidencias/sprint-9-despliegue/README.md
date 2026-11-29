# Evidencias del mini-sprint 009: despliegue y cumplimiento

Especificación, plan y tareas en `specs/009-despliegue-cumplimiento/`.

## Reglas

- **Nunca** se incluyen contraseñas, secretos, tokens ni cadenas de conexión, tampoco en capturas.
- No se incluyen nombres completos del servidor de la base de datos ni direcciones IP.
- No se guardan aquí respaldos de bases ni archivos de variables de entorno.
- Los archivos de texto van en UTF-8. Antes de versionarlos se revisan.
- Lo que no se pudo comprobar se declara como no comprobado.

Para guardar una salida desde PowerShell:

```powershell
<comando> | Out-File -Encoding utf8 docs\evidencias\sprint-9-despliegue\<archivo>.txt
```

## Índice

Estado: **Pendiente** hasta que el archivo exista y su verificación haya pasado.

| Archivo | Contenido | Tarea | Estado |
|---|---|---|---|
| `00-linea-base.txt` | Pruebas del servidor y del cliente antes de cambiar código | T005 | Verificado: 109 suites y 1329 pruebas; cliente 351 |
| `01-enmienda.md` | Aprobación de la enmienda de la constitución | T010 | Registrada: filas 1 a 12, 2026-11-28 |
| `02-suite-tramo1.txt` | Suite del servidor tras el tramo 1 | T027, T032 a T035 | Verificado: 118 suites y 1422 pruebas (con zona horaria y pool) |
| `esquema-local.json` | Firma del esquema en MySQL local | T028 | Verificado: 23 migraciones, 22 tablas, 35 llaves foráneas, 12 `CHECK` |
| `03-migraciones-tidb.txt`, `esquema-tidb.json` | Migraciones y firma del esquema en TiDB | T029 | Verificado el 2026-11-28 en TiDB 8.5.3: 23 migraciones (016, 017 y 020 con variante), segunda corrida con 0, 47 de 47 restricciones se cumplen |
| `04-pruebas-tidb.txt` | Comparación de esquemas y suites en TiDB | T030 | Verificado el 2026-11-28: esquemas equivalentes; 12 suites y 246 pruebas |
| `05-restricciones-tidb.md` | Llaves foráneas y `CHECK` que se cumplen | T031 | Verificado: 35 llaves foráneas y 12 `CHECK` |
| `06-suite-tramo2.txt` | Suite del servidor tras el tramo 2 y corrección de dependencias | T049 | Verificado: 123 suites y 1465 pruebas; `npm audit` sin vulnerabilidades |
| `07-api-local.txt` | Arranque, CORS, límite de intentos y salud, en local | T050 | Verificado el 2026-11-28: pasos 2.2 a 2.6 |
| `afirmaciones-textos.md` | Cada afirmación de los textos legales con su comprobación | T056 | Aprobado por el usuario el 2026-11-28; pendientes aceptados: A4, A6, A15 y A17 a A22 (tramos 4 y 6) |
| `08-textos.txt` | Pruebas de los textos y de la página del aviso | T059 | Verificado: 4 suites y 87 pruebas; suite completa 126 suites y 1538 pruebas. Textos aprobados y pasos 3.1 a 3.7 confirmados por el usuario el 2026-11-28, con publicación solo en motorix_test (T060) |
| `09-suite-web.txt` | Análisis y pruebas del cliente, incluidas las de navegador | T072 | 2026-11-28: 362 pruebas y guion de compilación correctos. Las pruebas de navegador **no se ejecutaron** (se quedan cargando, también en el equipo del usuario); aceptada la verificación sustituta en Chrome, 9 de 9 (deuda D2) |
| `10-web-local.md` | Reportes, ticket, terceros y escritorio, probados a mano | T073 | Verificado el 2026-11-28: pasos 4.5 a 4.10 correctos; corte no aplicado. Capturas `s9-02` a `s9-05` |
| `11-demo-doble-corrida.txt` | Doble carga de demostración, local y en TiDB | T084, T085 | Verificado el 2026-11-28: segunda carga sin diferencias (22 tablas, 191 filas), rechazo sin escritura y carga completa en TiDB `motorix_test` |
| `12-suites-finales.txt` | Suites completas finales | T086 | 2026-11-28: 130 de 131 suites en la corrida completa (1678 de 1679); la que falló pasa sola (46 de 46), deuda D3. Flutter 369 |
| `13-escenarios-locales.txt` | Guiones de escenarios contra `motorix_test` local | T091 | Verificado el 2026-11-28: P1, P2 y P3 (81/81) sin verificaciones fallidas; guion de lectura contra la API local, 3 de 3 (T088) |
| `14-migraciones-nube.txt` | Migraciones sobre `motorix` en la nube | T093 | Verificado el 2026-11-28: base vacía antes; 23 migraciones; 22 tablas, 35 llaves foráneas y 12 `CHECK`; esquema equivalente al local |
| `15-api-publica.txt` | Salud pública, ajuste del proxy, sitio web y permiso de origen | T094 a T097 | Verificado el 2026-11-29: salud 200, `TRUST_PROXY=3`, cabecera falsa sin efecto y registro de IP retirado; sitio publicado y origen autorizado |
| `s9-06-sitio-sin-dominios-externos.png` | Pantalla de acceso publicada, filtrada por dominios ajenos | T097 | Capturada por el usuario el 2026-11-29: 0 de 12 peticiones |
| `16-carga-ensayo.txt` | Carga de ensayo | T098 | Verificado el 2026-11-29: carga completa en `motorix` de la nube, términos versión 2 sin aceptaciones |
| `17-lectura-publica.txt` | Comprobaciones de solo lectura, con filas y huellas | T099 | Verificado el 2026-11-29: 8 de 8; filas y huellas de las 22 tablas idénticas antes y después; sin correcciones (T100) |
| `capturas/` | Capturas del sistema publicado | T102, T105 | 18 capturas revisadas el 2026-11-29: términos pendientes y acceso (01 a 03), secciones de `admin` (04 a 17) y vista imprimible de un ticket (18) |
| `18-carga-final.txt` | Respaldo comprobado y carga final, sin datos | T103 | Verificado el 2026-11-29: respaldo de 168 filas comprobado, 23 migraciones y carga final completa |
| `19-lectura-final.txt` | Comprobaciones de lectura tras la carga final | T104 | Verificado el 2026-11-29: 8 de 8; filas y huellas idénticas antes y después |
| `20-migraciones-local.txt` | Migraciones en base local nueva y segunda corrida | SC-002 | Verificado el 2026-11-29: 23 aplicadas y después 0 |
| `21-suite-final.txt` | Suite completa del servidor al cierre | SC-009 | Verificado el 2026-11-29: 133 de 133 suites y 1700 de 1700 pruebas |
| `22-lectura-publica-2026-11-29.txt` | Comprobaciones de lectura repetidas antes de la revisión | T109, SC-001 | Verificado el 2026-11-29: 8 de 8, código 0, con `admin` con los términos aceptados |
| `deuda-tecnica.md` | Deuda con su riesgo; pagos digitales simulados | T101 | Redactado el 2026-11-29: deuda con su riesgo, defectos vistos y lo no comprobado; pagos simulados declarados |
| `criterios-exito.md` | SC-001 a SC-012 con su evidencia y estado real | T107 | Estado al 2026-11-29: 8 cumplidos (dos con salvedad y otro solo en local), 3 en parte y 1 no cumplido; incluye la revisión de secretos (T106) |

## Compuertas

| Compuerta | Estado |
|---|---|
| Tramo 1: las 23 migraciones pasan en TiDB | **Superada el 2026-11-28**: TiDB 8.5.3, 47 de 47 restricciones y 12 suites (246 pruebas) |

## Direcciones públicas

| Parte | Dirección |
|---|---|
| API | <https://motorix-v1ah.onrender.com/api> (publicada y comprobada el 2026-11-29) |
| Cliente web | <https://motorix-web-1dgc.onrender.com> (publicado y comprobado el 2026-11-29) |

## Avance de la preparación

| Paso | Estado |
|---|---|
| 0.1 Rama `009-despliegue-cumplimiento` | Verificado el 2026-11-27 |
| 0.2 Instancia TiDB Cloud Starter | Confirmado por el usuario el 2026-11-27 |
| 0.3 Bases y usuario dedicado | Confirmado por el usuario el 2026-11-28: bases `motorix` y `motorix_test`, y usuario `motorix_app` (con prefijo) con permisos solo sobre ellas. Falta comprobar la conexión |
| 0.4 Archivo de variables fuera del repositorio | Confirmado por el usuario el 2026-11-28: creado fuera del repositorio con 11 variables |
| 0.5 Terminal sin variables que sustituyan al archivo | Confirmado por el usuario el 2026-11-28 |
| Conexión del usuario dedicado (verificación de 0.3) | Correcta según el usuario, 2026-11-28: comprobación de solo lectura con `RESULTADO: correcto` (TLS, `motorix_app`, no `root`, permisos solo sobre las dos bases) |
| 0.6 Cuenta de Render conectada al repositorio | Confirmado por el usuario el 2026-11-28 |
| 0.7 Longitud del `JWT_SECRET` local | Confirmado por el usuario el 2026-11-28: mide 96 (mínimo 32) |
| 0.8 y 0.9 Línea base de pruebas | Verificado el 2026-11-28 (`00-linea-base.txt`) |
