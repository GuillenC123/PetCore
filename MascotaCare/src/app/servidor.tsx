import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import PetScreen from '@/components/PetScreen';
import FormInput from '@/components/FormInput';
import { layoutStyles } from '@/components/AdaptiveLayout';
import { useAppColors } from '@/context/AppearanceContext';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { comprobarServidor, normalizarServidor } from '@/services/api';

export default function ServidorScreen() {
  const colors = useAppColors();
  const { direccion, guardar, errorLectura } = useServer();
  const { usuario, logout } = useAuth();
  const [valor, setValor] = useState(direccion);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const bloqueo = useRef(false);
  const ejecutar = async (guardarCambio: boolean) => {
    if (bloqueo.current || usuario) return;
    bloqueo.current = true;
    setOcupado(true); setMensaje(''); setError('');
    try {
      const nueva = normalizarServidor(valor);
      if (guardarCambio) {
        await guardar(nueva);
        setValor(nueva);
        setMensaje('Dirección guardada. Ya puedes volver e iniciar sesión.');
      } else {
        await comprobarServidor(nueva);
        setMensaje('Conexión correcta con PetCore. Pulsa Guardar dirección para utilizarla.');
      }
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo guardar la dirección.');
    } finally { bloqueo.current = false; setOcupado(false); }
  };
  return <PetScreen style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom', 'left', 'right']}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[layoutStyles.form, styles.content]}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 24, fontWeight: '800' }}>Conexión con el servidor</Text>
      <Text style={{ color: colors.textSecondary }}>Introduce la dirección del backend de PetCore. Para conectarte a tu computadora, usa su IP de la red Wi-Fi y el puerto 4000.</Text>
      {errorLectura && <Text accessibilityRole="alert" style={{ color: colors.danger }}>No se pudo recuperar la dirección guardada. Revisa y guarda tu servidor.</Text>}
      {usuario ? <View style={styles.content}>
        <Text style={{ color: colors.text }}>Cierra la sesión antes de cambiar de servidor. Después podrás ingresar con la cuenta del servidor que elijas.</Text>
        <Boton label="Cerrar sesión para configurar" accion={logout} />
      </View> : <>
        <FormInput label="Dirección del servidor" value={valor} editable={!ocupado} autoCapitalize="none" autoCorrect={false}
          keyboardType="url" placeholder="http://192.168.1.20:4000/api" onChangeText={(nuevo) => { setValor(nuevo); setMensaje(''); setError(''); }} />
        <Text style={{ color: colors.textSecondary }}>La dirección debe incluir http:// o https:// y terminar en /api. Si escribes solo el host y puerto, añadiremos /api.</Text>
        <Boton label={ocupado ? 'Espera…' : 'Probar conexión'} accion={() => { void ejecutar(false); }} disabled={ocupado} />
        <Boton label="Guardar dirección" accion={() => { void ejecutar(true); }} disabled={ocupado} />
      </>}
      {!!mensaje && <Text accessibilityRole="alert" style={{ color: colors.success }}>{mensaje}</Text>}
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
      <Text style={{ color: colors.textSecondary }}>Servidor guardado{`\n${direccion}`}</Text>
      <Boton label="Volver" accion={() => { if (router.canGoBack()) router.back(); else router.replace('/login'); }} disabled={ocupado} />
    </ScrollView>
  </PetScreen>;
}

function Boton({ label, accion, disabled = false }: { label: string; accion: () => void; disabled?: boolean }) {
  const colors = useAppColors();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={accion}
    style={[styles.button, { backgroundColor: colors.primaryDark }, disabled && { opacity: 0.5 }]}>
    <Text style={{ color: colors.onPrimary, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({ content: { padding: 20, gap: 18 }, button: { minHeight: 48, padding: 15, borderRadius: 14 } });
