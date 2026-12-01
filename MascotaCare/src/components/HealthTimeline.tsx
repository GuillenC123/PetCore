import { useAppColors } from '@/context/AppearanceContext';
import type { AppPalette } from '@/constants/theme';
import { useRef, useState } from 'react';
import { useFormularioSalud } from '@/context/HealthEditContext';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { prepararAdjuntos, compartirDocumento } from '@/services/adjuntos';
import { useAuth } from '@/context/AuthContext';
import { useAhora } from '@/hooks/use-ahora';
import type { Identificador, AdjuntoSalud, Mascota, ObservacionSalud  } from '@/types';
import { crearHistorial } from '@/utils/historial';
import { interpretarFechaVisita } from '@/utils/citas';
import { fechaPesoHoy } from '@/utils/peso';
import FormInput from './FormInput';

export default function HealthTimeline({ mascota }: { mascota: Mascota }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  const { citas, tratamientos, adjuntarHistorial, leerAdjuntoHistorial, eliminarAdjuntoHistorial, modoDemo } = useAuth();
  const ahora = useAhora();
  const [creando, setCreando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const bloqueoAdjuntos = useRef(false);
  const [pendienteEliminar, setPendienteEliminar] = useState<{ clave: string; id: Identificador } | null>(null);
  useFormularioSalud(false, ocupado);
  const [limite, setLimite] = useState(15);
  const historial = crearHistorial(mascota, citas, tratamientos, ahora);
  const adjuntar = async (clave: string) => {
    if (bloqueoAdjuntos.current) return;
    bloqueoAdjuntos.current = true;
    setMensaje(''); setOcupado(true);
    try {
      const resultado = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], multiple: true, copyToCacheDirectory: true });
      if (!resultado.canceled) {
        const archivos = await prepararAdjuntos(resultado.assets);
        await adjuntarHistorial(mascota.id, clave, archivos);
        setMensaje(modoDemo ? 'Archivos añadidos solo durante esta sesión de demostración.' : 'Archivos guardados en tu cuenta. Podrás recuperarlos al volver a entrar.');
      }
    } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudieron guardar los archivos. Inténtalo de nuevo.'); }
    finally { bloqueoAdjuntos.current = false; setOcupado(false); }
  };
  const abrir = async (archivo: AdjuntoSalud) => {
    if (bloqueoAdjuntos.current) return;
    bloqueoAdjuntos.current = true; setOcupado(true); setMensaje('');
    try {
      const uri = await leerAdjuntoHistorial(mascota.id, archivo);
      if (archivo.mime.startsWith('image/')) setFoto(uri);
      else await compartirDocumento(uri, archivo.nombre);
    } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo abrir el documento.'); }
    finally { bloqueoAdjuntos.current = false; setOcupado(false); }
  };
  const eliminar = async () => {
    if (!pendienteEliminar || bloqueoAdjuntos.current) return;
    bloqueoAdjuntos.current = true; setOcupado(true); setMensaje('');
    try {
      await eliminarAdjuntoHistorial(mascota.id, pendienteEliminar.clave, pendienteEliminar.id);
      setPendienteEliminar(null); setMensaje('Adjunto eliminado de tu cuenta.');
    } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo eliminar el adjunto.'); }
    finally { bloqueoAdjuntos.current = false; setOcupado(false); }
  };
  return <View style={styles.section}>
    <Text style={styles.title}>Historial de salud</Text>
    <Text style={styles.text}>Consultas realizadas, aplicaciones, tratamientos y observaciones, del más reciente al más antiguo.</Text>
    {creando ? <Formulario mascotaId={mascota.id} cerrar={(guardado) => { setCreando(false); setMensaje(guardado ? 'Registro guardado. Puedes adjuntar documentos o fotos en su tarjeta.' : ''); }} />
      : <Boton label="Registrar consulta u observación" disabled={ocupado} onPress={() => { setMensaje(''); setCreando(true); }} />}
    {ocupado && <Text accessibilityLiveRegion="polite" style={styles.text}>Procesando archivo…</Text>}
    {!!mensaje && <Text accessibilityRole="alert" style={styles.text}>{mensaje}</Text>}
    {!creando && !historial.length && <Text style={styles.text}>Todavía no hay eventos de salud registrados.</Text>}
    {!creando && historial.slice(0, limite).map((e) => <View key={e.clave} style={styles.event}>
      <Text style={styles.date}>● {new Date(e.fecha).toLocaleDateString('es-PE')} · {e.tipo}</Text>
      <Text style={styles.label}>{e.titulo}</Text>
      {!!e.detalle && <Text style={styles.text}>{e.detalle}</Text>}
      {e.adjuntos.map((a, i) => <View key={`${a.id ?? a.uri}-${i}`}>
        <Pressable accessibilityRole="button" disabled={ocupado} onPress={() => abrir(a)} style={styles.attachment}>
          {a.mime.startsWith('image/') && !!a.uri && <Image source={{ uri: a.uri }} style={styles.thumbnail} resizeMode="contain" />}
          <Text style={styles.link}>{a.mime.startsWith('image/') ? 'Ampliar foto' : Platform.OS === 'web' ? 'Descargar documento' : 'Abrir o compartir documento'}: {a.nombre}</Text>
        </Pressable>
        {a.id != null && <Boton label={`Eliminar adjunto: ${a.nombre}`} disabled={ocupado} onPress={() => setPendienteEliminar({ clave: e.clave, id: a.id! })} />}
      </View>)}
      {pendienteEliminar?.clave === e.clave && <View>
        <Text style={styles.text}>¿Eliminar este adjunto permanentemente de tu cuenta?</Text>
        <Boton label="Confirmar eliminación" disabled={ocupado} onPress={() => void eliminar()} />
        <Boton label="Conservar archivo" disabled={ocupado} onPress={() => setPendienteEliminar(null)} />
      </View>}
      <Boton label="Adjuntar PDF o fotografía" disabled={ocupado} onPress={() => adjuntar(e.clave)} />
    </View>)}
    {!creando && historial.length > limite && <Boton label="Ver eventos anteriores" onPress={() => setLimite(limite + 15)} />}
    <Text style={styles.text}>{modoDemo ? 'En demostración los archivos se conservan solo durante esta sesión.' : 'Los adjuntos se guardan en tu cuenta y requieren conexión para abrirlos. PDF, JPEG, PNG o WebP: hasta 3 archivos y 5 MiB por selección; máximo 20 por mascota.'}</Text>
    <Modal visible={foto !== null} onRequestClose={() => setFoto(null)}>
      <SafeAreaView style={styles.modal}>
        <Boton label="Cerrar fotografía" onPress={() => setFoto(null)} />
        {!!foto && <Image source={{ uri: foto }} style={styles.image} resizeMode="contain" accessibilityLabel="Fotografía del historial" />}
      </SafeAreaView>
    </Modal>
  </View>;
}

function Formulario({ mascotaId, cerrar }: { mascotaId: Identificador; cerrar: (guardado: boolean) => void }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  const { agregarObservacion } = useAuth();
  const [tipo, setTipo] = useState<ObservacionSalud['tipo']>('observacion');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState(fechaPesoHoy);
  const [error, setError] = useState('');
  const [inicial] = useState(() => JSON.stringify({ tipo, titulo, descripcion, fecha }));
  const [guardando, setGuardando] = useState(false);
  const bloqueo = useRef(false);
  const { descartar } = useFormularioSalud(JSON.stringify({ tipo, titulo, descripcion, fecha }) !== inicial, guardando);
  const guardar = async () => {
    if (bloqueo.current) return;
    bloqueo.current = true; setGuardando(true); setError('');
    try {
      const dia = interpretarFechaVisita(fecha, '00:00');
      if (!dia) throw new Error('Introduce una fecha válida (DD/MM/AAAA).');
      await agregarObservacion(mascotaId, { tipo, titulo, descripcion, fecha: dia.toISOString() }); cerrar(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar.'); }
    finally { bloqueo.current = false; setGuardando(false); }
  };
  return <View style={styles.form}>
    <View style={styles.options}>{(['observacion', 'consulta'] as const).map((value) => <Pressable disabled={guardando} key={value} accessibilityRole="radio" accessibilityState={{ checked: tipo === value, disabled: guardando }}
      style={[styles.option, tipo === value && { backgroundColor: AppColors.infoSoft }]} onPress={() => setTipo(value)}><Text style={{ color: AppColors.text }}>{value === 'consulta' ? 'Consulta realizada' : 'Observación'}</Text></Pressable>)}</View>
    <Text style={styles.label}>Título</Text>
    <FormInput editable={!guardando} accessibilityLabel="Título del registro de salud" value={titulo} onChangeText={setTitulo} maxLength={120} placeholder="Motivo de consulta u observación" />
    <Text style={styles.label}>Fecha</Text>
    <FormInput editable={!guardando} dateMode="date" accessibilityLabel="Fecha del evento de salud" value={fecha} onChangeText={setFecha} maxLength={10} placeholder="DD/MM/AAAA" />
    <Text style={styles.label}>Descripción</Text>
    <FormInput editable={!guardando} accessibilityLabel="Descripción del evento de salud" value={descripcion} onChangeText={setDescripcion} maxLength={2000} multiline placeholder="Anota lo observado o las indicaciones de la consulta" />
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Boton label={guardando ? 'Guardando…' : 'Guardar evento'} onPress={guardar} disabled={guardando} /><Boton label="Cancelar" onPress={() => descartar(() => cerrar(false))} disabled={guardando} />
  </View>;
}
function Boton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, disabled && { opacity: 0.5 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}
const createStyles = (AppColors: AppPalette) => (StyleSheet.create({
  section: { gap: 14 }, title: { fontSize: 18, fontWeight: '700', color: AppColors.text }, label: { fontSize: 15, fontWeight: '600', color: AppColors.text },
  text: { fontSize: 14, lineHeight: 21, color: AppColors.textSecondary }, event: { gap: 12, padding: 14, borderLeftWidth: 3, borderLeftColor: AppColors.primaryDark, backgroundColor: AppColors.surfaceMuted, borderRadius: 10 },
  date: { color: AppColors.accent, fontWeight: '600' }, button: { padding: 12, borderRadius: 12, backgroundColor: AppColors.primaryDark, alignItems: 'center' }, buttonText: { color: AppColors.onPrimary, fontWeight: '600' },
  attachment: { gap: 8, paddingVertical: 8 }, thumbnail: { width: '100%', height: 120 }, link: { color: AppColors.accent, fontWeight: '600' },
  modal: { flex: 1, padding: 16 }, image: { flex: 1, width: '100%' }, form: { gap: 12 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { padding: 12, borderWidth: 1, borderColor: AppColors.border, borderRadius: 12 }, error: { color: AppColors.danger },
}));
