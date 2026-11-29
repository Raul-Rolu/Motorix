// 009-despliegue-cumplimiento, T110 (observación O1; excepción a FR-022 aprobada
// el 2026-11-28): la fecha del ticket se muestra legible y en la hora local del
// equipo en la vista, en el documento imprimible y en el texto copiado. La API la
// envía en tiempo universal.
//
// Las esperas se calculan con la zona horaria de quien ejecuta las pruebas.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:motorix_client/config/theme.dart';
import 'package:motorix_client/models/ticket.dart';
import 'package:motorix_client/providers/ticket_provider.dart';
import 'package:motorix_client/screens/ticket_screen.dart';
import 'package:motorix_client/services/api_client.dart';
import 'package:motorix_client/services/ticket_print.dart';
import 'package:provider/provider.dart';

const _enviada = '2026-10-05T18:10:00.000Z';

String _local(DateTime utc) {
  final fecha = utc.toLocal();
  String dos(int n) => n.toString().padLeft(2, '0');
  return '${dos(fecha.day)}/${dos(fecha.month)}/${fecha.year} ${dos(fecha.hour)}:${dos(fecha.minute)}';
}

final _esperada = _local(DateTime.utc(2026, 10, 5, 18, 10));

Map<String, dynamic> _json(String fecha) => {
      'folio': 'TCK-2026-0001',
      'fecha': fecha,
      'taller': {'nombre': 'Motorix', 'direccion': 'Av. Taller 123', 'telefono': '555-000-0000'},
      'cliente': {'id': 1, 'nombreCompleto': 'Cliente de Prueba'},
      'vehiculo': {'id': 1, 'marca': 'Marca', 'modelo': 'Modelo', 'anio': 2020, 'placas': 'TKT-777-B', 'kilometraje': 100},
      'servicios': [],
      'refacciones': [],
      'manoObra': 0,
      'subtotal': 0,
      'total': 0,
      'metodosDePago': [],
      'estadoPago': 'PENDIENTE',
      'saldoPendiente': 0,
    };

class _ClienteFalso extends Fake implements http.Client {
  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async => http.StreamedResponse(
        Stream.fromIterable([utf8.encode(jsonEncode(_json(_enviada)))]),
        200,
        headers: {'content-type': 'application/json'},
      );

  @override
  void close() {}
}

void main() {
  group('formato de la fecha del ticket', () {
    test('convierte la hora universal a la hora local con el formato dd/mm/aaaa hh:mm', () {
      expect(formatTicketDate(_enviada), _esperada);
      expect(formatTicketDate(_enviada), matches(r'^\d{2}/\d{2}/\d{4} \d{2}:\d{2}$'));
    });

    test('usa el día local aunque en hora universal ya sea el siguiente', () {
      expect(formatTicketDate('2026-10-06T02:05:00.000Z'), _local(DateTime.utc(2026, 10, 6, 2, 5)));
    });

    test('respeta una fecha sin zona y completa con ceros', () {
      expect(formatTicketDate('2026-01-02T03:04:00'), '02/01/2026 03:04');
    });

    test('devuelve igual un texto que no es una fecha', () {
      expect(formatTicketDate('sin fecha'), 'sin fecha');
      expect(formatTicketDate(''), '');
    });
  });

  group('la fecha legible aparece en los tres lugares', () {
    final ticket = TicketServicio.desdeJson(_json(_enviada));

    test('en el documento imprimible', () {
      final html = construirHtmlTicket(ticket);

      expect(html, contains('<td>Fecha</td><td class="num">$_esperada</td>'));
      expect(html, isNot(contains(_enviada)));
    });

    test('en el texto que se copia', () {
      final texto = construirTextoTicket(ticket);

      expect(texto, contains('Fecha: $_esperada'));
      expect(texto, isNot(contains(_enviada)));
    });

    testWidgets('en la vista del ticket', (tester) async {
      final proveedor = TicketsProvider(ApiClient(httpClient: _ClienteFalso()));
      await tester.pumpWidget(ChangeNotifierProvider<TicketsProvider>.value(
        value: proveedor,
        child: MaterialApp(theme: temaMotorix(), home: const TicketScreen(orderId: 1)),
      ));
      await tester.pumpAndSettle();

      expect(find.text(_esperada), findsOneWidget);
      expect(find.text(_enviada), findsNothing);
    });
  });
}
