import type { Cita, DatosApp, Mascota, Recordatorio, RegistroCarnet, RegistroPeso, ObservacionSalud, Tratamiento, Toma } from '../types';
import { normalizarIdentificador } from './identificadores';
import { esTipoVisita } from './tipos-visita';
import { interpretarFechaVisita } from './citas';

export function objetoCache(valor: unknown): Record<string, unknown> {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error('Se esperaba un objeto de caché.');
  }
  return valor as Record<string, unknown>;
}

function texto(valor: unknown, admiteVacio = false): string {
  if (typeof valor !== 'string' || (!admiteVacio && !valor.trim()) || valor.includes('\0')) {
    throw new Error('Texto inválido en la caché.');
  }
  return valor;
}

function textoNullable(valor: unknown): string | null {
  return valor === null ? null : texto(valor, true);
}

function enumeracion<T extends string>(valor: unknown, opciones: readonly T[]): T {
  if (typeof valor !== 'string' || !opciones.includes(valor as T)) throw new Error('Estado de caché inválido.');
  return valor as T;
}

function fechaDia(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor.startsWith('0000')) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function fechaIsoCache(valor: unknown): string {
  const fecha = texto(valor);
  if (!fechaDia(fecha.slice(0, 10)) ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(fecha) ||
      !Number.isFinite(Date.parse(fecha))) throw new Error('Fecha de caché inválida.');
  return fecha;
}

function entero(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor)) throw new Error('Entero inválido en la caché.');
  return valor;
}

function fechaLocal(valor: unknown): string {
  const fecha = texto(valor);
  if (!interpretarFechaVisita(fecha, '00:00')) throw new Error('Fecha clínica inválida en la caché.');
  return fecha;
}

function pesoCache(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) throw new Error('Peso inválido en la caché.');
  return valor;
}

function datosClinicos(dato: Record<string, unknown>, mascota: Mascota) {
  if (dato.peso !== undefined) mascota.peso = dato.peso === null ? null : pesoCache(dato.peso);
  if (dato.nacimiento !== undefined) mascota.nacimiento = dato.nacimiento === null ? null : fechaLocal(dato.nacimiento);
  if (dato.sexo !== undefined) mascota.sexo = enumeracion(dato.sexo, ['macho', 'hembra', 'desconocido'] as const);
  if (dato.alergias !== undefined) mascota.alergias = texto(dato.alergias, true);
  if (dato.condiciones !== undefined) mascota.condiciones = texto(dato.condiciones, true);
  if (dato.registros_peso !== undefined) {
    if (!Array.isArray(dato.registros_peso)) throw new Error('Historial de peso inválido.');
    mascota.registros_peso = dato.registros_peso.map((valor): RegistroPeso => {
      const r = objetoCache(valor);
      const fecha = texto(r.fecha);
      if (!fechaDia(fecha)) throw new Error('Fecha de peso inválida.');
      return { fecha, peso: pesoCache(r.peso) };
    });
  }
  if (dato.carnet !== undefined) mascota.carnet = listaCache(dato.carnet, (valor): RegistroCarnet => {
    const r = objetoCache(valor);
    return { id: entero(r.id), tipo: enumeracion(r.tipo, ['vacuna', 'desparasitacion']), nombre: texto(r.nombre),
      fecha_aplicacion: r.fecha_aplicacion === null ? null : fechaLocal(r.fecha_aplicacion),
      proxima_fecha: r.proxima_fecha === null ? null : fechaLocal(r.proxima_fecha), comprobante: null,
      ...(r.anterior_id != null && { anterior_id: entero(r.anterior_id) }),
      ...(r.cita_id != null && { cita_id: normalizarIdentificador(r.cita_id) }),
    };
  });
  if (dato.observaciones !== undefined) mascota.observaciones = listaCache(dato.observaciones, (valor): ObservacionSalud => {
    const o = objetoCache(valor);
    return { id: entero(o.id), tipo: enumeracion(o.tipo, ['observacion', 'consulta']), titulo: texto(o.titulo),
      descripcion: texto(o.descripcion, true), fecha: fechaIsoCache(o.fecha) };
  });
  if (dato.tratamientos_salud !== undefined) mascota.tratamientos_salud = listaCache(dato.tratamientos_salud, (valor): Tratamiento => {
    const t = objetoCache(valor);
    if (!Array.isArray(t.horarios) || !Array.isArray(t.tomas)) throw new Error('Tratamiento inválido.');
    return { id: entero(t.id), mascota_id: mascota.id, medicamento: texto(t.medicamento), indicaciones: texto(t.indicaciones),
      inicio: fechaLocal(t.inicio), duracion_dias: entero(t.duracion_dias), horarios: t.horarios.map((h) => texto(h)),
      tomas: t.tomas.map((valor): Toma => {
        const toma = objetoCache(valor);
        return { fecha_hora: fechaIsoCache(toma.fecha_hora), estado: enumeracion(toma.estado, ['pendiente', 'administrada', 'omitida']),
          ...(toma.registrada_en != null && { registrada_en: fechaIsoCache(toma.registrada_en) }) };
      }),
    };
  });
}

function mascotaCache(valor: unknown): Mascota {
  const dato = objetoCache(valor);
  const mascota: Mascota = {
    id: normalizarIdentificador(dato.id), nombre: texto(dato.nombre), raza: texto(dato.raza),
    especie: texto(dato.especie), edad: texto(dato.edad), imagen: textoNullable(dato.imagen),
    estado: enumeracion(dato.estado, ['saludable', 'malestar', 'vacuna_pendiente', 'en_tratamiento']),
  };
  if (dato.estado_salud != null) mascota.estado_salud = enumeracion(dato.estado_salud, ['saludable', 'malestar', 'sin_registrar'] as const);
  datosClinicos(dato, mascota);
  return mascota;
}

function citaCache(valor: unknown): Cita {
  const dato = objetoCache(valor);
  const cita: Cita = {
    id: normalizarIdentificador(dato.id), mascota_id: normalizarIdentificador(dato.mascota_id),
    titulo: texto(dato.titulo), fecha_hora: fechaIsoCache(dato.fecha_hora),
    doctor: textoNullable(dato.doctor), clinica: textoNullable(dato.clinica),
    estado: enumeracion(dato.estado, ['confirmado', 'pendiente', 'programado', 'cancelado', 'completado']),
  };
  if (dato.mascota_nombre !== undefined) cita.mascota_nombre = texto(dato.mascota_nombre);
  if (dato.tipo_visita !== undefined) {
    if (!esTipoVisita(dato.tipo_visita)) throw new Error('Tipo de visita inválido en la caché.');
    cita.tipo_visita = dato.tipo_visita;
  }
  return cita;
}

function recordatorioCache(valor: unknown): Recordatorio {
  const dato = objetoCache(valor);
  if (typeof dato.completado !== 'boolean') throw new Error('Recordatorio inválido.');
  const vencimiento = textoNullable(dato.vence_en);
  if (vencimiento !== null && !fechaDia(vencimiento)) fechaIsoCache(vencimiento);
  const recordatorio: Recordatorio = {
    id: normalizarIdentificador(dato.id),
    mascota_id: dato.mascota_id === null ? null : normalizarIdentificador(dato.mascota_id),
    titulo: texto(dato.titulo), descripcion: textoNullable(dato.descripcion),
    tipo: enumeracion(dato.tipo, ['vacuna', 'alimento', 'cita', 'dosis', 'general']),
    vence_en: vencimiento, completado: dato.completado,
  };
  if (dato.mascota_nombre !== undefined) recordatorio.mascota_nombre = texto(dato.mascota_nombre);
  if (dato.cita_id != null) recordatorio.cita_id = normalizarIdentificador(dato.cita_id);
  if (dato.repeticion !== undefined) recordatorio.repeticion = enumeracion(dato.repeticion, ['ninguna', 'diaria', 'semanal', 'mensual'] as const);
  if (dato.ultima_realizacion != null) recordatorio.ultima_realizacion = fechaIsoCache(dato.ultima_realizacion);
  if (dato.dia_repeticion != null) {
    if (typeof dato.dia_repeticion !== 'number' || !Number.isInteger(dato.dia_repeticion) || dato.dia_repeticion < 1 || dato.dia_repeticion > 31) {
      throw new Error('Día de repetición inválido.');
    }
    recordatorio.dia_repeticion = dato.dia_repeticion;
  }
  return recordatorio;
}

function listaCache<T extends { id: number | string }>(valor: unknown, convertir: (dato: unknown) => T): T[] {
  if (!Array.isArray(valor)) throw new Error('Se esperaba una lista de caché.');
  const lista = valor.map(convertir);
  if (new Set(lista.map((dato) => String(dato.id))).size !== lista.length) throw new Error('IDs duplicados en la caché.');
  return lista;
}

/** Selecciona los campos de las respuestas actuales; excluye sesión y archivos locales. */
export function prepararDatosCache(valor: unknown): DatosApp {
  const dato = objetoCache(valor);
  const mascotas = listaCache(dato.mascotas, mascotaCache);
  const citas = listaCache(dato.citas, citaCache);
  const recordatorios = listaCache(dato.recordatorios, recordatorioCache);
  const mascotasIds = new Set(mascotas.map((mascota) => String(mascota.id)));
  const citasPorId = new Map(citas.map((cita) => [String(cita.id), cita]));
  if (citas.some((cita) => !mascotasIds.has(String(cita.mascota_id))) ||
      recordatorios.some((recordatorio) => recordatorio.mascota_id !== null && !mascotasIds.has(String(recordatorio.mascota_id)))) {
    throw new Error('La caché hace referencia a una mascota ausente.');
  }
  for (const recordatorio of recordatorios) {
    if (recordatorio.cita_id == null) continue;
    const cita = citasPorId.get(String(recordatorio.cita_id));
    if (!cita || cita.mascota_id !== recordatorio.mascota_id) throw new Error('La caché hace referencia a una visita inválida.');
  }
  return { mascotas, citas, recordatorios };
}
