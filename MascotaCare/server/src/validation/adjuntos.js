const MAX_BYTES = 5 * 1024 * 1024;
const TIPOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const CLAVE = /^(cita|carnet|tratamiento|observacion)-(-?\d{1,19})$/;
const idValido = valor => typeof valor === 'string' && /^[1-9]\d{0,18}$/.test(valor) && BigInt(valor) <= 9223372036854775807n;

function validarAdjuntos(body) {
  if (!body || typeof body.clave !== 'string' || !CLAVE.test(body.clave) || !Array.isArray(body.archivos) || body.archivos.length < 1 || body.archivos.length > 3) {
    throw new Error('Selecciona un evento válido y entre uno y tres archivos.');
  }
  const [, tipo, id] = body.clave.match(CLAVE);
  if (tipo === 'cita' ? !idValido(id) : !Number.isSafeInteger(Number(id))) throw new Error('Identificador de evento inválido.');
  let total = 0;
  const archivos = body.archivos.map((archivo) => {
    if (!archivo || typeof archivo.nombre !== 'string' || !archivo.nombre.trim() || archivo.nombre.length > 180 ||
        /[\x00-\x1f\x7f/\\]/.test(archivo.nombre) || !TIPOS.includes(archivo.mime) ||
        typeof archivo.contenido !== 'string' || archivo.contenido.length > 4 * Math.ceil(MAX_BYTES / 3) ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(archivo.contenido)) {
      throw new Error('Archivo inválido. Usa PDF, JPEG, PNG o WebP de hasta 5 MiB.');
    }
    const contenido = Buffer.from(archivo.contenido, 'base64');
    total += contenido.length;
    if (!contenido.length || total > MAX_BYTES || contenido.toString('base64') !== archivo.contenido) {
      throw new Error('La selección completa no puede superar 5 MiB.');
    }
    const valido = archivo.mime === 'application/pdf' ? contenido.subarray(0, 5).toString() === '%PDF-'
      : archivo.mime === 'image/jpeg' ? contenido.length >= 4 && contenido[0] === 255 && contenido[1] === 216 && contenido.at(-2) === 255 && contenido.at(-1) === 217
      : archivo.mime === 'image/png' ? contenido.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : contenido.subarray(0, 4).toString() === 'RIFF' && contenido.subarray(8, 12).toString() === 'WEBP';
    if (!valido) throw new Error('El contenido del archivo no coincide con su tipo.');
    return { nombre: archivo.nombre.trim(), mime: archivo.mime, contenido };
  });
  return { clave: body.clave, archivos };
}

// Solo metadatos en las listas; el contenido se solicita por separado con JWT.
const seleccionAdjuntos = `COALESCE((SELECT jsonb_agg(jsonb_build_object(
  'id', a.id::text, 'clave', a.clave, 'nombre', a.nombre, 'mime', a.mime,
  'bytes', octet_length(a.contenido)) ORDER BY a.id)
  FROM AdjuntoHistorial a WHERE a.mascota_id = Mascota.id), '[]'::jsonb) AS archivos_historial`;

module.exports = { validarAdjuntos, seleccionAdjuntos, MAX_BYTES, idValido };
