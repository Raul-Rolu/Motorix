// 009-despliegue-cumplimiento, T063 (US3; FR-019, FR-020): las acciones de la
// versión web en un navegador real. La descarga usa el nombre saneado y conserva
// los bytes con BOM; el ticket se abre con el mismo HTML; una ventana bloqueada
// produce el aviso. No abre ventanas ni descarga archivos: el clic y la apertura
// se interceptan.
//
// Ejecutar con: flutter test --platform chrome test/web
@TestOn('browser')
library;

import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter_test/flutter_test.dart';
import 'package:motorix_client/services/csv_export.dart';
import 'package:motorix_client/services/platform/platform_actions.dart' as platform;
import 'package:motorix_client/services/platform/platform_actions_web.dart' as browser;
import 'package:web/web.dart' as web;

Future<List<int>> _leer(String url) async {
  final respuesta = await web.window.fetch(url.toJS).toDart;
  final datos = await respuesta.arrayBuffer().toDart;
  return datos.toDart.asUint8List();
}

void main() {
  test('en el navegador la exportación condicional usa la versión web', () {
    expect(platform.downloadMessage('reporte.csv'), 'Archivo descargado.');
  });

  test('descarga con el nombre saneado y conserva los bytes con BOM', () async {
    final bytes = utf8.encode('﻿Sección,Importe\r\nPor método,500.00\r\n');
    final nombre = sanearNombreCsv('attachment; filename="../..\\mal nombre?.csv"', 'respaldo.csv');
    final enlaces = <({String nombre, String url, bool enDocumento})>[];

    await browser.saveDownload(nombre, bytes, click: (enlace) {
      enlaces.add((nombre: enlace.download, url: enlace.href, enDocumento: enlace.isConnected));
    });

    expect(enlaces, hasLength(1));
    expect(enlaces.single.nombre, 'mal_nombre_.csv');
    expect(enlaces.single.url, startsWith('blob:'));
    expect(enlaces.single.enDocumento, isTrue, reason: 'el enlace se pulsa dentro del documento');
    expect(await _leer(enlaces.single.url), bytes);
  });

  test('abre el ticket en una pestaña nueva con el mismo HTML, en el mismo gesto', () async {
    const html = '<!DOCTYPE html><html lang="es"><body>Vehículo & total</body></html>';
    final abiertas = <String>[];

    final pendiente = browser.openDocument('ticket.html', html, open: (url) {
      abiertas.add(url);
      return web.window;
    });

    expect(abiertas, hasLength(1), reason: 'se abre antes de cualquier espera');
    await pendiente;
    expect(utf8.decode(await _leer(abiertas.single)), html);
  });

  test('si la ventana es nula avisa que el navegador la bloqueó', () async {
    await expectLater(
      browser.openDocument('ticket.html', '<p></p>', open: (_) => null),
      throwsA(isA<platform.BlockedWindowException>()),
    );
  });

  test('el aviso de privacidad se abre junto a la aplicación', () async {
    final abiertas = <String>[];

    await browser.openPrivacyNotice(open: (url) {
      abiertas.add(url);
      return web.window;
    });

    expect(abiertas, ['aviso-privacidad.html']);
  });
}
