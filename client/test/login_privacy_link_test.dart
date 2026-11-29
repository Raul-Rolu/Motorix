// 009-despliegue-cumplimiento, T062 (US3; FR-029, FR-022): la pantalla de acceso
// muestra el enlace «Aviso de privacidad» solo en la versión web; el escritorio no
// cambia.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:motorix_client/config/theme.dart';
import 'package:motorix_client/providers/auth_provider.dart';
import 'package:motorix_client/screens/login_screen.dart';
import 'package:motorix_client/services/api_client.dart';
import 'package:motorix_client/services/platform/platform_actions.dart' as platform;
import 'package:provider/provider.dart';

const _enlace = Key('enlaceAvisoPrivacidad');

Future<void> _montar(WidgetTester tester, LoginScreen pantalla) async {
  await tester.binding.setSurfaceSize(const Size(900, 900));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(ChangeNotifierProvider<AuthProvider>(
    create: (_) => AuthProvider(ApiClient()),
    child: MaterialApp(theme: temaMotorix(), home: pantalla),
  ));
}

void main() {
  testWidgets('en escritorio no aparece el enlace', (tester) async {
    await _montar(tester, const LoginScreen());

    expect(find.byKey(_enlace), findsNothing);
    expect(find.text('Aviso de privacidad'), findsNothing);
  });

  testWidgets('en web aparece y abre el aviso', (tester) async {
    var aperturas = 0;
    await _montar(
      tester,
      LoginScreen(mostrarAvisoPrivacidad: true, abrirAviso: () async => aperturas += 1),
    );

    expect(find.text('Aviso de privacidad'), findsOneWidget);
    await tester.tap(find.byKey(_enlace));
    await tester.pump();

    expect(aperturas, 1);
  });

  testWidgets('en web, sin haber iniciado sesión, no valida el formulario al abrirlo', (tester) async {
    await _montar(tester, LoginScreen(mostrarAvisoPrivacidad: true, abrirAviso: () async {}));

    await tester.tap(find.byKey(_enlace));
    await tester.pump();

    expect(find.text('Ingrese su contraseña.'), findsNothing);
  });

  testWidgets('si el navegador bloquea la ventana, lo explica', (tester) async {
    await _montar(
      tester,
      LoginScreen(
        mostrarAvisoPrivacidad: true,
        abrirAviso: () async => throw const platform.BlockedWindowException(),
      ),
    );

    await tester.tap(find.byKey(_enlace));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(
      find.text('El navegador bloqueó la ventana. Permita las ventanas emergentes e intente de nuevo.'),
      findsOneWidget,
    );
  });
}
