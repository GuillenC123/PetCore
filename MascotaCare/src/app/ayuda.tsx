import { useAppColors } from '@/context/AppearanceContext';
import type { AppPalette } from '@/constants/theme';
import { layoutStyles } from '@/components/AdaptiveLayout';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import PetScreen from '@/components/PetScreen';


const secciones: {
  titulo: string;
  icono: keyof typeof Ionicons.glyphMap;
  descripcion: string;
}[] = [
  {
    titulo: 'Inicio',
    icono: 'home-outline',
    descripcion: 'Consulta el resumen de visitas, recordatorios y tomas pendientes. En Cuidados de hoy y vencidos puedes marcar visitas realizadas, registrar tomas administradas u omitidas y completar recordatorios. Se muestran hasta tres cuidados; pulsa Ver detalle y registrar para abrir sus acciones. pulsa Ver agenda completa para consultar los demás. Usa el men? de navegaci?n para cambiar entre Inicio, Ficha de salud, Agenda y Perfil.',
  },
  {
    titulo: 'Ficha de salud',
    icono: 'medical-outline',
    descripcion: 'Selecciona una mascota y abre Datos de salud. Pulsa Editar ficha de salud para registrar nacimiento o edad aproximada, sexo, alergias y condiciones. Si registras el nacimiento, la edad se calcula automáticamente. Actualiza el peso en Seguimiento de peso, indicando la fecha de medición. Peso, Vacunas y desparasitación, Tratamientos e Historial de salud se abren por separado. Guarda los cambios antes de cambiar de mascota.',
  },
  {
    titulo: 'Estados de salud y cuidados',
    icono: 'heart-outline',
    descripcion: 'La sección Salud muestra Saludable, Malestar o Salud sin registrar. Los cuidados tienen sus propias etiquetas y pueden mostrarse al mismo tiempo. Al agendar una cita de tipo Vacunación, la ficha de esa mascota muestra Vacunación agendada. Si pasa el horario y la cita sigue pendiente, aparece como vencida. Las fechas del carnet se muestran por separado. Agendar o completar una visita no cambia el estado de salud de la mascota.',
  },
  {
    titulo: 'Tratamientos y medicamentos',
    icono: 'medkit-outline',
    descripcion: 'En Ficha de salud, selecciona una mascota, abre Tratamientos y pulsa Añadir tratamiento. Transcribe las indicaciones del veterinario, la fecha de inicio, duración y horarios diarios. Consulta las tomas por día y marca cada una como administrada u omitida cuando llegue su horario. Puedes deshacer un registro incorrecto. Con la API conectada, los tratamientos y tomas se guardan en tu cuenta.',
  },
  {
    titulo: 'Seguimiento de peso',
    icono: 'scale-outline',
    descripcion: 'En Ficha de salud, selecciona una mascota, abre Peso y registra su peso en kg y la fecha de medición. Consulta la gráfica y el historial. Puedes corregir una medición guardando de nuevo su fecha; se mantiene un registro por día. La medición más reciente determina el peso actual. Con la API conectada, los cambios se guardan en tu cuenta.',
  },
  {
    titulo: 'Carnet de vacunas y desparasitación',
    icono: 'shield-checkmark-outline',
    descripcion: 'En Ficha de salud, abre Vacunas y desparasitación y añade una aplicación o una próxima fecha indicada por el veterinario y adjunta una foto del comprobante. El historial conserva las aplicaciones realizadas; las próximas fechas aparecen como próximas o vencidas. Pulsa Registrar aplicación en un pendiente para registrar el siguiente cuidado. Con la API conectada, los datos del carnet se guardan en tu cuenta; las fotos permanecen solo en este dispositivo.',
  },
  {
    titulo: 'Añadir y consultar mascotas',
    icono: 'paw-outline',
    descripcion: 'Pulsa “Añadir Mascota” en Inicio. Completa el nombre, especie, raza y edad, y pulsa “Guardar Mascota”. Toca la tarjeta de una mascota para ver su información y estado de salud.',
  },
  {
    titulo: 'Agenda de cuidados',
    icono: 'calendar-outline',
    descripcion: 'Agenda reúne visitas, tomas pendientes y recordatorios. Filtra por mascota y por Hoy, Esta semana (lunes a domingo), Vencidos o Todos. Marca visitas realizadas y tomas administradas u omitidas desde sus tarjetas. Puedes editar o cancelar una visita futura; al hacerlo, su aviso también se actualiza o deja de estar pendiente. Al agendar elige consulta por malestar, control preventivo, vacunación, desparasitación, seguimiento u otro. Al completar una vacunación o desparasitación puedes abrir el carnet para registrar la aplicación; requiere tu confirmación.',
  },
  {
    titulo: 'Historial de salud',
    icono: 'time-outline',
    descripcion: 'En Ficha de salud, abre Historial de salud para consultar la línea de tiempo de la mascota. Incluye visitas marcadas como realizadas, vacunas, desparasitaciones y tratamientos que ya comenzaron. Registra consultas anteriores u observaciones y adjunta PDF o fotografías a cada evento. Con la API conectada, las consultas y observaciones se guardan en tu cuenta; los archivos adjuntos permanecen durante la sesión.',
  },
  {
    titulo: 'Notificaciones y recordatorios',
    icono: 'notifications-outline',
    descripcion: 'Las citas generan avisos personalizados 24 horas antes, el mismo día a las 09:00 (o al comenzar si la cita es más temprano) y 30 minutos antes. Los horarios pasados se omiten y los coincidentes se unifican. Toca la campana o entra en Agenda → Recordatorios para crear y editar recordatorios, elegir mascota, fecha y hora y repetirlos cada día, semana o mes. Al completar uno repetido se programa la siguiente fecha futura. Posponer el recordatorio de una visita reemplaza sus avisos por el horario elegido y conserva la fecha de la cita. En Perfil → Configuración puedes activar los avisos, revisar los permisos y elegir la apariencia.',
  },
  {
    titulo: 'Guardado y reintento',
    icono: 'refresh-outline',
    descripcion: 'Al crear, editar, completar, posponer o eliminar un recordatorio conectado al servidor, espera a que termine Guardando. Si falla, se conserva el estado anterior y aparece Reintentar. Pulsa ese botón para repetir el guardado. Durante el envío se bloquean las acciones de guardado para evitar pulsaciones duplicadas. Encontrarás estos mensajes en Recordatorios, Agenda y los cuidados de Inicio.',
  },
  {
    titulo: 'Editar tu perfil',
    icono: 'person-outline',
    descripcion: 'En Perfil → Editar Perfil puedes cambiar tu nombre y correo. El nombre admite letras, espacios y tildes, entre 2 y 120 caracteres. El correo debe tener un formato como nombre@dominio.com. Pulsa “Guardar cambios” y verás la confirmación; con la API conectada el cambio se guarda en tu cuenta. “Cancelar” descarta los cambios que no hayas guardado.',
  },
  {
    titulo: 'Mensajes de los formularios',
    icono: 'checkmark-circle-outline',
    descripcion: 'Si falta un dato obligatorio o su formato es incorrecto, al guardar aparecerá un mensaje junto al campo o dentro del formulario. Corrígelo e inténtalo de nuevo. Los campos de acceso y registro tienen etiquetas permanentes y los errores se anuncian a los lectores de pantalla. En el registro, ambas contraseñas deben coincidir. El botón del ojo permite mostrar u ocultar la contraseña.',
  },
  {
    titulo: 'Seleccionar fechas y horas',
    icono: 'calendar-outline',
    descripcion: 'Pulsa el campo de fecha u hora para usar el selector de tu dispositivo o navegador. No necesitas escribir ceros iniciales ni separadores. En tratamientos, usa Añadir otro horario para registrar varias tomas al día y Quitar horario para eliminar una. Borrar selección permite dejar vacías las fechas opcionales.',
  },
  {
    titulo: 'Tu sesión',
    icono: 'log-out-outline',
    descripcion: 'Para salir, entra en Perfil → Cerrar sesión. Con la API conectada, mascotas, ficha de salud, visitas, tratamientos, mediciones, carnet, observaciones, recordatorios y perfil se guardan en tu cuenta. Los adjuntos de salud y el modo demostración se conservan solo durante la sesión.',
  },
];

export default function AyudaScreen() {
  const AppColors = useAppColors();
  const styles = createStyles(AppColors);

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/perfil');
  };

  return (
    <PetScreen style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={volver}
          accessibilityRole="button"
          accessibilityLabel="Volver al perfil"
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Ionicons name="arrow-back" size={24} color={AppColors.text} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">Ayuda</Text>
        <View style={styles.back} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, layoutStyles.form]}>
        <Text style={styles.intro}>Aprende a usar MascotaCare</Text>
        <Text style={styles.subtitle}>
          Organiza la información y los cuidados de tus mascotas con esta guía rápida.
        </Text>
        {secciones.map((seccion) => (
          <View key={seccion.titulo} style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name={seccion.icono} size={23} color={AppColors.accent} />
              <Text style={styles.cardTitle} accessibilityRole="header">{seccion.titulo}</Text>
            </View>
            <Text style={styles.description}>{seccion.descripcion}</Text>
          </View>
        ))}
      </ScrollView>
    </PetScreen>
  );
}

const createStyles = (AppColors: AppPalette) => (StyleSheet.create({
  safe: { flex: 1, backgroundColor: AppColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  pressed: { opacity: 0.7 },
  title: { fontSize: 18, fontWeight: '800', color: AppColors.text },
  content: { padding: 20, gap: 16 },
  intro: { fontSize: 22, fontWeight: '800', color: AppColors.text },
  subtitle: { fontSize: 14, lineHeight: 21, color: AppColors.textSecondary },
  card: { backgroundColor: AppColors.surface, borderRadius: 16, padding: 18, gap: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: AppColors.text },
  description: { fontSize: 14, lineHeight: 22, color: AppColors.textSecondary },
}));
