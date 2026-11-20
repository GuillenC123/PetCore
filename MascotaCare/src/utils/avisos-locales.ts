import type { Cita, Mascota, Recordatorio, Tratamiento } from '@/types';
import { crearAgenda, type EventoAgenda } from './agenda';
import { etiquetaTipoVisita } from './tipos-visita';

export const MAX_AVISOS = 50; // Reserva margen respecto al límite de iOS.
export interface AvisoLocal {
  identifier: string;
  fecha: number;
  title: string;
  body: string;
  delivery?: 'bestEffort' | 'alarmClock';
  data: { petcore: true; version: 1; owner: string; clave: string; firma: string; fecha?: number };
}
export function identificadorAviso(owner: string, clave: string) { return `petcore:v1:${owner}:${encodeURIComponent(clave)}`; }
export function propietarioAvisos(id: string | number, demo: boolean) { return `${demo ? 'demo' : 'api'}:${id}`; }

function momentosCita(fechaHora: string) {
  const cita = Date.parse(fechaHora);
  const dia = new Date(cita);
  dia.setHours(9, 0, 0, 0);
  const momentos = [
    { sufijo: '24h', fecha: cita - 24 * 60 * 60 * 1000, texto: 'dentro de 24 horas' },
    { sufijo: '30min', fecha: cita - 30 * 60 * 1000, texto: 'en 30 minutos' },
    { sufijo: 'hora', fecha: cita, texto: 'ahora' },
    { sufijo: 'dia', fecha: Math.min(dia.getTime(), cita), texto: 'hoy' },
  ];
  return momentos.filter((momento, indice) => Number.isFinite(momento.fecha) &&
    momentos.findIndex((otro) => otro.fecha === momento.fecha) === indice);
}

function claveMomento(evento: EventoAgenda, sufijo: string) {
  return `${evento.clave}-${sufijo}`;
}

export function eventosConAviso(citas: Cita[], tratamientos: Tratamiento[], recordatorios: Recordatorio[], mascotas: Mascota[] = []) {
  const conRecordatorio = new Map(recordatorios.filter((r) => r.cita_id != null).map((r) => [r.cita_id, r]));
  return crearAgenda(citas, tratamientos, recordatorios, mascotas).filter((evento) => {
    if (evento.tipo !== 'cita') return true;
    const aviso = conRecordatorio.get(evento.id);
    if (!aviso) return true;
    return !aviso.completado && Date.parse(aviso.vence_en ?? '') === Date.parse(evento.fecha);
  });
}

/** Incluye los avisos ya entregados de cuidados que siguen pendientes. */
export function identificadoresAvisosActivos(owner: string, citas: Cita[], tratamientos: Tratamiento[], recordatorios: Recordatorio[], mascotas: Mascota[] = []): string[] {
  return eventosConAviso(citas, tratamientos, recordatorios, mascotas).flatMap((evento) =>
    evento.tipo === 'cita'
      ? momentosCita(evento.fecha).map((momento) => identificadorAviso(owner, claveMomento(evento, momento.sufijo)))
      : [identificadorAviso(owner, evento.clave)]);
}

/** Solo cuidados futuros; los repetidos avanzan al completarlos, igual que la agenda. */
export function crearAvisosLocales(owner: string, mascotas: Mascota[], citas: Cita[], tratamientos: Tratamiento[], recordatorios: Recordatorio[], ahora = Date.now(), nombreUsuario = '', alarmasExactas = false): AvisoLocal[] {
  const tipos = { cita: 'Visita veterinaria', medicamento: 'Medicamento', recordatorio: 'Recordatorio', carnet: 'Aplicación del carnet' };
  const saludo = nombreUsuario.trim() ? `Hola ${nombreUsuario.trim().split(/\s+/)[0]}` : 'Hola';
  return eventosConAviso(citas, tratamientos, recordatorios, mascotas).flatMap((evento): AvisoLocal[] => {
    let fecha = Date.parse(evento.fecha);
    const recordatorio = evento.tipo === 'recordatorio' ? recordatorios.find((r) => String(r.id) === String(evento.id)) : undefined;
    // Los cuidados sin hora avisan a las 09:00 locales, en lugar de medianoche.
    if (recordatorio?.vence_en && /^\d{4}-\d{2}-\d{2}$/.test(recordatorio.vence_en)) fecha = new Date(`${recordatorio.vence_en}T09:00:00`).getTime();
    const mascota = mascotas.find((m) => String(m.id) === String(evento.mascota_id));
    const tipoAviso = evento.tipo === 'cita' && evento.tipo_visita && evento.tipo_visita !== 'otro'
      ? etiquetaTipoVisita(evento.tipo_visita) : tipos[evento.tipo];
    const title = `${tipoAviso}${mascota ? ` · ${mascota.nombre}` : ''}`;
    const momentos = evento.tipo === 'cita' ? momentosCita(evento.fecha) : [{ sufijo: '', fecha, texto: '' }];
    const citaVinculada = recordatorio?.cita_id == null ? undefined : citas.find((cita) => cita.id === recordatorio.cita_id);
    return momentos.map((momento) => {
      let body = evento.titulo.slice(0, 180);
      if (evento.tipo === 'cita' || citaVinculada) {
        const fechaCita = new Date(citaVinculada?.fecha_hora ?? evento.fecha);
        const hora = fechaCita.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false });
        const dia = fechaCita.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const cuando = evento.tipo === 'cita' ? `${momento.texto}, el ${dia} a las ${hora}` : `el ${dia} a las ${hora}`;
        body = `${saludo}, ${mascota?.nombre ?? 'tu mascota'} tiene una cita pendiente ${cuando}.`;
        if (evento.tipo === 'cita' && momento.sufijo === 'hora') {
          body = `${saludo}, es hora de la cita de ${mascota?.nombre ?? 'tu mascota'} (${dia} a las ${hora}).`;
        }
      }
      const clave = momento.sufijo ? claveMomento(evento, momento.sufijo) : evento.clave;
      const delivery = alarmasExactas && (evento.tipo === 'medicamento' || (evento.tipo === 'cita' && momento.sufijo === 'hora'))
        ? 'alarmClock' : 'bestEffort';
      const firma = JSON.stringify([momento.fecha, title, body, delivery]);
      return { identifier: identificadorAviso(owner, clave), fecha: momento.fecha, title, body, delivery,
        data: { petcore: true, version: 1, owner, clave: evento.clave, firma, fecha: momento.fecha } };
    });
  }).filter((aviso) => Number.isFinite(aviso.fecha) && aviso.fecha > ahora)
    .sort((a, b) => a.fecha - b.fecha).filter((aviso, i, todos) => todos.findIndex((otro) => otro.identifier === aviso.identifier) === i).slice(0, MAX_AVISOS);
}

/** La notificación nunca puede proporcionar una ruta arbitraria ni cruzar cuentas. */
export function leerDestinoAviso(data: Record<string, unknown>, owner: string): string | null {
  if (data.petcore !== true || data.version !== 1 || data.owner !== owner || typeof data.clave !== 'string' || data.clave.length > 180) return null;
  return /^carnet--?\d+-\d+$/.test(data.clave) || /^(cita|recordatorio)-[\w.-]+$/.test(data.clave) || /^toma-\d+-\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(data.clave) ? data.clave : null;
}
