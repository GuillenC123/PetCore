# PetCore / MascotaCare

Aplicación para que los dueños organicen la salud y los cuidados de sus mascotas. La interfaz utiliza PetCore; el proyecto y la configuración de Expo conservan el nombre MascotaCare. El frontend está desarrollado con React Native, Expo y TypeScript. El proyecto también incluye una API con Express y una base de datos PostgreSQL.

## ¿Qué contiene?

- **Inicio:** resumen de mascotas, citas y recordatorios pendientes.
- **Mascotas y ficha de salud:** registro, detalle, nacimiento o edad aproximada, sexo, alergias y condiciones.
- **Agenda:** visitas, tomas de medicamentos y recordatorios, con filtros por mascota y fecha. Con la API conectada, crear, editar, cancelar y completar visitas se guarda en la cuenta.
- **Recordatorios:** crear, editar, completar, posponer y repetir tareas diarias, semanales o mensuales, desde la campana o Notificaciones.
- **Peso:** mediciones, correcciones, historial y gráfica; una medición por fecha.
- **Carnet:** vacunas, desparasitación, próximas aplicaciones y fotografías de comprobantes.
- **Tratamientos:** indicaciones, duración, horarios y tomas administradas u omitidas.
- **Historial:** consultas realizadas, aplicaciones, tratamientos iniciados, observaciones y adjuntos PDF o fotografías.
- **Perfil:** datos del usuario, foto, estadísticas, edición de nombre y correo, apariencia y cierre de sesión.
- **Ayuda:** guía sobre cómo utilizar la aplicación.
- **Acceso:** inicio de sesión y registro con validaciones y mensajes de error.

Agendar una visita exige mascota, tipo de visita y fecha futura. Se crean una cita y su recordatorio sin modificar el estado de salud. El motivo es opcional salvo en «Otro». Posponer el aviso conserva la fecha de la visita. En Android/iOS se pueden activar los avisos locales del teléfono desde Perfil / Configuración.

## Arquitectura y tecnologías

Las pantallas consumen `useAuth()`. `AuthContext` administra sesión y operaciones de datos. `useCargaDatos` coordina recuperación de caché, consultas, guardado, estados y cancelación al salir; las utilidades calculan agenda, historial, peso y estados. `services/api.ts` realiza llamadas HTTP con `fetch`.

Express verifica JWT, valida solicitudes y consulta PostgreSQL mediante `pg` y SQL parametrizado. Las rutas de datos filtran por el usuario autenticado.

| Capa | Tecnologías declaradas |
| --- | --- |
| Frontend | React 19.3.0, React Native 0.88.0, Expo SDK 58, TypeScript 6. |
| Navegación y estado | Expo Router, React Context y hooks. |
| Interfaz y dispositivo | StyleSheet, Ionicons, Expo Image, selectores de fecha, imágenes, documentos y compartir. |
| Servidor | Node.js, Express 4, CORS, dotenv. |
| Datos y autenticación | PostgreSQL, pg, bcryptjs, jsonwebtoken. |
| Almacenamiento local | AsyncStorage 2.2.0; copia por usuario y origen API/demo integrada en la app. |
| Comprobaciones | ESLint, TypeScript, node:test y assertions. |

`services/storage.ts` ofrece guardar, recuperar y eliminar caché por usuario. El hook lo utiliza tras autenticar y el componente compartido `DataLoadState` muestra procedencia, fecha, actualización y errores en las pantallas protegidas. La integración se implementó en `flujo`.

## Estructura del proyecto

```text
MascotaCare/
├── assets/                 # Imágenes e iconos
├── src/
│   ├── app/                # Pantallas y navegación con Expo Router
│   │   ├── (auth)/         # Login y registro
│   │   ├── (tabs)/         # Inicio, ficha de salud, agenda y perfil
│   │   ├── ayuda.tsx
│   │   ├── editar-perfil.tsx
│   │   ├── mascota-detalle.tsx
│   │   ├── nueva-cita.tsx
│   │   ├── nueva-mascota.tsx
│   │   ├── recordatorios.tsx
│   │   └── _layout.tsx     # Navegación principal
│   ├── components/         # Tarjetas, botones, campos y cabeceras reutilizables
│   ├── constants/          # Colores y estilos del tema
│   ├── context/            # Sesión del usuario y datos compartidos
│   ├── data/               # Datos de demostración
│   ├── hooks/              # Tiempo, guardado, tema y adaptación de interfaz
│   ├── services/           # Cliente HTTP y caché local
│   ├── utils/              # Validaciones y formato de estados y fechas
│   └── types.ts            # Tipos de usuario, mascota, cita y recordatorio
├── server/
│   ├── src/
│   │   ├── routes/         # Rutas de autenticación, mascotas, citas y recordatorios
│   │   ├── middleware/     # Autenticación y validación de solicitudes
│   │   ├── validation/     # Reglas y esquemas de validación
│   │   ├── db.js           # Conexión a PostgreSQL
│   │   └── index.js        # Inicio de la API
│   ├── db/schema.sql       # Tablas y datos iniciales
│   └── test/               # Pruebas de validación de la API
├── app.json                # Configuración de Expo
├── package.json            # Dependencias y comandos del frontend
└── tsconfig.json           # Configuración de TypeScript
```

## Persistencia actual

| Operación desde la interfaz | Almacenamiento |
| --- | --- |
| Registro de cuenta | PostgreSQL mediante API. |
| Consulta de mascotas, citas y recordatorios | Copia local seguida de API, o mocks y copia independiente en demostración. |
| Crear, editar, completar, posponer o eliminar recordatorios | Actualiza el servidor y después su copia local; si falla la API conserva su estado anterior. Los recordatorios asociados a una cita no se pueden eliminar. |
| Crear mascotas, actualizar su ficha básica o peso, crear, editar, cancelar y completar visitas | PostgreSQL mediante API, o memoria de la sesión en demostración. |
| Carnet, tratamientos, tomas y observaciones clínicas | PostgreSQL mediante API, o memoria de la sesión en demostración. |
| Editar perfil | PostgreSQL mediante API, o memoria de la sesión en demostración. |
| Adjuntos de salud | Memoria de la sesión. |

La sesión tampoco se recupera automáticamente. Los cambios locales se protegen al actualizar las listas durante la sesión y se pierden al reiniciar o salir. La copia de respuestas de API permanece por usuario y se reutiliza después de autenticarse nuevamente. La app usa la API para crear mascotas y visitas, actualizar ficha, peso, perfil y salud clínica, y editar, cancelar o completar visitas.

PostgreSQL contiene `Usuario`, `Mascota`, `CitaMedica` y `Recordatorio`. Los datos clínicos estructurados (carnet, tratamientos, tomas y observaciones) se guardan con la mascota. Los adjuntos mantienen su URI local hasta incorporar almacenamiento de archivos. El servidor admite `malestar`; los recordatorios guardan fecha y hora, repetición y el último momento de realización.

## Ejecutar el proyecto

### 1. Requisitos y dependencias

Necesitas Node.js, npm, PostgreSQL y acceso a `psql` o pgAdmin para la API real. La [referencia de Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/) detalla los requisitos de Node.js para ese SDK.

Los pasos parten de `MascotaCare/`. Desde la raíz, ejecuta primero `cd MascotaCare`.

```bash
npm install
npm install --prefix server
```

### 2. PostgreSQL

En `psql` o pgAdmin, con permiso para crear bases de datos y fuera de una transacción:

```sql
CREATE DATABASE "MascotaCare";
```

Si ya existe, omite la creación. Desde `MascotaCare/`, aplica el esquema:

```bash
psql -h localhost -p 5432 -U postgres -d MascotaCare -v ON_ERROR_STOP=1 -f server/db/schema.sql
```

Ajusta host, puerto y usuario a tu instalación. También puedes ejecutar `server/db/schema.sql` desde pgAdmin conectado a esa base de datos.

El script crea las tablas. Solo inserta a Ana García y sus datos de prueba si `Usuario` está vacía; una base de datos con usuarios existentes no recibe automáticamente la cuenta demo.

### 3. Servidor

Entra en `server/` y copia `.env.example` a `.env`:

```bash
cd server
```

PowerShell:

```powershell
Copy-Item -LiteralPath .env.example -Destination .env
```

Bash:

```bash
cp .env.example .env
```

Configura `.env`:

- `PORT`: puerto HTTP, por defecto `4000`.
- `DATABASE_URL`: conexión a tu PostgreSQL con usuario, contraseña, host, puerto y base de datos.
- `JWT_SECRET`: valor propio para firmar tokens, de al menos 32 caracteres y distinto en cada entorno. Puedes generarlo con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- `CORS_ORIGINS`: orígenes web autorizados separados por comas; para Expo web local usa `http://localhost:8081`. Las apps nativas no envían este origen.
- `JWT_EXPIRES_IN`: duración del token; el ejemplo utiliza `7d`.

Desde `MascotaCare/server/`, inicia la API para que dotenv lea ese `.env`:

```bash
npm run dev
```

También puedes usar `npm start`. Abre `http://localhost:4000/api/estado`: debe responder con `estado: "ok"`. Este endpoint solo verifica que la API está encendida. Para comprobar PostgreSQL, registra una cuenta o inicia sesión y consulta sus datos.

### 4. Frontend y dispositivos

En otra terminal, desde `MascotaCare/`:

```bash
npm start
```

Pulsa `w` para web. También existen `npm run web`, `npm run android` y `npm run ios`; los destinos móviles requieren el entorno correspondiente.

La URL se puede configurar con `EXPO_PUBLIC_API_URL`, siguiendo las [variables de entorno de Expo](https://docs.expo.dev/guides/environment-variables/). Desde `MascotaCare/`, copia `.env.example` a `.env.local`, descomenta la variable y escribe la URL completa, incluyendo `/api`:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api
```

Cambia la IP por la del equipo de tu API y usa su puerto. Reinicia Expo después del cambio. Si omites la variable, `src/services/api.ts` utiliza estos valores:

| Destino | Host |
| --- | --- |
| Web en el mismo equipo | `localhost`. |
| Emulador Android estándar | `10.0.2.2`. |
| Simulador iOS en el equipo de la API | `localhost`. |
| Teléfono o tablet físicos | IP LAN del equipo de la API, por ejemplo `192.168.1.20`. |

En dispositivos físicos, define la IP y el puerto mediante `EXPO_PUBLIC_API_URL`. Equipo y dispositivo deben comunicarse en la red y el puerto debe ser accesible. Si cambias `PORT` en el servidor, utiliza el mismo puerto en la URL del frontend.

## Modo demostración

- **Correo:** `ana.garcia@email.com`.
- **Contraseña:** `123456`.

Si falla la conexión durante el acceso con estas credenciales, la app puede cargar mocks. Un rechazo de credenciales del servidor no habilita ese acceso alternativo. Crear cuentas requiere API activa.

Las fechas de los mocks están fijadas en septiembre de 2026 y pueden aparecer vencidas. El seed SQL utiliza fechas relativas a su inserción. El modo demo también guarda y recupera una copia independiente, pero no acredita consumo real de API.

## Uso en tablet

La app permite orientación vertical y horizontal. Con al menos 1000 unidades de ancho disponible y escala de fuente de hasta 1,5, la navegación pasa al lateral izquierdo. En ventanas más estrechas o con texto mayor vuelve a la barra inferior.

Inicio, agenda, ficha de salud, perfil y recordatorios distribuyen el contenido en dos columnas cuando hay espacio. Los formularios de mascota y visita también se ajustan al ancho disponible. Con texto ampliado se prioriza una sola columna para mantener la legibilidad. Girar la pantalla no borra los campos que estás editando.

Para probar un cambio de orientación en Expo Go, cierra y vuelve a abrir el proyecto después de cambiar `app.json`, y activa el giro automático en la tablet. En una aplicación instalada mediante APK es necesario generar una nueva compilación para aplicar cambios en la orientación nativa.

## Comprobar el código

Desde `MascotaCare/`:

```bash
npm run lint
npx tsc --noEmit
npm test --prefix server
```

Las pruebas del servidor recorren rutas HTTP y sustituyen PostgreSQL; no verifican una base de datos real. El lint de Expo tiene como alcance predeterminado el frontend.

Para los veinte scripts del frontend en PowerShell:

```powershell
$falloPruebas = $false
Get-ChildItem -LiteralPath scripts -Filter 'test-*.cjs' | ForEach-Object {
    node $_.FullName
    if ($LASTEXITCODE -ne 0) { $falloPruebas = $true }
}
if ($falloPruebas) { throw 'Fallaron pruebas del frontend.' }
```

Cubren agenda, historial, carnet, estados, guardado y reintento, peso, recordatorios, selectores y tratamientos. `test-api-estados.cjs` añade URL configurable, BIGINT, carga atómica, errores, reintento, sesiones y demo, con respuestas simuladas y una comprobación HTTP local. `test-storage.cjs` cubre recuperación, aislamiento, formato, errores, concurrencia y borrado; también utiliza la implementación web real de AsyncStorage con un localStorage de prueba. `test-flujo.cjs` ejecuta los servicios, hook, contexto y presentación con transportes simulados: verifica recuperación tras reinicio, errores y reintentos separados, respuestas vacías, aislamiento, operaciones tardías, confirmaciones frente a consultas pendientes y conservación de ediciones locales. En una instalación nueva, Expo debe generar `expo-env.d.ts`; si TypeScript no reconoce la importación CSS, inicia Expo antes de repetir la comprobación.

## Carga y errores de datos

Después de autenticar, un `useEffect` recupera la copia del usuario antes de consultar o guardar. Si contiene datos, las pantallas los muestran con su fecha mientras se consulta la API. Sin copia utilizable, permanecen ocultas durante la carga inicial. Las consultas de mascotas, citas y recordatorios se ejecutan en paralelo y se publican juntas.

Una respuesta correcta actualiza las listas y guarda una nueva copia. Si es vacía, reemplaza los datos remotos obsoletos y habilita los mensajes de vacío. Una copia vacía no muestra vacío durante la consulta inicial. Las entidades con ediciones locales se conservan en memoria, incluso si ya no aparecen en la respuesta; su copia de API sí refleja la respuesta remota.

Un error de API conserva los datos disponibles y ofrece Reintentar; sin datos, también permite Cerrar sesión. Un error al guardar muestra un aviso independiente y permite Guardar copia sin consultar la API ni repetir un cambio ya confirmado. Actualizar vuelve a consultar; los botones se deshabilitan mientras hay una consulta o guardado pendientes.

Las pantallas comparten este aviso desde `src/app/_layout.tsx`; no necesitan consultar ni guardar por separado.
El cliente distingue error de conexión, HTTP, respuesta inválida, cancelación y tiempo de espera de 15 segundos por solicitud. Los IDs BIGINT conservan su precisión. Cambiar o cerrar sesión invalida las respuestas pendientes. Los errores al consultar datos de una cuenta real no cargan mocks; el modo demo solo se activa por un fallo de conexión durante el acceso con sus credenciales y se identifica en la interfaz.

## Servicio de caché local

El hook `src/hooks/use-carga-datos.ts` utiliza `src/services/storage.ts`. Mantiene una instantánea de respuestas remotas separada de las listas visibles; `src/utils/datos-locales.ts` conserva las entidades editadas durante la sesión. Crear o editar datos locales no los incorpora a la copia de API.

- `guardarCache(destino, datos)` devuelve la instantánea guardada o rechaza con `ErrorStorage`.
- `leerCache(destino)` devuelve `disponible`, `ausente`, `corrupta`, `incompatible` o `error`. Solo `disponible` incluye datos utilizables.
- `eliminarCache(destino)` elimina únicamente esa clave; un fallo rechaza con `ErrorStorage`.
- El destino contiene `usuarioId` y `origen` (`api` o `demo`). Un destino inválido rechaza sin acceder al almacenamiento.
- La clave es `petcore:cache:v1:<origen>:usuario:<id>`. IDs seguros numéricos y sus equivalentes en texto comparten la misma clave; BIGINT grandes conservan su precisión.
- La instantánea contiene versión, propietario, origen, fecha de actualización y las tres listas. Se valida antes de guardar y después de leer.
- Se guardan los campos de las respuestas actuales de mascotas y citas, y los campos de recordatorios, incluidas las opciones de repetición cuando existen. No incluye sesión, tokens, contraseñas, adjuntos locales ni las colecciones clínicas, que se recuperan desde la API al actualizar los datos.
- Las operaciones de una clave se ejecutan en orden; usuarios u orígenes distintos pueden operar simultáneamente. Una escritura captura sus datos al solicitarla.
- Una lectura corrupta o incompatible no borra automáticamente el contenido. El hook informa fallos de recuperación o guardado en `estadoDatos.errorCache` sin descartar los datos disponibles.

El contexto inicia la recuperación con el ID autenticado y el origen. Después de una consulta correcta, el hook guarda la instantánea. Un recordatorio confirmado por el servidor actualiza esa instantánea; una consulta iniciada antes de la confirmación no la deshace. Cerrar sesión limpia datos visibles e invalida operaciones pendientes, conservando la copia para el próximo acceso.

La recuperación no autentica: una cuenta real requiere API disponible al iniciar sesión. Para probar reutilización tras reiniciar, vuelve a iniciar sesión; para probar la conservación ante una falla, detén la API después del acceso y pulsa Actualizar. Verás el error junto a los datos disponibles; al iniciar la API y pulsar Reintentar se actualizan las listas y la copia.

Desde `MascotaCare/`, puedes probar este servicio por separado:

```bash
node scripts/test-storage.cjs
node scripts/test-flujo.cjs
```

## Estado del avance 2

| Requisito | Estado |
| --- | --- |
| Hooks con utilidad real | Cumplido: `useState` en formularios/datos y `useEffect` en vencimientos. |
| API: obtener, procesar y mostrar | Implementado en código: cliente HTTP, contexto y agenda. |
| Carga, error y vacío | Implementado: consulta atómica, indicador de carga, error con reintento y vacío después de una respuesta correcta. |
| AsyncStorage | Implementado y probado: lectura, guardado y reutilización por usuario dentro de la app. |
| Flujo integrado | Implementado y probado en `flujo`: recuperación, API, interfaz y persistencia coordinadas. |
| README y evidencias | Documentación actualizada; evidencias del flujo completo pendientes. |

## Evidencias del funcionamiento

Todavía no se han incorporado capturas o video del avance 2. Las pruebas automatizadas acompañan la verificación, pero no sustituyen la demostración con API real y recuperación local.

La rama de evidencias añadirá archivos en `docs/evidencias/` en la raíz y los enlazará aquí. Debe mostrar:

1. Obtención de datos de API con PostgreSQL activo.
2. Datos procesados en Inicio o Agenda.
3. Indicador de carga.
4. Error de consulta y reintento.
5. Vacío de un usuario sin datos.
6. Recuperación de AsyncStorage tras cerrar y abrir la app.
7. Actualización de los datos guardados tras otra consulta de API.

Cada evidencia debe indicar plataforma, pasos, resultado y si utiliza API, caché o demo. Consulta el [plan por ramas](../docs/PLAN-DESARROLLO.md).


### Datos de mascota y ficha de salud

Añadir mascota y editar Datos de salud usan `src/components/PetDataFields.tsx`:
tipo de animal (Perro, Gato u Otro), edad aproximada o nacimiento, sexo y peso.
Alergias y condiciones son opcionales y pueden completarse después en la ficha.
El peso es opcional; si se introduce, crea la medición del día. El seguimiento
permite registrar otra fecha o corregirla, conservando como peso actual la
medición más reciente. Estos datos se guardan en PostgreSQL en una sesión real;
el modo demostración los conserva solo durante la sesión.

Para una base de datos existente, desde `server` ejecutar `npm run db:migrate`
y reiniciar la API. La migración añade columnas sin borrar mascotas.
Las instalaciones nuevas ya incluyen las columnas en `server/db/schema.sql`.
`npm run test:salud` desde `server`, con la API local levantada, comprueba el alta,
la edición y recarga de la ficha y el historial de peso. Crea una cuenta temporal
y elimina sus datos al terminar. `npm test` ejecuta las pruebas HTTP sin PostgreSQL.

## Fotos de perfil y mascotas

Se puede subir, cambiar o quitar una foto desde Editar perfil, Añadir mascota,
Datos de salud y el detalle de la mascota. `PhotoField` utiliza `seleccionarFoto`
para abrir la galería, recortar al centro y convertir a JPEG cuadrado de hasta
512 píxeles y 512 KiB. Se envía como data URI, sin depender de rutas temporales.
Cancelar la selección conserva la foto actual. Los botones se bloquean mientras
se prepara o guarda y los errores permiten reintentar.

La API valida la foto y PostgreSQL conserva `imagen` en columnas TEXT de usuarios
y mascotas. Para bases existentes ejecutar `npm run db:migrate` en `server`;
la migración `006-fotos.sql` conserva los datos actuales. Las fotos se recuperan
al volver a acceder; en demo se conservan en los datos de demostración.
`node scripts/test-fotos.cjs` comprueba selección, conversión, errores y recarga.
En `server`, `npm run test:fotos` comprueba el flujo con la API local iniciada.

## Catálogo de razas en español

Añadir mascota y Editar datos de salud utilizan `BreedField`: lista con búsqueda
para Perro o Gato y opciones Mestizo y Otra raza. Otro permite entrada manual.
El cliente consulta `GET /api/razas?especie=Perro` o `Gato` en la API propia.
El servidor consulta Wikidata, acepta solamente etiquetas en español y conserva
el catálogo en memoria durante 24 horas. No requiere clave de API.
Si falla la consulta se puede reintentar o introducir la raza manualmente.
`test-razas.cjs` y las pruebas del servidor verifican catálogo, idioma, búsqueda,
reintentos y cancelación.

## Agenda de cuidados

La agenda agrupa los cuidados por día y distingue vencidos, hoy y próximas fechas.
Los filtros de periodo, tipo y mascota se combinan, muestran recuentos y permiten
restablecer la selección. Los botones distinguen acciones principales, edición
y cancelación. Las tomas futuras no permiten marcarse antes de tiempo.
`test-agenda-ui.cjs` comprueba filtros, grupos y acciones de la interfaz.
La navegación de las cuatro pestañas utiliza el contrato de Expo Router SDK 58;
`test-navegacion.cjs` comprueba eventos, navegación y disposición de tableta.

## Navegación por secciones de salud

La portada muestra el resumen de la mascota y cinco tarjetas: Datos de salud,
Peso, Vacunas y desparasitación, Tratamientos e Historial de salud.
Cada tarjeta abre `/salud/[seccion]` con el ID de la mascota. Al volver se conserva
la mascota seleccionada. En tableta aparece un menú lateral; en móvil se muestra
solamente la sección elegida. Los módulos conservan sus funciones de edición,
registro, documentos y guardado.

`HealthEditProvider` avisa antes de abandonar o cancelar formularios modificados;
permite seguir editando o descartar el borrador y bloquea la navegación durante
el guardado. `test-salud-secciones.cjs` comprueba los cinco accesos, IDs BIGINT,
resúmenes, confirmación y bloqueo de navegación.

## Apariencia

En **Perfil / Configuración / Apariencia** se puede elegir **Claro**, **Oscuro** o **Automático**.
Automático sigue el tema del dispositivo. La preferencia se guarda con AsyncStorage
en el dispositivo y se mantiene al reiniciar o cerrar sesión.
`AppearanceProvider` comparte la paleta semántica con pantallas, formularios,
menús, avisos y selectores de fecha. También adapta la navegación y la barra de
estado. Si falla el almacenamiento, la selección sigue aplicada durante la sesión
y Configuración permite volver a seleccionarla para reintentar.

`node scripts/test-apariencia.cjs` verifica recuperación, persistencia, cambios
del sistema, escrituras sucesivas, errores y contraste de texto en ambos temas.

### APF3: cámara

En perfil, mascotas y comprobantes del carnet se puede elegir la galería o tomar
una foto con la cámara en Android/iOS. Cancelar conserva la imagen anterior.
Los comprobantes mantienen su proporción para no recortar el documento.
En web se conserva la selección de archivos; la cámara se prueba en el teléfono.
El mensaje nativo de cámara se configura en `app.json`; cambiarlo requiere una
nueva compilación de la app instalada (Expo Go utiliza sus propios permisos).

### APF3: permisos

Perfil / Configuración muestra el estado de cámara y notificaciones. Los permisos se solicitan
solo al pulsar Permitir o Tomar foto. Un rechazo conserva el flujo de galería;
un bloqueo ofrece abrir Ajustes. Al regresar a la app se consulta el estado otra
vez. El selector de galería utiliza el acceso limitado del selector del sistema,
sin solicitar acceso general a toda la biblioteca. La web explica qué funciones
requieren Android/iOS sin intentar cargar notificaciones nativas.

### APF3: notificaciones locales

Perfil / Configuración / Avisos de cuidados permite activar o desactivar los avisos para la cuenta
y el dispositivo, consultar el número programado y enviar una prueba de 5 segundos.
La preferencia se conserva con AsyncStorage, separada para API y demo.
Las citas programan hasta cuatro avisos con el nombre del usuario y el de la mascota.
Se envían 24 horas antes, el mismo día a las 09:00 (o a la hora de la cita si es
más temprano), 30 minutos antes y a la hora de la cita, con el mensaje
«Hola Ana, es hora de la cita de Milo». Se omiten los horarios pasados y se unifican
los coincidentes. Posponer el recordatorio vinculado reemplaza estos avisos por
el horario elegido. Las dosis pendientes y los demás recordatorios conservan
su horario y los cuidados sin hora avisan a las 09:00 locales. Se retiran los
avisos de cuidados completados o cancelados. Se utiliza el permiso de
notificaciones del dispositivo.

Un sincronizador compara los avisos reales del sistema con la agenda, actualiza
las fechas y cancela los obsoletos al editar, completar, eliminar o cerrar sesión.
Solo modifica avisos identificados como propios de PetCore. Sus operaciones se
serializan para evitar que una respuesta antigua reprograme avisos de otra cuenta.
Al tocar un aviso se abre el cuidado actual, después de autenticar la cuenta
correcta; un cuidado completado o eliminado muestra un estado informativo.

Se programan los próximos 50 avisos y se renueva la lista al cambiar los datos,
al regresar a primer plano y cada minuto mientras la app está activa. Los
recordatorios repetidos avanzan al completarlos, como en la agenda. En Android,
las tomas y el aviso a la hora de la cita usan `alarmClock` cuando el usuario permite Alarmas y recordatorios.
Este permiso se solicita desde Configuración y requiere el APK actualizado.
Los demás avisos y los horarios precisos sin ese permiso usan `bestEffort`, cuya entrega
puede retrasarse por ahorro de batería. Configuración muestra los próximos
avisos confirmados mediante la programación real del dispositivo. Un aviso
que Android mantiene pendiente de entregar se conserva hasta 24 horas después
de su horario si el cuidado sigue activo. Completarlo o cancelarlo lo retira.
No hay notificaciones push ni programación web. Los avisos ya programados los
entrega el sistema aunque la app no esté abierta; la reposición de los siguientes
requiere volver a abrir la app.

Las pruebas `test-permisos.cjs` y `test-avisos-locales.cjs` utilizan adaptadores
simulados y verifican aceptación, rechazo, bloqueo, aislamiento, concurrencia,
reintento, cambios de fecha, preferencias y apertura de cuidados. La prueba
real de cámara y recepción fuera de la app debe realizarse en Android/iOS.
Consulta el protocolo de evidencias en `../docs/APF3.md`.

### Compatibilidad de avisos con Expo Go SDK 58

La entrada general de expo-notifications 58.1.6 importa funciones push como
TopicSubscriptionModule, que pueden no existir en el binario de Expo Go.
`services/notificaciones-locales-api.ts` agrupa exclusivamente las entradas
locales de permisos, programación, presentación y recepción. No se modifican
los archivos de node_modules. `test-notificaciones-expo-go.cjs` recorre las
dependencias reales de Android/iOS y comprueba que esta API no carga módulos
push; debe mantenerse al actualizar la dependencia. Un error temporal al
consultar permisos no borra la preferencia de avisos y se limpia al reintentar.

## Tipos de visita y salud independiente

Al crear o editar una visita se puede elegir consulta por malestar, control preventivo,
vacunación, desparasitación, seguimiento u otro. La agenda, el historial y los avisos
conservan ese tipo; las citas antiguas se mantienen como `otro`, sin deducir su motivo.
Los estados visibles de una visita son Programada, Realizada y Cancelada; se conservan
los valores antiguos de API para compatibilidad. Crear o completar visitas nunca cambia
la salud de la mascota ni registra por sí solo una aplicación en el carnet.

Tras completar una vacunación o desparasitación, se ofrece abrir el carnet con la
mascota, el tipo y la fecha de la visita. El usuario confirma los datos de la aplicación.
La migración incremental `server/db/migrations/007-tipos-visita.sql` debe aplicarse
antes de ejecutar esta versión contra una base existente. No modifica estados de salud
ni reclasifica citas antiguas por su título.
