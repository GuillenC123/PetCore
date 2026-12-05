# APF3: cámara, permisos y avisos locales

## Alcance

La implementación está integrada en `dev` y conecta captura de fotografías,
gestión de permisos y notificaciones locales con la agenda de PetCore.
No utiliza un servicio push externo ni acceso al calendario.

El equipo confirmó que la app ya fue probada y que existe un
[video demostrativo](https://youtu.be/1vvpza_j6tY). El registro actual está en la
[documentación de entrega final](ENTREGA-FINAL.md#pruebas-y-evidencias).

| Criterio | Implementación | Qué mostrar en la sustentación |
| --- | --- | --- |
| Hardware | Cámara en perfil, mascotas y comprobantes | Tomar una foto y mostrar el resultado guardado |
| Permisos | Solicitud contextual, rechazo, bloqueo y Ajustes | Aceptar y rechazar; regresar desde Ajustes |
| Notificaciones | Agenda futura, cambios y apertura del cuidado | Recibir un aviso con la app en segundo plano y tocarlo |
| Errores y rendimiento | Compresión, límites, bloqueo de acciones y sincronización incremental | Error recuperable y ausencia de avisos duplicados |
| Integración | Preferencias por cuenta, navegación y cancelación | Completar/editar un cuidado y mostrar su efecto |

La ampliación posterior de adjuntos del historial incorpora persistencia en
PostgreSQL, descarga autenticada y borrado. La [guía de adjuntos](../MascotaCare/README.md#adjuntos-persistentes-del-historial)
describe sus límites y pruebas; el video enlazado corresponde a la demostración
ya realizada por el equipo y no acredita una grabación posterior de esa ampliación.

## Arquitectura

- `services/fotos.ts`: cámara/galería, compresión y liberación de recursos. Las
  imágenes de perfil son cuadradas; los comprobantes mantienen su proporción.
- `services/permisos.ts`: normalización de estados, canal Android y Ajustes.
  Incluye Alarmas y recordatorios para los horarios precisos. No solicita
  permisos durante el arranque de la aplicación.
- `utils/avisos-locales.ts`: transforma la agenda en avisos futuros y valida el
  destino al tocar una notificación. IDs de cuenta grandes conservan precisión.
- `services/sincronizar-avisos.ts`: reconcilia avisos existentes y deseados en
  una cola; invalida operaciones antiguas y conserva notificaciones ajenas.
- `services/avisos-dispositivo.ts`: adaptador Expo Notifications, cargado solo
  cuando se necesitan operaciones nativas. Consulta los avisos reales antes
  de mostrarlos como confirmados.
- `services/notificaciones-locales-api.ts`: fachada que importa las funciones
  locales sin cargar los módulos push no utilizados.
- `LocalNotificationsContext`: preferencias por cuenta/dispositivo, ciclo de
  vida, actualización de datos y respuesta a notificaciones.
- `cuidado.tsx`: muestra el cuidado actual con las acciones de la agenda, o un
  mensaje si ya no está pendiente. No acepta rutas externas desde el aviso.

## Configuración

1. Instalar las dependencias con `npm install` en `MascotaCare`.
2. Iniciar PostgreSQL y la API, y configurar su dirección desde el inicio de
   sesión mediante Configurar servidor.
3. Instalar el APK propio para la demostración Android; Expo se utiliza para
   el desarrollo y no necesita permanecer abierto para ejecutar el APK.
4. En Perfil → Configuración, activar Avisos de cuidados y aceptar el permiso.
5. En Android, permitir Alarmas y recordatorios para las tomas y el aviso a la
   hora de la cita.

`app.json` declara el mensaje de cámara y el plugin `expo-notifications`.
Una aplicación instalada debe recompilarse para incorporar estos cambios.
Expo Go utiliza sus propios permisos y ajustes. La entrega Android utiliza el
APK propio con las dependencias nativas del proyecto. No se solicita acceso al
micrófono. La configuración de alarmas precisas se declara en `app.config.ts`.

## Protocolo para repetir las pruebas

Registrar modelo, versión del sistema, fecha, tipo de compilación y si se usó
API o demo. El equipo confirmó la realización de pruebas y del video. La lista
siguiente se conserva como protocolo para repetir escenarios en la sustentación.

1. Desde Añadir mascota o Editar perfil, pulsar Tomar foto, permitir cámara y
   guardar. Volver a acceder con API para comprobar recuperación de la foto.
2. Cancelar la cámara y comprobar que conserva la foto anterior.
3. Rechazar el permiso de cámara y verificar que la galería sigue utilizable.
   Con el permiso bloqueado, abrir Ajustes y regresar a PetCore.
4. Fotografiar un comprobante vertical y comprobar que no se recorta al centro.
5. En Perfil → Configuración, activar avisos. Rechazar el permiso y comprobar la explicación.
   Después permitirlo desde el sistema y volver a la app.
6. Pulsar Probar aviso en 5 segundos; comprobar entrega en primer plano y luego
   repetir con la app en segundo plano. Revisar volumen, No molestar y batería.
7. Crear una visita para dentro de unos minutos, comprobar que su recordatorio
   vinculado no produce un segundo aviso y revisar Próximos avisos guardados.
   Recibir el aviso a la hora de la cita y abrir el cuidado.
8. Repetir con una dosis y un recordatorio. Editar su hora y comprobar que solo
   permanece la nueva programación; completar o eliminar cancela el aviso.
9. Cerrar sesión antes de la entrega: no deben quedar avisos de esa cuenta.
   Entrar con otra cuenta y comprobar aislamiento, también entre API y demo.
10. Desactivar los avisos y comprobar su cancelación. Reiniciar, volver a acceder
    y comprobar que se conserva la preferencia.
11. Tocar un aviso antiguo de un cuidado completado y comprobar el estado vacío.

## Límites y decisiones

- Se programan los próximos 50 avisos; se repone la cola al abrir/regresar,
  cambiar los datos o cada minuto en primer plano. El sistema entrega los
  programados aunque la app esté cerrada, pero no genera nuevos a partir de
  cambios del servidor sin volver a abrir la aplicación.
- Las fechas sin hora avisan a las 09:00 locales. Las dosis y citas respetan su
  fecha/hora. Las citas generan hasta cuatro avisos: 24 horas antes, el mismo
  día a las 09:00 o a la hora de la cita si es más temprano, 30 minutos antes
  y a la hora de la cita. Se omiten momentos pasados y se unifican coincidencias.
  Los cuidados vencidos no generan una ráfaga de nuevos avisos atrasados.
- Las tareas repetidas avanzan al completarlas, igual que el flujo existente.
- Las tomas y el aviso a la hora de la cita usan `alarmClock` en Android si el
  usuario permite Alarmas y recordatorios. Los demás avisos, o la falta de ese
  permiso, usan `bestEffort`; el sistema puede retrasarlos por batería o ajustes.
- Un aviso que Android aún mantiene pendiente de entrega se conserva hasta
  24 horas después de su horario si el cuidado sigue activo. No se vuelve a
  programar. Completar o cancelar el cuidado lo retira.
- Los mensajes de cita incluyen los nombres del usuario y la mascota. A la hora
  de la cita se muestra, por ejemplo: «Hola Ana, es hora de la cita de Milo».
- Posponer el recordatorio vinculado sustituye los avisos de esa cita por el
  horario elegido. Cerrar sesión cancela los avisos de la cuenta.
- La web conserva agenda/galería y explica las funciones exclusivas del móvil.
- El logging de errores nativos usa mensajes genéricos sin fotos, tokens ni
  contenido de tratamientos.

## Verificación automatizada

En `MascotaCare`, ejecutar los scripts `test-*.cjs`, `npx tsc --noEmit`,
`npm run lint` y `npx expo export --platform all --max-workers 2`.
`test-permisos.cjs` verifica aceptación, rechazo, bloqueo y alternativa web.
`test-avisos-locales.cjs` verifica fechas, duplicados, límite, actualizaciones,
cancelación, reintentos, concurrencia en logout, cuentas, preferencias y rutas.

Referencias: [Expo ImagePicker SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/)
y [Expo Notifications SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

## Antecedente: incidencia en Redmi Pad 2 / Expo Go

El 28/10/2026 se reprodujo en el dispositivo una excepción nativa
`ERR_UNEXPECTED / NullPointerException` tanto al crear como al consultar un canal
con Expo Go. El permiso de cámara funcionaba. La configuración mínima y la
configuración completa del canal no resolvieron esa excepción. Este antecedente
corresponde a Expo Go, no describe el estado actual de la entrega mediante APK.

Se utilizó un APK independiente con los módulos nativos del proyecto. Para
repetir la compilación desde la raíz del repositorio:

```powershell
cd MascotaCare
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview-local
```

El APK usa `com.petcore.mascotacare`. La entrega actual es la versión interna 8,
archivo `PETCORE-v8.apk`, con nombre visible PETCORE e icono de huella de perro.
Conserva los adjuntos persistentes y el inicio sin credenciales demo visibles.
El perfil `preview-local` incluye una dirección LAN predeterminada; puede
cambiarse en Configurar servidor sin recompilar el APK.
`app.config.ts` habilita HTTP solamente para ese perfil de prueba. La API y
PostgreSQL deben seguir activos para consultar o guardar datos. Si la API está
en una computadora local, la tablet debe tener acceso a esa red. Los avisos ya
programados no necesitan la API conectada para entregarse.
El perfil no publica en Google Play. El archivo `.easignore` excluye variables
locales, servidor, claves y adjuntos del archivo que se enviaría a EAS.

El equipo confirmó las pruebas de la app y entregó el enlace del video.
No se documenta un despliegue público ni publicación en Google Play como ya
realizados. La versión 8 sustituye al instalador anterior; los cambios futuros
del código distribuido requerirán generar y distribuir otro APK.
