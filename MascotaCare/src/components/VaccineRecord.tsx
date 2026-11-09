import { useAppColors } from '@/context/AppearanceContext';
import type { AppPalette } from '@/constants/theme';
import { useRef, useState } from 'react';
import { useFormularioSalud } from '@/context/HealthEditContext';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PhotoField from './PhotoField';
import type { Cita, Identificador, Mascota, RegistroCarnet } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useAhora } from '@/hooks/use-ahora';
import { estadoProximo, pendientesCarnet } from '@/utils/carnet';
import { citasVacunacionPendientes, interpretarFechaVisita } from '@/utils/citas';
import { fechaPesoHoy } from '@/utils/peso';
import { etiquetaTipoVisita } from '@/utils/tipos-visita';
import Badge from './Badge';
import FormInput from './FormInput';

type VisitaAplicacion = Cita & { tipo_visita: 'vacunacion' | 'desparasitacion' };
type Edicion = { datos?: RegistroCarnet; aplicar?: boolean; anterior?: RegistroCarnet;
  tipoInicial?: RegistroCarnet['tipo']; fechaInicial?: string; visitaOrigen?: { id: Identificador; titulo: string } };
const tipoLabel = (r: RegistroCarnet) => r.tipo === 'vacuna' ? 'Vacuna' : 'Desparasitación';

function esVisitaAplicacion(cita: Cita, mascotaId: Identificador): cita is VisitaAplicacion {
  return cita.mascota_id === mascotaId && cita.estado === 'completado' &&
    (cita.tipo_visita === 'vacunacion' || cita.tipo_visita === 'desparasitacion') &&
    Number.isFinite(Date.parse(cita.fecha_hora)) && Date.parse(cita.fecha_hora) <= Date.now();
}

function edicionDesdeVisita(cita: VisitaAplicacion): Edicion {
  return { aplicar: true, tipoInicial: cita.tipo_visita === 'vacunacion' ? 'vacuna' : 'desparasitacion',
    fechaInicial: fechaPesoHoy(new Date(cita.fecha_hora)), visitaOrigen: { id: cita.id, titulo: cita.titulo } };
}

export default function VaccineRecord({ mascota, citaId }: { mascota: Mascota; citaId?: string }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  const { citas } = useAuth();
  const citasVacunacion = citasVacunacionPendientes(citas, mascota.id);
  const visitasRealizadas = citas.filter((cita): cita is VisitaAplicacion => esVisitaAplicacion(cita, mascota.id))
    .sort((a, b) => Date.parse(b.fecha_hora) - Date.parse(a.fecha_hora));
  const registros = mascota.carnet ?? [];
  const visitasConAplicacion = new Set(registros.filter((r) => r.fecha_aplicacion).map((r) => String(r.cita_id)));
  const visitaRegistrada = citaId !== undefined && visitasConAplicacion.has(citaId);
  const visitaOrigen = visitasRealizadas.find((cita) => String(cita.id) === citaId && !visitaRegistrada);
  const ahora = useAhora();
  // La ruta remonta el componente al cambiar de cita. No se abre otra vez al guardar o actualizar los datos.
  const [editor, setEditor] = useState<Edicion | null>(() => visitaOrigen ? edicionDesdeVisita(visitaOrigen) : null);
  const [foto, setFoto] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const pendientes = pendientesCarnet(registros);
  const aplicados = registros.filter((r) => r.fecha_aplicacion).sort((a, b) =>
    interpretarFechaVisita(b.fecha_aplicacion!, '00:00')!.getTime() - interpretarFechaVisita(a.fecha_aplicacion!, '00:00')!.getTime());
  return <View style={styles.section}>
    <Text style={styles.title}>Carnet de vacunas y desparasitación</Text>
    {visitaRegistrada && <Text style={styles.text}>La aplicación de esta visita ya está registrada.</Text>}
    {citaId && !visitaRegistrada && !visitaOrigen && <Text style={styles.text}>No se pudo preparar el registro desde esa visita. Debe ser una vacunación o desparasitación realizada de {mascota.nombre}. Puedes añadir un registro manual.</Text>}
    {editor ? <Formulario mascotaId={mascota.id} edicion={editor} pendientes={pendientes} cerrar={(guardado) => { setEditor(null); setMensaje(guardado ? 'Carnet guardado.' : ''); }} /> : <>
      <Boton label="Añadir registro" onPress={() => { setMensaje(''); setEditor({}); }} />
      {!!mensaje && <Text accessibilityRole="alert" style={styles.text}>{mensaje}</Text>}
      {citasVacunacion.length > 0 && <>
        <Text style={styles.label}>Citas de vacunación</Text>
        {citasVacunacion.map((cita) => {
          const fecha = new Date(cita.fecha_hora);
          const vencida = fecha.getTime() < ahora;
          const hora = fecha.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
          return <View key={cita.id} style={styles.card}>
            <Badge label={vencida ? 'Vencida' : 'Programada'} tone={vencida ? 'danger' : 'info'} />
            <Text style={styles.label}>{cita.titulo}</Text>
            <Text style={styles.text}>{fechaPesoHoy(fecha)} · {hora}</Text>
          </View>;
        })}
      </>}
      {visitasRealizadas.length > 0 && <View style={styles.card}>
        <Text style={styles.label}>Visitas realizadas</Text>
        <Text style={styles.text}>Puedes completar el carnet desde una visita de vacunación o desparasitación. Revisa el historial para evitar registrar la misma aplicación dos veces.</Text>
        {(visitaOrigen ? [visitaOrigen, ...visitasRealizadas.filter((cita) => cita.id !== visitaOrigen.id)] : visitasRealizadas).slice(0, 5).map((cita) => <View key={cita.id} style={styles.completedVisit}>
          <Text style={styles.label}>{etiquetaTipoVisita(cita.tipo_visita)} · {fechaPesoHoy(new Date(cita.fecha_hora))}</Text>
          <Text style={styles.text}>{cita.titulo}</Text>
          {visitasConAplicacion.has(String(cita.id)) ? <Badge label="Aplicación registrada" tone="success" /> :
          <Boton label="Registrar aplicación de esta visita" accessibilityLabel={`Registrar aplicación de ${cita.titulo}, ${fechaPesoHoy(new Date(cita.fecha_hora))}`}
            onPress={() => { setMensaje(''); setEditor(edicionDesdeVisita(cita)); }} />}
        </View>)}
      </View>}
      <Text style={styles.label}>Próximas aplicaciones</Text>
      {!pendientes.length && <Text style={styles.text}>No hay próximas fechas registradas en el carnet.</Text>}
      {pendientes.map((r) => {
        const estado = estadoProximo(r.proxima_fecha!, new Date(ahora));
        return <View key={r.id} style={styles.card}>
          <Badge label={estado} tone={estado === 'Vencido' ? 'danger' : 'info'} />
          <Text style={styles.label}>{r.nombre}</Text>
          <Text style={styles.text}>{tipoLabel(r)} · {r.proxima_fecha}</Text>
          {!r.fecha_aplicacion && r.comprobante && <Boton label="Ver comprobante" onPress={() => setFoto(r.comprobante)} />}
          <Boton label="Registrar aplicación" onPress={() => setEditor(r.fecha_aplicacion ? { anterior: r, aplicar: true } : { datos: r, aplicar: true })} />
          <Boton label="Editar registro" onPress={() => setEditor({ datos: r })} />
        </View>;
      })}
      <Text style={styles.label}>Historial de aplicaciones</Text>
      {!aplicados.length && <Text style={styles.text}>Aún no hay aplicaciones registradas.</Text>}
      {aplicados.map((r) => <View key={r.id} style={styles.card}>
        <Badge label="Aplicado" tone="success" />
        <Text style={styles.label}>{r.nombre}</Text>
        <Text style={styles.text}>{tipoLabel(r)} · Aplicación: {r.fecha_aplicacion}</Text>
        <Text style={styles.text}>Próxima fecha indicada: {r.proxima_fecha ?? 'Sin registrar'}</Text>
        {r.comprobante ? <Pressable accessibilityRole="button" accessibilityLabel={`Ampliar comprobante de ${r.nombre}`} onPress={() => setFoto(r.comprobante)}>
          <Image source={{ uri: r.comprobante }} style={styles.preview} resizeMode="contain" />
          <Text style={styles.link}>Ver comprobante</Text>
        </Pressable> : <Text style={styles.text}>Sin comprobante adjunto</Text>}
        <Boton label="Editar registro" onPress={() => setEditor({ datos: r })} />
      </View>)}
    </>}
    <Modal visible={foto !== null} animationType="fade" onRequestClose={() => setFoto(null)}>
      <SafeAreaView style={styles.modal}>
        <Boton label="Cerrar comprobante" onPress={() => setFoto(null)} />
        {!!foto && <Image source={{ uri: foto }} style={styles.fullImage} resizeMode="contain" accessibilityLabel="Foto del comprobante" />}
      </SafeAreaView>
    </Modal>
  </View>;
}

function Formulario({ mascotaId, edicion, pendientes, cerrar }: { mascotaId: Identificador; edicion: Edicion; pendientes: RegistroCarnet[]; cerrar: (guardado: boolean) => void }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  const { guardarCarnet } = useAuth();
  const datos = edicion.datos;
  const [tipo, setTipo] = useState<RegistroCarnet['tipo']>(datos?.tipo ?? edicion.anterior?.tipo ?? edicion.tipoInicial ?? 'vacuna');
  const [pendienteId, setPendienteId] = useState<number>();
  const compatibles = edicion.visitaOrigen ? pendientes.filter((r) => r.tipo === tipo) : [];
  const pendiente = compatibles.find((r) => r.id === pendienteId);
  const [nombre, setNombre] = useState(datos?.nombre ?? edicion.anterior?.nombre ?? '');
  const [aplicado, setAplicado] = useState(edicion.aplicar || !!datos?.fecha_aplicacion || !datos);
  const [fecha, setFecha] = useState(datos?.fecha_aplicacion ?? edicion.fechaInicial ?? fechaPesoHoy());
  const [proxima, setProxima] = useState(edicion.aplicar ? '' : datos?.proxima_fecha ?? '');
  const [foto, setFoto] = useState<string | null>(datos?.comprobante ?? null);
  const [error, setError] = useState('');
  const [seleccionando, setSeleccionando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const bloqueo = useRef(false);
  const [inicial] = useState(() => JSON.stringify({ tipo, nombre, aplicado, fecha, proxima, foto, pendienteId }));
  const { descartar } = useFormularioSalud(JSON.stringify({ tipo, nombre, aplicado, fecha, proxima, foto, pendienteId }) !== inicial, seleccionando || guardando);
  const guardar = async () => {
    if (bloqueo.current || seleccionando) return;
    bloqueo.current = true; setGuardando(true); setError('');
    try {
      if (pendienteId !== undefined && !pendiente) throw new Error('El pendiente seleccionado cambió. Vuelve a elegirlo.');
      await guardarCarnet(mascotaId, { tipo, nombre, fecha_aplicacion: aplicado ? fecha.trim() : null,
        proxima_fecha: proxima.trim() || null, comprobante: foto,
        anterior_id: datos?.anterior_id ?? edicion.anterior?.id ?? (pendiente?.fecha_aplicacion ? pendiente.id : undefined),
        cita_id: edicion.visitaOrigen?.id ?? datos?.cita_id }, datos?.id ?? (pendiente && !pendiente.fecha_aplicacion ? pendiente.id : undefined));
      cerrar(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar.'); }
    finally { bloqueo.current = false; setGuardando(false); }
  };
  return <View style={styles.card}>
    <Text style={styles.label}>{datos ? 'Actualizar registro' : 'Nuevo registro'}</Text>
    {edicion.visitaOrigen && <View style={styles.originNotice}>
      <Text style={styles.label}>Desde una visita realizada</Text>
      <Text style={styles.text}>{edicion.visitaOrigen.titulo} · {edicion.fechaInicial}</Text>
      <Text style={styles.text}>Confirma el producto aplicado y la fecha. El nombre de la vacuna o desparasitante se completa con la información del veterinario.</Text>
    </View>}
    {compatibles.length > 0 && <>
      <Text style={styles.label}>Aplicación pendiente del carnet</Text>
      <Opcion disabled={guardando} label="Registrar una aplicación independiente" activo={pendienteId === undefined}
        onPress={() => { setPendienteId(undefined); setNombre(''); }} />
      {compatibles.map((r) => <Opcion key={r.id} disabled={guardando} label={r.nombre + " · " + r.proxima_fecha}
        activo={pendienteId === r.id} onPress={() => { setPendienteId(r.id); setNombre(r.nombre); }} />)}
    </>}
    {!edicion.visitaOrigen && !datos?.cita_id && <View style={styles.options}>
      <Opcion disabled={guardando} label="Vacuna" activo={tipo === 'vacuna'} onPress={() => setTipo('vacuna')} />
      <Opcion disabled={guardando} label="Desparasitación" activo={tipo === 'desparasitacion'} onPress={() => setTipo('desparasitacion')} />
    </View>}
    <Text style={styles.label}>Nombre de la vacuna o desparasitante</Text>
    <FormInput editable={!guardando} accessibilityLabel="Nombre de vacuna o desparasitante" value={nombre} onChangeText={setNombre} maxLength={120} placeholder="Nombre registrado por el veterinario" />
    {!edicion.aplicar && !datos?.cita_id && <View style={styles.options}>
      <Opcion disabled={guardando} label="Ya aplicado" activo={aplicado} onPress={() => setAplicado(true)} />
      <Opcion disabled={guardando} label="Solo próxima fecha" activo={!aplicado} onPress={() => setAplicado(false)} />
    </View>}
    {aplicado && <>
      <Text style={styles.label}>Fecha de aplicación</Text>
      <FormInput editable={!guardando} dateMode="date" accessibilityLabel="Fecha de aplicación" value={fecha} onChangeText={setFecha} maxLength={10} placeholder="DD/MM/AAAA" />
    </>}
    <Text style={styles.label}>Próxima fecha indicada por el veterinario {aplicado ? '(opcional)' : ''}</Text>
    <FormInput editable={!guardando} dateMode="date" accessibilityLabel="Próxima fecha indicada por el veterinario" value={proxima} onChangeText={setProxima} maxLength={10} placeholder="DD/MM/AAAA" />
    <Text style={styles.text}>La próxima fecha se marca vencida a partir del día siguiente. Puedes registrar fechas anteriores para completar el historial.</Text>
    <PhotoField label="Foto del comprobante" comprobante value={foto} onChange={setFoto} disabled={guardando} onBusyChange={setSeleccionando} />
    <Text style={styles.text}>Los datos se guardan en tu cuenta al conectarte; la foto se conserva solo durante esta sesión.</Text>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Boton label={guardando ? 'Guardando…' : 'Guardar registro'} onPress={guardar} disabled={seleccionando || guardando} />
    <Boton label="Cancelar" onPress={() => descartar(() => cerrar(false))} disabled={seleccionando || guardando} />
  </View>;
}

function Boton({ label, onPress, disabled = false, accessibilityLabel }: { label: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} disabled={disabled} onPress={onPress} style={[styles.button, disabled && { opacity: 0.5 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}
function Opcion({ label, activo, onPress, disabled = false }: { label: string; activo: boolean; onPress: () => void; disabled?: boolean }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  return <Pressable disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: activo, disabled }} onPress={onPress} style={[styles.option, activo && styles.active]}><Text style={styles.text}>{label}</Text></Pressable>;
}
const createStyles = (AppColors: AppPalette) => (StyleSheet.create({
  section: { gap: 14 }, title: { fontSize: 18, fontWeight: '700', color: AppColors.text },
  label: { fontSize: 15, fontWeight: '600', color: AppColors.text }, text: { fontSize: 14, lineHeight: 21, color: AppColors.textSecondary },
  card: { gap: 12, padding: 14, borderWidth: 1, borderColor: AppColors.textMuted, borderRadius: 14 },
  completedVisit: { gap: 9, paddingTop: 12, borderTopWidth: 1, borderTopColor: AppColors.border },
  originNotice: { padding: 12, borderRadius: 12, gap: 6, backgroundColor: AppColors.infoSoft },
  button: { padding: 12, borderRadius: 12, backgroundColor: AppColors.primaryDark, alignItems: 'center' }, buttonText: { color: AppColors.onPrimary, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, option: { padding: 12, borderWidth: 1, borderColor: AppColors.textMuted, borderRadius: 12 }, active: { backgroundColor: AppColors.infoSoft, borderColor: AppColors.primaryDark },
  preview: { width: '100%', height: 180 }, link: { color: AppColors.accent, paddingVertical: 12, fontWeight: '600' },
  error: { color: AppColors.danger }, modal: { flex: 1, padding: 16, backgroundColor: AppColors.surface }, fullImage: { flex: 1, width: '100%' },
}));
