/// Nombre de los archivos CSV de los reportes (008-configuracion-seguridad-
/// reportes, T140; FR-027, CA-9). El guardado depende de la plataforma
/// (`platform/platform_actions.dart`, 009-despliegue-cumplimiento, T068).
library;

/// Guarda un archivo y devuelve su ruta o su nombre, según la plataforma (se
/// inyecta en el proveedor para las pruebas).
typedef GuardarArchivo = Future<String> Function(String nombre, List<int> contenido);

final RegExp _caracteresInvalidos = RegExp(r'[^A-Za-z0-9._-]');
final RegExp _nombreEnCabecera = RegExp(r'filename\*?=\s*(?:"([^"]*)"|([^;]+))', caseSensitive: false);

/// Nombre de archivo seguro a partir de la cabecera `Content-Disposition` del
/// servidor: solo el último tramo de la ruta, solo letras, números, punto, guion y
/// guion bajo, sin `..` ni puntos iniciales y terminado en `.csv`. Si no queda nada
/// útil se usa [respaldo].
String sanearNombreCsv(String? contentDisposition, String respaldo) {
  var nombre = '';
  final coincidencia = contentDisposition == null ? null : _nombreEnCabecera.firstMatch(contentDisposition);
  if (coincidencia != null) {
    nombre = (coincidencia.group(1) ?? coincidencia.group(2) ?? '').trim();
  }
  nombre = nombre.split(RegExp(r'[\\/]')).last.replaceAll(_caracteresInvalidos, '_');
  while (nombre.contains('..')) {
    nombre = nombre.replaceAll('..', '.');
  }
  nombre = nombre.replaceFirst(RegExp(r'^[._]+'), '');
  if (nombre.isEmpty) return respaldo;
  return nombre.toLowerCase().endsWith('.csv') ? nombre : '$nombre.csv';
}
