import { Platform } from 'react-native';
import type { DocumentPickerAsset } from 'expo-document-picker';
import type { AdjuntoSalud } from '@/types';

export const MAX_BYTES_ADJUNTOS = 5 * 1024 * 1024;
const tipos: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Copia el contenido, nunca una ruta temporal del dispositivo, para la API. */
export async function prepararAdjuntos(archivos: DocumentPickerAsset[]): Promise<AdjuntoSalud[]> {
  if (!archivos.length || archivos.length > 3) throw new Error('Selecciona entre uno y tres archivos.');
  const preparados: AdjuntoSalud[] = [];
  let total = 0;
  for (const archivo of archivos) {
    const mime = archivo.mimeType && Object.values(tipos).includes(archivo.mimeType) ? archivo.mimeType : tipos[archivo.name.split('.').pop()?.toLowerCase() ?? ''];
    if (!mime) throw new Error('Usa archivos PDF, JPEG, PNG o WebP.');
    if (archivo.size && archivo.size > MAX_BYTES_ADJUNTOS) throw new Error('La selección no puede superar 5 MiB.');
    let base64: string;
    if (Platform.OS === 'web') {
      if (!archivo.file) throw new Error('No se pudo leer el archivo seleccionado.');
      const uri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        reader.readAsDataURL(archivo.file!);
      });
      base64 = uri.slice(uri.indexOf(',') + 1);
    } else {
      const { File } = await import('expo-file-system');
      const file = new File(archivo.uri);
      if (file.size > MAX_BYTES_ADJUNTOS) throw new Error('La selección no puede superar 5 MiB.');
      base64 = await file.base64();
    }
    const bytes = base64.length * 3 / 4 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
    total += bytes;
    if (!bytes || total > MAX_BYTES_ADJUNTOS) throw new Error('La selección completa no puede superar 5 MiB.');
    preparados.push({ nombre: archivo.name.trim().slice(0, 180), mime, bytes, uri: `data:${mime};base64,${base64}` });
  }
  return preparados;
}

/** El archivo temporal es solo para compartir; la copia permanente está en la API. */
export async function compartirDocumento(uri: string, nombre: string): Promise<void> {
  const base64 = uri.slice(uri.indexOf(',') + 1);
  if (Platform.OS === 'web') {
    const contenido = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([contenido], { type: 'application/pdf' }));
    const enlace = document.createElement('a');
    enlace.href = url; enlace.download = nombre;
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const Sharing = await import('expo-sharing');
  if (!await Sharing.isAvailableAsync()) throw new Error('Este dispositivo no permite abrir o compartir el documento.');
  const { File, Paths } = await import('expo-file-system');
  const temporal = new File(Paths.cache, `petcore-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
  temporal.create();
  await temporal.write(base64, { encoding: 'base64' });
  // El visor externo puede seguir leyendo tras cerrar el selector de compartir.
  // Se mantiene en la caché privada del sistema, no en almacenamiento público.
  await Sharing.shareAsync(temporal.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: nombre });
}
