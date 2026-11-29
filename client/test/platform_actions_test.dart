// 009-despliegue-cumplimiento, T061 (US3; FR-019, FR-020, FR-022): las acciones
// que dependen de la plataforma. En escritorio nada cambia: el CSV se guarda sin
// pisar archivos y se muestra su ruta. El mensaje de la exportación es el que
// entrega la plataforma y un bloqueo de ventana del navegador se avisa en español.
//
// Sin red ni la carpeta Descargas real: se usa una carpeta temporal.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:motorix_client/config/theme.dart';
import 'package:motorix_client/models/ticket.dart';
import 'package:motorix_client/models/user.dart';
import 'package:motorix_client/providers/auth_provider.dart';
import 'package:motorix_client/providers/reports_provider.dart';
import 'package:motorix_client/providers/ticket_provider.dart';
import 'package:motorix_client/screens/ticket_screen.dart';
import 'package:motorix_client/services/api_client.dart';
import 'package:motorix_client/services/platform/platform_actions.dart' as platform;
import 'package:motorix_client/services/platform/platform_actions_io.dart' as desktop;
import 'package:provider/provider.dart';

const _ticketJson = '''
{
  "folio": "TCK-2026-0007",
  "fecha": "2026-11-28T09:30:00",
  "taller": { "nombre": "Motorix", "direccion": "Av. Taller 123", "telefono": "555-000-0000" },
  "cliente": { "id": 1, "nombreCompleto": "Cliente de Prueba" },
  "vehiculo": { "id": 1, "marca": "Marca", "modelo": "Modelo", "anio": 2020, "placas": "TKT-777-B", "kilometraje": 100 },
  "servicios": [],
  "refacciones": [],
  "manoObra": 0,
  "subtotal": 0,
  "total": 0,
  "metodosDePago": [],
  "estadoPago": "PENDIENTE",
  "saldoPendiente": 0
}
''';

class _ClienteFalso extends Fake implements http.Client {
  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final esArchivo = request.url.path.endsWith('/export');
    return http.StreamedResponse(
      Stream.fromIterable([utf8.encode(esArchivo ? '\uFEFFa,b\r\n' : _ticketJson)]),
      200,
      headers: {'content-type': esArchivo ? 'text/csv; charset=utf-8' : 'application/json'},
    );
  }

  @override
  void close() {}
}

ReportsProvider _reportes({platform.DownloadMessage? mensaje}) {
  final api = ApiClient(httpClient: _ClienteFalso());
  final auth = AuthProvider(api)
    ..usuario = Usuario.desdeJson(
        {'id': 1, 'username': 'admin', 'fullName': 'Administrador', 'role': 'ADMIN', 'active': true});
  return ReportsProvider(api, auth,
      guardarArchivo: (nombre, contenido) async => 'C:\\Descargas\\$nombre', downloadMessage: mensaje);
}

Future<void> _imprimirTicket(WidgetTester tester, Future<void> Function(TicketServicio) imprimir) async {
  final proveedor = TicketsProvider(ApiClient(httpClient: _ClienteFalso()));
  await tester.pumpWidget(ChangeNotifierProvider<TicketsProvider>.value(
    value: proveedor,
    child: MaterialApp(theme: temaMotorix(), home: TicketScreen(orderId: 1, imprimir: imprimir)),
  ));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('botonImprimirTicket')));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
}

void main() {
  group('guardar CSV en escritorio', () {
    late Directory carpeta;

    setUp(() => carpeta = Directory.systemTemp.createTempSync('motorix_csv_'));
    tearDown(() => carpeta.deleteSync(recursive: true));

    test('conserva los bytes con BOM y no pisa un archivo existente', () async {
      final bytes = utf8.encode('\uFEFFSección,Importe\r\n');

      final primero = await desktop.saveDownload('reporte.csv', bytes, folder: carpeta);
      final segundo = await desktop.saveDownload('reporte.csv', bytes, folder: carpeta);

      expect(primero, endsWith('reporte.csv'), reason: 'primer archivo');
      expect(segundo, endsWith('reporte (1).csv'), reason: 'no se sobrescribe');
      expect(File(primero).readAsBytesSync(), bytes, reason: 'mismos bytes');
      expect(File(segundo).readAsBytesSync().take(3), [0xEF, 0xBB, 0xBF], reason: 'BOM');
    });

    test('el mensaje de escritorio muestra la ruta', () {
      expect(platform.downloadMessage('C:\\x\\reporte.csv'), 'Archivo guardado en C:\\x\\reporte.csv.');
    });
  });

  group('mensaje de la exportación', () {
    test('por omisión es el de escritorio', () async {
      final resultado = await _reportes().exportar();

      expect(resultado.exito, isTrue);
      expect(resultado.mensaje, startsWith('Archivo guardado en C:\\Descargas\\'));
    });

    test('es el que entrega la plataforma', () async {
      final resultado = await _reportes(mensaje: (_) => 'Archivo descargado.').exportar();

      expect(resultado.mensaje, 'Archivo descargado.');
    });
  });

  group('impresión del ticket', () {
    testWidgets('si la ventana se abre, avisa que el ticket quedó abierto', (tester) async {
      final impresos = <String>[];

      await _imprimirTicket(tester, (ticket) async => impresos.add(ticket.folio));

      expect(impresos, ['TCK-2026-0007']);
      expect(find.textContaining('Ticket TCK-2026-0007 abierto'), findsOneWidget);
    });

    testWidgets('si el navegador bloquea la ventana, lo explica', (tester) async {
      await _imprimirTicket(tester, (_) async => throw const platform.BlockedWindowException());

      expect(
        find.text('El navegador bloqueó la ventana. Permita las ventanas emergentes e intente de nuevo.'),
        findsOneWidget,
      );
    });

    testWidgets('otro fallo conserva el mensaje anterior', (tester) async {
      await _imprimirTicket(tester, (_) async => throw const FileSystemException('sin espacio'));

      expect(find.text('No se pudo abrir el ticket para imprimir.'), findsOneWidget);
    });
  });
}
