/// Errores comunes a las implementaciones de las acciones de plataforma
/// (009-despliegue-cumplimiento, T065).
library;

/// El navegador impidió abrir una pestaña nueva.
class BlockedWindowException implements Exception {
  const BlockedWindowException();

  /// Mensaje para mostrar a la persona usuaria.
  String get message =>
      'El navegador bloqueó la ventana. Permita las ventanas emergentes e intente de nuevo.';

  @override
  String toString() => message;
}
