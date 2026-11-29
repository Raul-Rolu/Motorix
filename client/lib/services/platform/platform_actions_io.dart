/// Acciones de plataforma en escritorio, con el comportamiento que ya tenían
/// (008, T140 y Sprint 4, research D5), solo con `dart:io`
/// (009-despliegue-cumplimiento, T066).
library;

import 'dart:io';

/// Carpeta Descargas del usuario (o la carpeta temporal si no existe).
Directory _downloadsFolder() {
  final home = Platform.isWindows ? Platform.environment['USERPROFILE'] : Platform.environment['HOME'];
  if (home != null) {
    final downloads = Directory('$home${Platform.pathSeparator}Downloads');
    if (downloads.existsSync()) return downloads;
  }
  return Directory.systemTemp;
}

/// Guarda los bytes tal cual (el BOM incluido) en Descargas sin pisar un archivo
/// existente: si ya hay uno con ese nombre agrega ` (1)`, ` (2)`… Devuelve la ruta.
/// [folder] permite probarlo sin escribir en la carpeta real.
Future<String> saveDownload(String name, List<int> content, {Directory? folder}) async {
  final target = folder ?? _downloadsFolder();
  final base = name.toLowerCase().endsWith('.csv') ? name.substring(0, name.length - 4) : name;
  var file = File('${target.path}${Platform.pathSeparator}$base.csv');
  var number = 1;
  while (await file.exists()) {
    file = File('${target.path}${Platform.pathSeparator}$base ($number).csv');
    number += 1;
  }
  await file.writeAsBytes(content, flush: true);
  return file.path;
}

String downloadMessage(String result) => 'Archivo guardado en $result.';

/// Escribe el documento en un archivo temporal y lo abre con el programa
/// predeterminado del sistema; desde ahí se usa el diálogo de impresión nativo.
Future<void> openDocument(String name, String html) async {
  final file = File('${Directory.systemTemp.path}${Platform.pathSeparator}$name');
  await file.writeAsString(html, flush: true);

  if (Platform.isWindows) {
    await Process.run('cmd', ['/c', 'start', '', file.path]);
  } else if (Platform.isMacOS) {
    await Process.run('open', [file.path]);
  } else {
    await Process.run('xdg-open', [file.path]);
  }
}

/// El enlace al aviso solo se muestra en la versión web.
Future<void> openPrivacyNotice() =>
    throw UnsupportedError('El aviso de privacidad se consulta desde la versión web.');
