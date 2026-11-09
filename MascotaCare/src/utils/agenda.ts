import type { Cita, Identificador, Mascota, Recordatorio, Tratamiento, TipoVisita } from '../types';
import { fechaRecordatorio } from './recordatorios';
import { pendientesCarnet } from './carnet';
import { interpretarFechaVisita } from './citas';

export type EventoAgenda = {
  clave: string; mascota_id: Identificador | null; titulo: string; detalle: string; fecha: string;
} & ({ tipo: 'medicamento'; id: number } | { tipo: 'cita'; id: Identificador; tipo_visita?: TipoVisita } | { tipo: 'recordatorio'; id: Identificador } | { tipo: 'carnet'; id: number });
export function crearAgenda(citas: Cita[], tratamientos: Tratamiento[], recordatorios: Recordatorio[], mascotas: Mascota[] = []): EventoAgenda[] {
  const eventos: EventoAgenda[] = [];
  citas.filter((c) => c.estado !== 'cancelado' && c.estado !== 'completado').forEach((c) => eventos.push({
    clave: `cita-${c.id}`, tipo: 'cita', id: c.id, mascota_id: c.mascota_id, titulo: c.titulo,
    ...(c.tipo_visita === undefined ? {} : { tipo_visita: c.tipo_visita }),
    detalle: [c.doctor, c.clinica].filter(Boolean).join(' · '), fecha: c.fecha_hora,
  }));
  tratamientos.forEach((t) => t.tomas.filter((toma) => toma.estado === 'pendiente').forEach((toma) => eventos.push({
    clave: `toma-${t.id}-${toma.fecha_hora}`, tipo: 'medicamento', id: t.id, mascota_id: t.mascota_id,
    titulo: t.medicamento, detalle: t.indicaciones, fecha: toma.fecha_hora,
  })));
  recordatorios.filter((r) => !r.completado).forEach((r) => {
    const visita = r.cita_id == null ? undefined : citas.find((c) => c.id === r.cita_id);
    if (visita?.estado === 'cancelado' || visita?.estado === 'completado') return;
    const fecha = fechaRecordatorio(r.vence_en);
    if (!fecha) return;
    // La visita y su aviso original se muestran una sola vez. Un aviso pospuesto conserva su fecha propia.
    if (r.cita_id != null && citas.some((c) => c.id === r.cita_id && new Date(c.fecha_hora).getTime() === fecha.getTime())) return;
    eventos.push({ clave: `recordatorio-${r.id}`, tipo: 'recordatorio', id: r.id, mascota_id: r.mascota_id,
      titulo: r.titulo, detalle: r.descripcion ?? '', fecha: fecha.toISOString() });
  });
  mascotas.forEach((mascota) => pendientesCarnet(mascota.carnet ?? []).forEach((registro) => {
    const fecha = interpretarFechaVisita(registro.proxima_fecha!, '09:00');
    if (!fecha) return;
    eventos.push({ clave: `carnet-${mascota.id}-${registro.id}`, tipo: 'carnet', id: registro.id,
      mascota_id: mascota.id, titulo: registro.nombre,
      detalle: registro.tipo === 'vacuna' ? 'Vacuna del carnet' : 'Desparasitación del carnet', fecha: fecha.toISOString() });
  }));
  return eventos.filter((e) => Number.isFinite(Date.parse(e.fecha))).sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
}

export function eventoVencido(evento: EventoAgenda, ahora: number): boolean {
  const fecha = new Date(evento.fecha);
  if (evento.tipo === 'carnet') fecha.setHours(23, 59, 59, 999);
  return fecha.getTime() < ahora;
}

export type FiltroAgenda = 'Hoy' | 'Esta semana' | 'Vencidos' | 'Todos';
export type FiltroTipoAgenda = 'todos' | EventoAgenda['tipo'];
export function filtrarAgenda(eventos: EventoAgenda[], filtro: FiltroAgenda, mascotaId: Identificador | null, ahora = Date.now(), tipo: FiltroTipoAgenda = 'todos') {
  const hoy = new Date(ahora);
  hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  const lunes = new Date(hoy); lunes.setDate(lunes.getDate() - (lunes.getDay() + 6) % 7);
  const finSemana = new Date(lunes); finSemana.setDate(finSemana.getDate() + 7);
  return eventos.filter((e) => {
    if (mascotaId !== null && e.mascota_id !== mascotaId) return false;
    if (tipo !== 'todos' && e.tipo !== tipo) return false;
    const fecha = Date.parse(e.fecha);
    if (filtro === 'Hoy') return fecha >= hoy.getTime() && fecha < manana.getTime();
    if (filtro === 'Esta semana') return fecha >= lunes.getTime() && fecha < finSemana.getTime();
    if (filtro === 'Vencidos') return eventoVencido(e, ahora);
    return true;
  });
}

export function agruparAgenda(eventos: EventoAgenda[], ahora = Date.now()) {
  const hoy = new Date(ahora); hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  const grupos = new Map<string, { clave: string; titulo: string; vencido: boolean; eventos: EventoAgenda[] }>();
  const ordenados = [...eventos].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
  for (const evento of ordenados) {
    const fecha = new Date(evento.fecha);
    if (!Number.isFinite(fecha.getTime())) continue;
    const vencido = eventoVencido(evento, ahora);
    const dia = new Date(fecha); dia.setHours(0, 0, 0, 0);
    const clave = vencido ? 'vencidos' : `${fecha.getFullYear()}-${fecha.getMonth()}-${fecha.getDate()}`;
    const titulo = vencido ? 'Vencidos' : dia.getTime() === hoy.getTime() ? 'Hoy'
      : dia.getTime() === manana.getTime() ? 'Mañana'
        : fecha.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
    if (!grupos.has(clave)) grupos.set(clave, { clave, titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), vencido, eventos: [] });
    grupos.get(clave)!.eventos.push(evento);
  }
  return [...grupos.values()];
}
