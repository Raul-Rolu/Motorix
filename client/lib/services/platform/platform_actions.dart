/// Acciones que dependen de la plataforma: guardar un archivo, abrir un documento
/// para imprimirlo y abrir el aviso de privacidad (009-despliegue-cumplimiento,
/// T065; research R-15; contrato `contracts/cliente-web.md`).
///
/// La implementación se elige al compilar: `dart:io` en escritorio y
/// `package:web` en el navegador.
library;

export 'platform_actions_stub.dart'
    if (dart.library.io) 'platform_actions_io.dart'
    if (dart.library.js_interop) 'platform_actions_web.dart';
export 'platform_exceptions.dart';

/// Convierte el resultado de guardar un archivo en el mensaje que se muestra.
typedef DownloadMessage = String Function(String result);
