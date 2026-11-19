import { Platform } from 'react-native';
import { CANAL_CUIDADOS, prepararCanal } from './permisos';
import { crearSincronizadorAvisos } from './sincronizar-avisos';

export interface AvisoConfirmado { identifier: string; titulo: string; fecha: number }

/** Lee la programación real del sistema, independiente del cálculo de la agenda. */
export async function consultarAvisosProgramados(owner: string): Promise<AvisoConfirmado[]> {
  if (Platform.OS === 'web') return [];
  const n = await import('@/services/notificaciones-locales-api');
  return (await n.getAllScheduledNotificationsAsync()).flatMap((aviso): AvisoConfirmado[] => {
    const datos = aviso.content.data;
    if (!aviso.identifier.startsWith('petcore:') || datos?.petcore !== true || datos.owner !== owner ||
      typeof datos.fecha !== 'number' || !Number.isFinite(datos.fecha) || datos.fecha <= Date.now()) return [];
    return [{ identifier: aviso.identifier, titulo: aviso.content.title ?? 'Aviso de PetCore', fecha: datos.fecha }];
  }).sort((a, b) => a.fecha - b.fecha);
}

/** Imports diferidos: web no carga módulos nativos ni solicita permisos. */
export const sincronizarAvisosDispositivo = crearSincronizadorAvisos({
  listar: async () => {
    if (Platform.OS === 'web') return [];
    const n = await import('@/services/notificaciones-locales-api');
    return n.getAllScheduledNotificationsAsync();
  },
  cancelar: async (id) => { const n = await import('@/services/notificaciones-locales-api'); await n.cancelScheduledNotificationAsync(id); },
  programar: async (aviso) => {
    const n = await import('@/services/notificaciones-locales-api');
    await prepararCanal();
    await n.scheduleNotificationAsync({ identifier: aviso.identifier,
      content: { title: aviso.title, body: aviso.body, sound: 'default', data: aviso.data },
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: new Date(aviso.fecha), channelId: CANAL_CUIDADOS, delivery: aviso.delivery ?? 'bestEffort' },
    });
  },
  limpiarEntregados: async (owner, activos) => {
    if (Platform.OS === 'web') return;
    const n = await import('@/services/notificaciones-locales-api');
    for (const aviso of await n.getPresentedNotificationsAsync()) {
      const { identifier, content } = aviso.request;
      if (identifier.startsWith('petcore:') && content.data?.petcore === true &&
        (content.data?.owner !== owner || (activos !== null && !activos.has(identifier)))) await n.dismissNotificationAsync(identifier);
    }
  },
});
