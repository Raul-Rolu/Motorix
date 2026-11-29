/// Acciones de plataforma en el navegador (009-despliegue-cumplimiento, T067;
/// FR-019, FR-020, FR-029; research R-15).
///
/// Las pestañas se abren antes de cualquier espera, dentro del mismo gesto de la
/// persona usuaria, para que el navegador no las bloquee.
library;

import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'dart:typed_data';

import 'package:web/web.dart' as web;

import 'platform_exceptions.dart';

/// Tiempo que se conserva en memoria un archivo ya entregado al navegador.
const Duration _urlLifetime = Duration(minutes: 5);

/// Abre una dirección en una pestaña nueva; `null` si el navegador lo impide.
typedef OpenWindow = web.Window? Function(String url);

web.Window? _openTab(String url) => web.window.open(url, '_blank');

String _createUrl(List<int> content, String type) {
  final blob = web.Blob(
    <JSAny>[Uint8List.fromList(content).toJS].toJS,
    web.BlobPropertyBag(type: type),
  );
  final url = web.URL.createObjectURL(blob);
  Timer(_urlLifetime, () => web.URL.revokeObjectURL(url));
  return url;
}

/// Descarga los bytes tal cual (el BOM incluido) con el nombre indicado.
/// [click] permite probarlo sin descargar nada.
Future<String> saveDownload(
  String name,
  List<int> content, {
  void Function(web.HTMLAnchorElement link)? click,
}) async {
  final link = web.HTMLAnchorElement()
    ..href = _createUrl(content, 'text/csv;charset=utf-8')
    ..download = name;
  web.document.body!.appendChild(link);
  (click ?? (web.HTMLAnchorElement anchor) => anchor.click())(link);
  link.remove();
  return name;
}

/// El navegador decide dónde guarda el archivo: no se muestra una ruta.
String downloadMessage(String result) => 'Archivo descargado.';

/// Abre el documento HTML en una pestaña nueva, desde donde se imprime.
Future<void> openDocument(String name, String html, {OpenWindow open = _openTab}) async {
  final url = _createUrl(utf8.encode(html), 'text/html;charset=utf-8');
  if (open(url) == null) throw const BlockedWindowException();
}

/// Abre la página pública del aviso, publicada junto a la aplicación.
Future<void> openPrivacyNotice({OpenWindow open = _openTab}) async {
  if (open('aviso-privacidad.html') == null) throw const BlockedWindowException();
}
