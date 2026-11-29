/// Respaldo para plataformas sin `dart:io` ni navegador
/// (009-despliegue-cumplimiento, T065).
library;

const String _unsupported = 'Esta acción no está disponible en esta plataforma.';

Future<String> saveDownload(String name, List<int> content) => throw UnsupportedError(_unsupported);

String downloadMessage(String result) => throw UnsupportedError(_unsupported);

Future<void> openDocument(String name, String html) => throw UnsupportedError(_unsupported);

Future<void> openPrivacyNotice() => throw UnsupportedError(_unsupported);
