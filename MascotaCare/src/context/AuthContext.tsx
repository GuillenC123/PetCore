// ============================================================================
// AuthContext.tsx - Estado global de autenticación de MascotaCare
// ----------------------------------------------------------------------------
// Provee a toda la app el estado de sesión del usuario:
//   * usuario   -> datos del usuario logueado (o datos simulados).
//   * token     -> JWT para las llamadas autenticadas al servidor.
//   * login()   -> inicia sesión; si la API no responde, usa el modo demo.
//   * registro() -> registra una cuenta nueva.
//   * logout()  -> cierra la sesión.
//   * conectado -> indica si estamos funcionando con el servidor real o con
//                  los datos simulados (útil para mostrarlo en la interfaz).
//
// Además expone los datos de la app (mascotas, citas, recordatorios) y un
// método para cargarlos, delegando en la API cuando hay token y en los datos
// simulados únicamente en una sesión demo; los fallos de consulta permiten reintentar.
// ============================================================================

import * as React from 'react';
import { conservarCambiosLocales, type CambiosLocales } from '@/utils/datos-locales';
import { useCargaDatos } from '@/hooks/use-carga-datos';
import { esIdentificadorRemoto } from '@/utils/identificadores';
import { validarObservacion } from '@/utils/historial';
import { validarCarnet } from '@/utils/carnet';
import { interpretarFechaVisita } from '@/utils/citas';
import { esTipoVisita, etiquetaTipoVisita } from '@/utils/tipos-visita';
import { aplicarRegistroPeso, crearRegistroPeso, fechaPesoHoy } from '@/utils/peso';
import { crearTratamiento, registrarToma, type NuevoTratamiento } from '@/utils/tratamientos';
import { validarFichaSalud, type DatosFichaSalud } from '@/utils/salud';
import { completarRecordatorio, fechaRecordatorio } from '@/utils/recordatorios';

import { MOCK_EMAIL, MOCK_PASSWORD, mockData } from '@/data/mockData';
import {
  esErrorDeRed,
  apiLogin,
  apiRegistro,
  apiActualizarPerfil,
  apiTacharRecordatorio,
  apiCrearRecordatorio,
  apiActualizarRecordatorio,
  apiEliminarRecordatorio,
  apiCrearMascota,
  apiActualizarMascota,
  apiRegistrarPeso,
  apiCrearCita,
  apiCompletarCita,
  apiActualizarCita,
  apiActualizarSalud,
  apiAdjuntarHistorial,
  apiLeerAdjunto,
  apiEliminarAdjunto,
} from '@/services/api';
import type {
  AuthResponse,
  DatosApp,
  EstadoCargaDatos,
  Identificador,
  ObservacionSalud,
  AdjuntoSalud,
  RegistroCarnet,
  Tratamiento,
  EstadoToma,
  Cita,
  Mascota,
  Recordatorio,
  Usuario,
  EstadoMascota,
  TipoVisita,
} from '@/types';

// ---------------------------------------------------------------------------
// Utilidades locales: detección de errores de red y mensajes profesionales.
// ---------------------------------------------------------------------------

/**
 * Mensaje profesional y seguro cuando el servidor no está disponible. NO revela
 * credenciales ni detalles internos por seguridad.
 */
function reservarIdClinico(contador: { current: number }, registros: { id: number }[]): number {
  const siguiente = registros.reduce((id, registro) => Math.max(id, registro.id + 1), contador.current);
  contador.current = siguiente + 1;
  return siguiente;
}

function mensajeServidorNoDisponible(): string {
  return 'No se pudo conectar con el servidor. Asegúrate de haber iniciado la API local (server) e inténtalo de nuevo.';
}

// ---------------------------------------------------------------------------
// Forma del contexto (lo que consumen los hooks y las pantallas).
// ---------------------------------------------------------------------------

interface AuthContextValue {
  actualizarFotoMascota: (id: Identificador, imagen: string | null) => Promise<void>;
  completarCita: (id: Identificador) => Promise<void>;
  actualizarCita: (id: Identificador, datos: Partial<Pick<Cita, 'titulo' | 'fecha_hora' | 'tipo_visita'>>) => Promise<void>;
  cancelarCita: (id: Identificador) => Promise<void>;
  agregarObservacion: (mascotaId: Identificador, datos: Omit<ObservacionSalud, 'id'>) => Promise<void>;
  adjuntarHistorial: (mascotaId: Identificador, clave: string, adjuntos: AdjuntoSalud[]) => Promise<void>;
  leerAdjuntoHistorial: (mascotaId: Identificador, archivo: AdjuntoSalud) => Promise<string>;
  eliminarAdjuntoHistorial: (mascotaId: Identificador, clave: string, adjuntoId: Identificador) => Promise<void>;
  guardarCarnet: (mascotaId: Identificador, datos: Omit<RegistroCarnet, 'id'>, id?: number) => Promise<void>;
  tratamientos: Tratamiento[];
  agregarTratamiento: (datos: NuevoTratamiento) => Promise<void>;
  marcarToma: (tratamientoId: number, fecha: string, estado: EstadoToma, mascotaId?: Identificador) => Promise<void>;
  usuario: Usuario | null;
  token: string | null;
  conectado: boolean;
  modoDemo: boolean;
  estadoDatos: EstadoCargaDatos;
  hayCambiosLocales: boolean;
  reintentarGuardado: () => Promise<void>;
  mascotas: Mascota[];
  citas: Cita[];
  recordatorios: Recordatorio[];

  login: (correo: string, password: string) => Promise<void>;
  registro: (nombre: string, correo: string, password: string) => Promise<void>;
  logout: () => void;
  cargarDatos: () => Promise<void>;
  tacharRecordatorio: (id: Identificador, completado: boolean) => Promise<void>;
  guardarRecordatorio: (datos: Omit<Recordatorio, 'id' | 'completado'>, id?: Identificador) => Promise<void>;
  posponerRecordatorio: (id: Identificador, fecha: string) => Promise<void>;
  eliminarRecordatorio: (id: Identificador) => Promise<void>;
  /** Añade una mascota; con la API activa la persiste en la BD. */
  agregarMascota: (datos: Omit<Mascota, 'id'>) => Promise<Mascota>;
  agregarCita: (datos: { mascota_id: Identificador; motivo: string; fecha_hora: string; tipo_visita?: TipoVisita }) => Promise<void>;
  actualizarPesoMascota: (id: Identificador, peso: number | null) => Promise<void>;
  registrarPeso: (id: Identificador, peso: number, fecha: string) => Promise<void>;
  actualizarFichaSalud: (id: Identificador, datos: DatosFichaSalud) => Promise<void>;
  actualizarPerfil: (datos: Pick<Usuario, 'nombre' | 'correo' | 'imagen'>) => Promise<void>;
}

// Valor inicial por defecto del contexto (para TypeScript).
const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

// ============================================================================
// Proveedor del contexto. Envuelve la raíz de la aplicación.
// ============================================================================

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = React.useState<Usuario | null>(null);
  const [token, setToken] = React.useState<string | null>(null);
  const [conectado, setConectado] = React.useState<boolean>(false);

  // Datos de la app (vacíos hasta que se carguen).
  const [mascotas, setMascotas] = React.useState<Mascota[]>([]);
  const [citas, setCitas] = React.useState<Cita[]>([]);
  const [recordatorios, setRecordatorios] = React.useState<Recordatorio[]>([]);
  const [tratamientos, setTratamientos] = React.useState<Tratamiento[]>([]);

  const cambiosLocales = React.useRef<CambiosLocales>({
    mascotas: new Set(), citas: new Set(), recordatorios: new Set(),
  });
  const revisionVisible = React.useRef(0);
  const confirmaciones = React.useRef({
    mascotas: new Map<string, number>(), citas: new Map<string, number>(), recordatorios: new Map<string, number>(),
  });
  const eliminados = React.useRef(new Map<string, number>());
  const leerRevision = React.useCallback(() => revisionVisible.current, []);
  const confirmarCambio = React.useCallback((lista: keyof CambiosLocales, id: Identificador) => {
    confirmaciones.current[lista].set(String(id), ++revisionVisible.current);
  }, []);
  const [hayCambiosLocales, setHayCambiosLocales] = React.useState(false);
  const limpiarCambiosLocales = React.useCallback(() => {
    cambiosLocales.current.mascotas.clear();
    cambiosLocales.current.citas.clear();
    cambiosLocales.current.recordatorios.clear();
    Object.values(confirmaciones.current).forEach((lista) => lista.clear());
    eliminados.current.clear();
    setHayCambiosLocales(false);
  }, []);

  const aplicarDatos = React.useCallback((datos: DatosApp, revision = revisionVisible.current) => {
    const protegidos = (lista: keyof CambiosLocales) => {
      const ids = new Set(cambiosLocales.current[lista]);
      for (const [id, confirmada] of confirmaciones.current[lista]) {
        if (confirmada > revision) ids.add(id);
        else confirmaciones.current[lista].delete(id);
      }
      return ids;
    };
    const mascotasProtegidas = protegidos('mascotas');
    const citasProtegidas = protegidos('citas');
    const recordatoriosProtegidos = protegidos('recordatorios');
    const eliminadosRecientes = new Set<string>();
    for (const [id, confirmada] of eliminados.current) {
      if (confirmada > revision) eliminadosRecientes.add(id);
      else eliminados.current.delete(id);
    }
    setMascotas((prev) => {
      const anteriores = new Map(prev.map((m) => [m.id, m]));
      const recibidas = datos.mascotas.map((m) => {
        const anterior = anteriores.get(m.id);
        const fotos = new Map(anterior?.carnet?.map((r) => [r.id, r.comprobante]));
        return { ...m,
          ...(m.adjuntos_historial === undefined && anterior?.adjuntos_historial && { adjuntos_historial: anterior.adjuntos_historial }),
          ...(m.carnet && fotos.size && { carnet: m.carnet.map((r) => ({ ...r, comprobante: fotos.get(r.id) ?? r.comprobante ?? null })) }),
        };
      });
      return conservarCambiosLocales(prev, recibidas, mascotasProtegidas);
    });
    setCitas((prev) => conservarCambiosLocales(prev, datos.citas, citasProtegidas));
    setRecordatorios((prev) => conservarCambiosLocales(prev, datos.recordatorios.filter((r) => !eliminadosRecientes.has(String(r.id))), recordatoriosProtegidos));
    setTratamientos((prev) => [
      ...prev.filter((t) => mascotasProtegidas.has(String(t.mascota_id))),
      ...datos.mascotas.filter((m) => !mascotasProtegidas.has(String(m.id))).flatMap((m) => m.tratamientos_salud ?? []),
    ]);
  }, []);
  const { estadoDatos, cargarDatos, iniciarCarga, reiniciarCarga, reintentarGuardado, confirmarRecordatorio, actualizarTokenCarga } =
    useCargaDatos(aplicarDatos, leerRevision);
  const siguienteTratamiento = React.useRef(1);
  const versionSesion = React.useRef(0);
  const agregarTratamiento = React.useCallback(async (datos: NuevoTratamiento) => {
    if (!mascotas.some((m) => m.id === datos.mascota_id)) throw new Error('Selecciona una mascota registrada.');
    const id = reservarIdClinico(siguienteTratamiento, tratamientos);
    const tratamiento = crearTratamiento(datos, id);
    const anteriores = tratamientos.filter((t) => t.mascota_id === datos.mascota_id);
    const lista = [...anteriores, tratamiento];
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(datos.mascota_id)) {
      const mascota = await apiActualizarSalud(token, datos.mascota_id, { tratamientos_salud: lista }, {
        tratamientos_salud: anteriores,
      });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', datos.mascota_id);
      setMascotas((prev) => prev.map((m) => m.id === datos.mascota_id ? { ...m, tratamientos_salud: mascota.tratamientos_salud } : m));
      setTratamientos((prev) => [...prev.filter((t) => t.mascota_id !== datos.mascota_id), ...(mascota.tratamientos_salud ?? [])]);
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.mascotas.add(String(datos.mascota_id));
    setTratamientos((prev) => [...prev, tratamiento]);
  }, [mascotas, tratamientos, token, conectado, confirmarCambio]);
  const marcarToma = React.useCallback(async (id: number, fecha: string, estado: EstadoToma, mascotaId?: Identificador) => {
    const coincidencias = tratamientos.filter((t) => t.id === id && (mascotaId === undefined || t.mascota_id === mascotaId));
    if (coincidencias.length > 1) throw new Error('Hay tratamientos con identificadores duplicados.');
    const [tratamiento] = coincidencias;
    if (!tratamiento) throw new Error('Tratamiento no encontrado.');
    const ahora = Date.now();
    const actualizado = registrarToma(tratamiento, fecha, estado, ahora);
    const anteriores = tratamientos.filter((t) => t.mascota_id === tratamiento.mascota_id);
    const lista = anteriores.map((t) => t.id === id ? actualizado : t);
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(tratamiento.mascota_id)) {
      const mascota = await apiActualizarSalud(token, tratamiento.mascota_id, { tratamientos_salud: lista }, {
        tratamientos_salud: anteriores,
      });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', tratamiento.mascota_id);
      setMascotas((prev) => prev.map((m) => m.id === tratamiento.mascota_id ? { ...m, tratamientos_salud: mascota.tratamientos_salud } : m));
      setTratamientos((prev) => [...prev.filter((t) => t.mascota_id !== tratamiento.mascota_id), ...(mascota.tratamientos_salud ?? [])]);
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.mascotas.add(String(tratamiento.mascota_id));
    setTratamientos((prev) => prev.map((t) => t.id === id && t.mascota_id === tratamiento.mascota_id ? actualizado : t));
  }, [tratamientos, token, conectado, confirmarCambio]);

  // IDs negativos para que las mascotas locales no colisionen con PostgreSQL.
  const proximoId = React.useRef(-1);
  const proximaVisitaId = React.useRef(-1);
  const siguienteObservacion = React.useRef(1);
  const agregarObservacion = React.useCallback(async (mascotaId: Identificador, datos: Omit<ObservacionSalud, 'id'>) => {
    validarObservacion(datos);
    const mascota = mascotas.find((m) => m.id === mascotaId);
    if (!mascota) throw new Error('Mascota no encontrada.');
    const observacion = { ...datos, titulo: datos.titulo.trim(), descripcion: datos.descripcion.trim(), id: reservarIdClinico(siguienteObservacion, mascota.observaciones ?? []) };
    const lista = [...(mascota.observaciones ?? []), observacion];
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(mascotaId)) {
      const guardada = await apiActualizarSalud(token, mascotaId, { observaciones: lista }, { observaciones: mascota.observaciones ?? [] });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', mascotaId);
      setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, observaciones: guardada.observaciones } : m));
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.mascotas.add(String(mascotaId));
    setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, observaciones: [...(m.observaciones ?? []), observacion] } : m));
  }, [mascotas, token, conectado, confirmarCambio]);
  const adjuntarHistorial = React.useCallback(async (mascotaId: Identificador, clave: string, adjuntos: AdjuntoSalud[]) => {
    if (!mascotas.some((m) => m.id === mascotaId)) throw new Error('Mascota no encontrada.');
    const sesion = versionSesion.current;
    let guardados = adjuntos;
    if (token && conectado && esIdentificadorRemoto(mascotaId)) {
      guardados = await apiAdjuntarHistorial(token, mascotaId, clave, adjuntos);
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', mascotaId);
    } else {
      setHayCambiosLocales(true);
      cambiosLocales.current.mascotas.add(String(mascotaId));
    }
    setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, adjuntos_historial: {
      ...m.adjuntos_historial, [clave]: [...(m.adjuntos_historial?.[clave] ?? []), ...guardados],
    } } : m));
  }, [mascotas, token, conectado, confirmarCambio]);
  const leerAdjuntoHistorial = React.useCallback(async (mascotaId: Identificador, archivo: AdjuntoSalud) => {
    if (!mascotas.some((m) => m.id === mascotaId)) throw new Error('Mascota no encontrada.');
    if (!archivo.id) return archivo.uri;
    if (!token || !conectado) throw new Error('Inicia sesión para abrir el archivo.');
    const sesion = versionSesion.current;
    const uri = await apiLeerAdjunto(token, mascotaId, archivo);
    if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
    return uri;
  }, [mascotas, token, conectado]);
  const eliminarAdjuntoHistorial = React.useCallback(async (mascotaId: Identificador, clave: string, adjuntoId: Identificador) => {
    if (!token || !conectado) throw new Error('Inicia sesión para eliminar el archivo.');
    const sesion = versionSesion.current;
    await apiEliminarAdjunto(token, mascotaId, adjuntoId);
    if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
    confirmarCambio('mascotas', mascotaId);
    setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, adjuntos_historial: {
      ...m.adjuntos_historial, [clave]: (m.adjuntos_historial?.[clave] ?? []).filter((a) => String(a.id) !== String(adjuntoId)),
    } } : m));
  }, [token, conectado, confirmarCambio]);
  const completarCita = React.useCallback(async (id: Identificador) => {
    const cita = citas.find((c) => c.id === id);
    if (!cita || cita.estado === 'cancelado' || Date.parse(cita.fecha_hora) > Date.now()) throw new Error('La visita aún no puede marcarse como realizada.');
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(id)) {
      const confirmada = await apiCompletarCita(token, id);
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('citas', id);
      setCitas((prev) => prev.map((c) => c.id === id ? { ...c, ...confirmada.cita } : c));
      if (confirmada.recordatorio) {
        confirmarCambio('recordatorios', confirmada.recordatorio.id);
        setRecordatorios((prev) => prev.map((r) => r.id === confirmada.recordatorio!.id
          ? { ...r, ...confirmada.recordatorio } : r));
        await confirmarRecordatorio(confirmada.recordatorio);
      }
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.citas.add(String(id));
    cambiosLocales.current.mascotas.add(String(cita.mascota_id));
    recordatorios.filter((r) => r.cita_id === id).forEach((r) => {
      cambiosLocales.current.recordatorios.add(String(r.id));
      recordatoriosLocales.current.add(r.id);
    });
    setCitas((prev) => prev.map((c) => c.id === id ? { ...c, estado: 'completado' } : c));
    setRecordatorios((prev) => prev.map((r) => r.cita_id === id ? { ...r, completado: true } : r));
  }, [citas, recordatorios, token, conectado, confirmarRecordatorio, confirmarCambio]);
  const actualizarCita = React.useCallback(async (id: Identificador, datos: Partial<Pick<Cita, 'titulo' | 'fecha_hora' | 'estado' | 'tipo_visita'>>) => {
    const cita = citas.find((c) => c.id === id);
    if (!cita || cita.estado === 'cancelado' || cita.estado === 'completado') throw new Error('La cita ya no se puede editar.');
    if (datos.tipo_visita !== undefined && !esTipoVisita(datos.tipo_visita)) throw new Error('Selecciona un tipo de visita válido.');
    const titulo = datos.titulo?.trim();
    if (titulo !== undefined && (!titulo || titulo.length > 200)) throw new Error('Escribe un motivo de hasta 200 caracteres.');
    if (datos.fecha_hora !== undefined && (!Number.isFinite(Date.parse(datos.fecha_hora)) || Date.parse(datos.fecha_hora) <= Date.now())) {
      throw new Error('Selecciona una fecha y hora futuras.');
    }
    const cambios = { ...datos, ...(titulo === undefined ? {} : { titulo }) };
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(id)) {
      const confirmada = await apiActualizarCita(token, id, cambios);
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('citas', id);
      setCitas((prev) => prev.map((c) => c.id === id ? { ...c, ...confirmada.cita } : c));
      if (confirmada.recordatorio) {
        confirmarCambio('recordatorios', confirmada.recordatorio.id);
        setRecordatorios((prev) => prev.map((r) => r.id === confirmada.recordatorio!.id
          ? { ...r, ...confirmada.recordatorio } : r));
        await confirmarRecordatorio(confirmada.recordatorio);
      }
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.citas.add(String(id));
    const aviso = recordatorios.find((r) => r.cita_id === id);
    if (aviso) {
      cambiosLocales.current.recordatorios.add(String(aviso.id));
      recordatoriosLocales.current.add(aviso.id);
    }
    setCitas((prev) => prev.map((c) => c.id === id ? { ...c, ...cambios } : c));
    setRecordatorios((prev) => prev.map((r) => r.cita_id === id ? {
      ...r,
      ...(titulo === undefined ? {} : { descripcion: titulo }),
      ...(cambios.fecha_hora === undefined ? {} : { vence_en: cambios.fecha_hora }),
      ...(cambios.estado === 'cancelado' ? { completado: true } : {}),
    } : r));
  }, [citas, recordatorios, token, conectado, confirmarRecordatorio, confirmarCambio]);
  const cancelarCita = React.useCallback(async (id: Identificador) => {
    await actualizarCita(id, { estado: 'cancelado' });
  }, [actualizarCita]);
  const siguienteCarnet = React.useRef(1);
  const guardarCarnet = React.useCallback(async (mascotaId: Identificador, datos: Omit<RegistroCarnet, 'id'>, id?: number) => {
    const error = validarCarnet(datos);
    if (error) throw new Error(error);
    const mascota = mascotas.find((m) => m.id === mascotaId);
    if (!mascota) throw new Error('Mascota no encontrada.');
    const coincidencias = mascota.carnet?.filter((r) => r.id === id) ?? [];
    if (id !== undefined && coincidencias.length !== 1) throw new Error('El registro falta o tiene un identificador duplicado.');
    if (datos.cita_id !== undefined) {
      const visita = citas.find((cita) => cita.id === datos.cita_id && cita.mascota_id === mascotaId);
      const tipo = datos.tipo === 'vacuna' ? 'vacunacion' : 'desparasitacion';
      if (!datos.fecha_aplicacion || visita?.estado !== 'completado' || visita.tipo_visita !== tipo) {
        throw new Error('Selecciona una aplicación del mismo tipo que la visita realizada.');
      }
      if (mascota.carnet?.some((r) => r.id !== id && r.cita_id === datos.cita_id)) {
        throw new Error('La aplicación de esta visita ya está registrada.');
      }
    }
    if (datos.anterior_id !== undefined && !mascota.carnet?.some((r) => r.id === datos.anterior_id)) throw new Error('Aplicación anterior no encontrada.');
    if (datos.anterior_id !== undefined) {
      const anterior = mascota.carnet!.find((r) => r.id === datos.anterior_id)!;
      if (!datos.fecha_aplicacion || !anterior.fecha_aplicacion || datos.anterior_id === id ||
          interpretarFechaVisita(datos.fecha_aplicacion, '00:00')! <= interpretarFechaVisita(anterior.fecha_aplicacion, '00:00')!) {
        throw new Error('La nueva aplicación debe ser posterior a la anterior.');
      }
      if (mascota.carnet!.some((r) => r.id !== id && r.anterior_id === datos.anterior_id)) throw new Error('La siguiente aplicación ya está registrada.');
    }
    const siguiente = mascota.carnet?.find((r) => id !== undefined && r.anterior_id === id);
    if (siguiente && (!datos.fecha_aplicacion || interpretarFechaVisita(datos.fecha_aplicacion, '00:00')! >= interpretarFechaVisita(siguiente.fecha_aplicacion!, '00:00')!)) {
      throw new Error('Conserva una fecha anterior a la siguiente aplicación registrada.');
    }
    const registro = { ...datos, nombre: datos.nombre.trim(), id: id ?? reservarIdClinico(siguienteCarnet, mascota.carnet ?? []) };
    const lista = id === undefined ? [...(mascota.carnet ?? []), registro] : (mascota.carnet ?? []).map((r) => r.id === id ? registro : r);
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(mascotaId)) {
      const guardada = await apiActualizarSalud(token, mascotaId, { carnet: lista }, { carnet: mascota.carnet ?? [] });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', mascotaId);
      const comprobantes = new Map(lista.map((r) => [r.id, r.comprobante]));
      const carnet = (guardada.carnet ?? []).map((r) => ({ ...r, comprobante: comprobantes.get(r.id) ?? null }));
      setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, carnet } : m));
      return;
    }
    setHayCambiosLocales(true);
    cambiosLocales.current.mascotas.add(String(mascotaId));
    setMascotas((prev) => prev.map((m) => m.id === mascotaId ? { ...m, carnet: id === undefined
      ? [...(m.carnet ?? []), registro] : (m.carnet ?? []).map((r) => r.id === id ? registro : r) } : m));
  }, [mascotas, citas, token, conectado, confirmarCambio]);
  const registrarPeso = React.useCallback(async (id: Identificador, peso: number, fecha: string) => {
    if (!mascotas.some((m) => m.id === id)) throw new Error('Mascota no encontrada.');
    const registro = crearRegistroPeso(peso, fecha);
    const sesion = versionSesion.current;
    const guardada = token && conectado ? await apiRegistrarPeso(token, id, registro) : null;
    if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
    if (guardada) confirmarCambio('mascotas', id);
    else { setHayCambiosLocales(true); cambiosLocales.current.mascotas.add(String(id)); }
    setMascotas((prev) => prev.map((m) => m.id === id
      ? guardada ? { ...m, peso: guardada.peso, registros_peso: guardada.registros_peso } : aplicarRegistroPeso(m, registro) : m));
  }, [mascotas, token, conectado, confirmarCambio]);
  const actualizarFichaSalud = React.useCallback(async (id: Identificador, datos: DatosFichaSalud) => {
    const error = validarFichaSalud(datos);
    if (error) throw new Error(error);
    const actual = mascotas.find((m) => m.id === id);
    if (!actual) throw new Error('Mascota no encontrada.');
    const sesion = versionSesion.current;
    const cambios = { ...datos, edad: datos.edad.trim(), alergias: datos.alergias.trim(), condiciones: datos.condiciones.trim() };
    const payload: Partial<typeof cambios> = { ...cambios };
    if (datos.peso === (actual.peso ?? null)) delete payload.peso;
    const guardada = token && conectado ? await apiActualizarMascota(token, id, payload) : null;
    if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
    if (guardada) confirmarCambio('mascotas', id);
    else { setHayCambiosLocales(true); cambiosLocales.current.mascotas.add(String(id)); }
    setMascotas((prev) => prev.map((m) => {
      if (m.id !== id) return m;
      if (guardada) return { ...m, ...cambios, peso: guardada.peso, registros_peso: guardada.registros_peso };
      const nueva = { ...m, ...cambios };
      return datos.peso !== null && datos.peso !== actual.peso
        ? aplicarRegistroPeso(nueva, crearRegistroPeso(datos.peso, fechaPesoHoy())) : nueva;
    }));
  }, [mascotas, token, conectado, confirmarCambio]);
  const recordatoriosLocales = React.useRef(new Set<Identificador>());
  const guardandoRecordatorios = React.useRef(new Set<Identificador>());
  const autenticacionActual = React.useRef<AbortController | null>(null);

  React.useEffect(() => () => {
    versionSesion.current++;
    autenticacionActual.current?.abort();
  }, []);

  const guardarRecordatorio = React.useCallback(async (datos: Omit<Recordatorio, 'id' | 'completado'>, id?: Identificador) => {
    if (!datos.titulo.trim() || datos.titulo.trim().length > 200) throw new Error('Escribe un título de hasta 200 caracteres.');
    if ((datos.descripcion?.trim().length ?? 0) > 300) throw new Error('La descripción admite hasta 300 caracteres.');
    const fecha = fechaRecordatorio(datos.vence_en);
    if (!fecha || fecha.getTime() <= Date.now()) throw new Error('Elige una fecha y hora futuras.');
    const mascota = mascotas.find((m) => m.id === datos.mascota_id);
    if (datos.mascota_id !== null && !mascota) throw new Error('Selecciona una mascota registrada.');
    const cambios = {
      titulo: datos.titulo.trim(), descripcion: datos.descripcion?.trim() || null,
      mascota_id: datos.mascota_id, tipo: datos.tipo, vence_en: fecha.toISOString(),
      repeticion: datos.repeticion ?? 'ninguna', dia_repeticion: fecha.getDate(),
    };
    const sesion = versionSesion.current;
    if (token && conectado) {
      const confirmada = id === undefined
        ? await apiCrearRecordatorio(token, cambios)
        : await apiActualizarRecordatorio(token, id, cambios);
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('recordatorios', confirmada.id);
      const conNombre = { ...confirmada, mascota_nombre: mascota?.nombre };
      setRecordatorios((prev) => id === undefined
        ? [...prev, conNombre] : prev.map((r) => r.id === id ? { ...r, ...conNombre } : r));
      return;
    }
    const clave = id ?? proximaVisitaId.current--;
    recordatoriosLocales.current.add(clave);
    setHayCambiosLocales(true);
    cambiosLocales.current.recordatorios.add(String(clave));
    if (mascota) cambiosLocales.current.mascotas.add(String(mascota.id));
    setRecordatorios((prev) => id === undefined
      ? [...prev, { ...datos, ...cambios, mascota_nombre: mascota?.nombre, id: clave, completado: false }]
      : prev.map((r) => r.id === id ? { ...r, ...cambios, mascota_nombre: mascota?.nombre } : r));
  }, [mascotas, token, conectado, confirmarCambio]);

  const posponerRecordatorio = React.useCallback(async (id: Identificador, fecha: string) => {
    const nuevaFecha = fechaRecordatorio(fecha);
    if (!nuevaFecha || nuevaFecha.getTime() <= Date.now()) throw new Error('Elige una fecha y hora futuras.');
    const recordatorio = recordatorios.find((r) => r.id === id);
    if (!recordatorio || recordatorio.completado) throw new Error('Recordatorio no encontrado o ya completado.');
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(id) && !recordatoriosLocales.current.has(id)) {
      const confirmado = await apiActualizarRecordatorio(token, id, { vence_en: nuevaFecha.toISOString() });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('recordatorios', id);
      setRecordatorios((prev) => prev.map((r) => r.id === id ? { ...r, ...confirmado } : r));
      return;
    }
    recordatoriosLocales.current.add(id);
    setHayCambiosLocales(true);
    cambiosLocales.current.recordatorios.add(String(id));
    if (recordatorio.mascota_id != null) cambiosLocales.current.mascotas.add(String(recordatorio.mascota_id));
    setRecordatorios((prev) => prev.map((r) => r.id === id ? { ...r, vence_en: nuevaFecha.toISOString(), dia_repeticion: nuevaFecha.getDate() } : r));
  }, [recordatorios, token, conectado, confirmarCambio]);

  const eliminarRecordatorio = React.useCallback(async (id: Identificador) => {
    const recordatorio = recordatorios.find((r) => r.id === id);
    if (!recordatorio) throw new Error('Recordatorio no encontrado.');
    if (recordatorio.cita_id != null) throw new Error('El recordatorio asociado a una cita se elimina al eliminar la cita.');
    const sesion = versionSesion.current;
    if (token && conectado && esIdentificadorRemoto(id) && !recordatoriosLocales.current.has(id)) {
      await apiEliminarRecordatorio(token, id);
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      eliminados.current.set(String(id), ++revisionVisible.current);
    } else {
      recordatoriosLocales.current.add(id);
      setHayCambiosLocales(true);
      cambiosLocales.current.recordatorios.add(String(id));
    }
    setRecordatorios((prev) => prev.filter((r) => r.id !== id));
  }, [recordatorios, token, conectado]);

  // Las visitas creadas: persisten en BD si la API está activa.
  const agregarCita = React.useCallback(async (datos: { mascota_id: Identificador; motivo: string; fecha_hora: string; tipo_visita?: TipoVisita }) => {
    const mascota = mascotas.find((m) => m.id === datos.mascota_id);
    if (!mascota) throw new Error('Selecciona una mascota registrada.');
    const fecha = new Date(datos.fecha_hora);
    const tipoVisita = datos.tipo_visita ?? 'otro';
    if (!esTipoVisita(tipoVisita)) throw new Error('Selecciona un tipo de visita válido.');
    const detalle = datos.motivo.trim();
    if ((!detalle && tipoVisita === 'otro') || detalle.length > 200) throw new Error('Escribe un motivo de hasta 200 caracteres.');
    const motivo = detalle || etiquetaTipoVisita(tipoVisita);
    if (!Number.isFinite(fecha.getTime()) || fecha.getTime() <= Date.now()) {
      throw new Error('Selecciona una fecha y hora futuras.');
    }

    const sesion = versionSesion.current;
    if (token && conectado) {
      const programada = await apiCrearCita(token, {
        titulo: motivo,
        tipo_visita: tipoVisita,
        mascota_id: mascota.id,
        fecha_hora: fecha.toISOString(),
        doctor: null,
        clinica: null,
        estado: 'programado',
      });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('citas', programada.cita.id);
      confirmarCambio('recordatorios', programada.recordatorio.id);
      setCitas((prev) => [...prev, { ...programada.cita, mascota_nombre: mascota.nombre }]);
      setRecordatorios((prev) => [...prev, { ...programada.recordatorio, mascota_nombre: mascota.nombre }]);
      return;
    }

    const id = proximaVisitaId.current--;
    setHayCambiosLocales(true);
    cambiosLocales.current.citas.add(String(id));
    cambiosLocales.current.recordatorios.add(String(id));
    recordatoriosLocales.current.add(id);
    setCitas((prev) => [...prev, {
      id, mascota_id: mascota.id, mascota_nombre: mascota.nombre,
      titulo: motivo, tipo_visita: tipoVisita, fecha_hora: fecha.toISOString(),
      doctor: null, clinica: null, estado: 'programado',
    }]);
    setRecordatorios((prev) => [...prev, {
      id, mascota_id: mascota.id, mascota_nombre: mascota.nombre,
      titulo: 'Visita veterinaria', descripcion: motivo, tipo: 'cita',
      cita_id: id,
      vence_en: fecha.toISOString(), completado: false,
    }]);
  }, [mascotas, token, conectado, confirmarCambio]);

  const actualizarPesoMascota = React.useCallback(async (id: Identificador, peso: number | null) => {
    if (peso === null) throw new Error('Ingresa el peso en kg.');
    await registrarPeso(id, peso, fechaPesoHoy());
  }, [registrarPeso]);

  const actualizarFotoMascota = React.useCallback(async (id: Identificador, imagen: string | null) => {
    if (!mascotas.some((m) => m.id === id)) throw new Error('Mascota no encontrada.');
    const sesion = versionSesion.current;
    const guardada = token && conectado ? await apiActualizarMascota(token, id, { imagen }) : null;
    if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
    if (guardada) confirmarCambio('mascotas', id);
    else { setHayCambiosLocales(true); cambiosLocales.current.mascotas.add(String(id)); }
    setMascotas((prev) => prev.map((m) => m.id === id ? { ...m, imagen: guardada ? guardada.imagen : imagen } : m));
  }, [mascotas, token, conectado, confirmarCambio]);

  const actualizarPerfil = React.useCallback(async (datos: Pick<Usuario, 'nombre' | 'correo' | 'imagen'>) => {
    const nombre = datos.nombre.normalize('NFC').trim();
    const correo = datos.correo.trim().toLowerCase();
    const sesion = versionSesion.current;
    if (token && conectado) {
      const respuesta = await apiActualizarPerfil(token, { nombre, correo, imagen: datos.imagen });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      setUsuario(respuesta.usuario);
      setToken(respuesta.token);
      actualizarTokenCarga?.(respuesta.token);
      return;
    }
    setHayCambiosLocales(true);
    setUsuario((actual) => actual ? {
      ...actual,
      nombre, correo, ...(datos.imagen === undefined ? {} : { imagen: datos.imagen }),
    } : actual);
  }, [token, conectado, actualizarTokenCarga]);

  const agregarMascota = React.useCallback(async (datos: Omit<Mascota, 'id'>): Promise<Mascota> => {
    const sesion = versionSesion.current;
    if (token && conectado) {
      const creada = await apiCrearMascota(token, {
        peso: datos.peso ?? null,
        nacimiento: datos.nacimiento ?? null,
        sexo: datos.sexo ?? 'desconocido',
        alergias: datos.alergias ?? '',
        condiciones: datos.condiciones ?? '',
        nombre: datos.nombre.trim(),
        raza: datos.raza.trim(),
        especie: datos.especie.trim(),
        edad: datos.edad.trim(),
        estado: (datos.estado ?? 'saludable') as EstadoMascota,
        imagen: datos.imagen ?? null,
      });
      if (sesion !== versionSesion.current) throw new Error('La sesión ha cambiado.');
      confirmarCambio('mascotas', creada.id);
      setMascotas((prev) => [creada, ...prev]);
      return creada;
    }
    const base: Mascota = { ...datos, id: proximoId.current-- };
    const nueva = datos.peso != null ? aplicarRegistroPeso(base, crearRegistroPeso(datos.peso, fechaPesoHoy())) : base;
    setHayCambiosLocales(true);
    cambiosLocales.current.mascotas.add(String(nueva.id));
    setMascotas((prev) => [nueva, ...prev]);
    return nueva;
  }, [token, conectado, confirmarCambio]);

  /** La autenticación habilita la sesión; la consulta tiene sus propios estados. */
  const aplicarSesion = React.useCallback((respuesta: AuthResponse, datosDemo?: DatosApp) => {
    setUsuario(respuesta.usuario);
    setToken(respuesta.token);
    setConectado(!datosDemo);
    setMascotas([]);
    setCitas([]);
    setRecordatorios([]);
    setTratamientos([]);
    recordatoriosLocales.current.clear();
    guardandoRecordatorios.current.clear();
    limpiarCambiosLocales();
    iniciarCarga(respuesta.token, respuesta.usuario.id, datosDemo);
  }, [iniciarCarga, limpiarCambiosLocales]);

  const autenticar = React.useCallback(async (
    solicitar: (signal: AbortSignal) => Promise<AuthResponse>,
    permitirDemo = false,
  ) => {
    const version = ++versionSesion.current;
    autenticacionActual.current?.abort();
    const controller = new AbortController();
    autenticacionActual.current = controller;

    try {
      const respuesta = await solicitar(controller.signal);
      if (version !== versionSesion.current || controller.signal.aborted) return;
      aplicarSesion(respuesta);
    } catch (error) {
      if (version !== versionSesion.current || controller.signal.aborted) return;
      if (esErrorDeRed(error)) {
        if (permitirDemo) {
          aplicarSesion({ usuario: mockData.usuario, token: 'token-demo' }, mockData);
          return;
        }
        throw new Error(mensajeServidorNoDisponible());
      }
      throw error;
    } finally {
      if (version === versionSesion.current) autenticacionActual.current = null;
    }
  }, [aplicarSesion]);

  const login = React.useCallback((correo: string, password: string) =>
    autenticar((signal) => apiLogin(correo, password, signal),
      correo.trim().toLowerCase() === MOCK_EMAIL && password === MOCK_PASSWORD),
  [autenticar]);

  const registro = React.useCallback((nombre: string, correo: string, password: string) =>
    autenticar((signal) => apiRegistro(nombre, correo, password, signal)),
  [autenticar]);

  // -------------------------------------------------------------------------
  // TACHAR recordatorio (checkbox) - sincroniza con la API o con estado local.
  // -------------------------------------------------------------------------
  const tacharRecordatorio = React.useCallback(
    async (id: Identificador, completado: boolean) => {
      if (guardandoRecordatorios.current.has(id)) throw new Error('Este recordatorio se está guardando.');
      guardandoRecordatorios.current.add(id);
      const sesion = versionSesion.current;
      try {
        let confirmado: Recordatorio | undefined;
        if (token && conectado && esIdentificadorRemoto(id) && !recordatoriosLocales.current.has(id)) {
          confirmado = await apiTacharRecordatorio(token, id, completado);
        }
        if (sesion !== versionSesion.current) return;
        if (!confirmado) {
          recordatoriosLocales.current.add(id);
          setHayCambiosLocales(true);
          cambiosLocales.current.recordatorios.add(String(id));
          const recordatorio = recordatorios.find((r) => r.id === id);
          if (recordatorio?.mascota_id != null) cambiosLocales.current.mascotas.add(String(recordatorio.mascota_id));
        }
        const ahora = Date.now();
        setRecordatorios((prev) => prev.map((r) => r.id === id
          ? confirmado ? { ...r, ...confirmado } : completarRecordatorio(r, completado, ahora) : r));
        if (confirmado) {
          confirmarCambio('recordatorios', id);
          await confirmarRecordatorio(confirmado);
        }
      } catch {
        throw new Error('No se pudo guardar el recordatorio. Conservamos su estado anterior. Vuelve a intentarlo.');
      } finally {
        if (sesion === versionSesion.current) guardandoRecordatorios.current.delete(id);
      }
    },
    [token, conectado, recordatorios, confirmarRecordatorio, confirmarCambio]
  );

  // Cierra la sesión y limpia todos los datos de la app.
  const logout = React.useCallback(() => {
    versionSesion.current++;
    autenticacionActual.current?.abort();
    autenticacionActual.current = null;
    reiniciarCarga();
    limpiarCambiosLocales();
    guardandoRecordatorios.current.clear();
    setTratamientos([]);
    setUsuario(null);
    setToken(null);
    setConectado(false);
    setMascotas([]);
    setCitas([]);
    setRecordatorios([]);
    recordatoriosLocales.current.clear();
  }, [reiniciarCarga, limpiarCambiosLocales]);

  // ==========================================================================
  // Valor expuesto por el contexto.
  // ==========================================================================
  const value: AuthContextValue = {
    actualizarFotoMascota,
    completarCita,
    actualizarCita,
    cancelarCita,
    agregarObservacion,
    adjuntarHistorial,
    leerAdjuntoHistorial,
    eliminarAdjuntoHistorial,
    guardarCarnet,
    tratamientos,
    agregarTratamiento,
    marcarToma,
    usuario,
    token,
    conectado,
    modoDemo: token === 'token-demo',
    estadoDatos,
    reintentarGuardado,
    hayCambiosLocales,
    mascotas,
    citas,
    recordatorios,
    login,
    registro,
    logout,
    cargarDatos,
    tacharRecordatorio,
    guardarRecordatorio,
    posponerRecordatorio,
    eliminarRecordatorio,
    agregarMascota,
    agregarCita,
    actualizarPesoMascota,
    registrarPeso,
    actualizarFichaSalud,
    actualizarPerfil,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ============================================================================
// Hook para consumir el contexto desde cualquier componente.
// ============================================================================

export function useAuth(): AuthContextValue {
  const contexto = React.useContext(AuthContext);
  if (!contexto) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  }
  return contexto;
}
