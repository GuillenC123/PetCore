# PETCORE

Aplicación para que los dueños organicen la salud y los cuidados de sus mascotas. El nombre visible de instalación es **PETCORE**, con un icono de huella de perro. La carpeta y el `slug` técnico de Expo conservan `MascotaCare`. El frontend está desarrollado con React Native, Expo y TypeScript. El proyecto también incluye una API con Express y una base de datos PostgreSQL.

[Video demostrativo](https://youtu.be/1vvpza_j6tY) · [Documentación técnica y entrega final](../docs/ENTREGA-FINAL.md).

El equipo confirmó que la app ya fue probada y que el video fue realizado. Esta guía describe el funcionamiento actual; el [plan del avance 2](../docs/PLAN-DESARROLLO.md) se conserva como antecedente histórico.

## ¿Qué contiene?

- **Inicio:** resumen de mascotas, citas y recordatorios pendientes.
- **Mascotas y ficha de salud:** registro, detalle, nacimiento o edad aproximada, sexo, alergias y condiciones.
- **Agenda:** visitas, tomas de medicamentos y recordatorios, con filtros por mascota y fecha. Con la API conectada, crear, editar, cancelar y completar visitas se guarda en la cuenta.
- **Recordatorios:** crear, editar, completar, posponer y repetir tareas diarias, semanales o mensuales, desde la campana o la agenda.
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
| Fotos de perfil, mascotas y comprobantes del carnet | Guardado mediante la API en cuentas reales; excluidos de la caché local de respuestas. |
| PDF e imágenes adjuntas del historial | PostgreSQL (`AdjuntoHistorial`), con acceso por propietario, recuperación y borrado; en demo son temporales. |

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

PostgreSQL debe estar instalado y su servicio en ejecución. Entrar en `server/` no inicia PostgreSQL: esa carpeta contiene la API que se conecta a la base de datos.

En `psql` o pgAdmin, con permiso para crear bases de datos y fuera de una transacción:

```sql
CREATE DATABASE "MascotaCare";
```

Si ya existe, omite la creación. Desde `MascotaCare/`, aplica el esquema:

```bash
psql -h localhost -p 5432 -U postgres -d MascotaCare -v ON_ERROR_STOP=1 -f server/db/schema.sql
```

Ajusta host, puerto y usuario a tu instalación. También puedes ejecutar `server/db/schema.sql` desde pgAdmin conectado a esa base de datos.

Para el comando anterior no necesitas hacer `cd server`, porque se ejecuta desde `MascotaCare/`. Si ya estás en `MascotaCare/server/`, la ruta cambia a `db/schema.sql`:

```bash
psql -h localhost -p 5432 -U postgres -d MascotaCare -v ON_ERROR_STOP=1 -f db/schema.sql
```

Son dos alternativas para aplicar el mismo esquema; utiliza solo la que corresponda a tu carpeta actual.

El script crea las tablas. Solo inserta a Ana García y sus datos de prueba si `Usuario` está vacía; una base de datos con usuarios existentes no recibe automáticamente la cuenta demo.

### 3. Servidor

Desde `MascotaCare/`, entra en `server/` y copia `.env.example` a `.env` si todavía no lo tienes configurado:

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

Para actualizar una base existente, con PostgreSQL encendido y `.env` configurado, ejecuta las migraciones desde `MascotaCare/server/`:

```bash
npm run db:migrate
```

Desde `MascotaCare/server/`, inicia la API para que dotenv lea ese `.env`:

```bash
npm run dev
```

También puedes usar `npm start`. Abre `http://localhost:4000/api/estado`: debe responder con `estado: "ok"`. Este endpoint solo verifica que la API está encendida. Para comprobar PostgreSQL, registra una cuenta o inicia sesión y consulta sus datos.

En esta guía, `npm run dev` y `npm run db:migrate` se ejecutan dentro de `server/`. Si estás en la raíz del repositorio (`PetCore/`), entra directamente con `cd MascotaCare/server`.

### 4. Frontend y dispositivos

En otra terminal, desde `MascotaCare/`:

```bash
npm start
```

Pulsa `w` para web. También existen `npm run web`, `npm run android` y `npm run ios`; los destinos móviles requieren el entorno correspondiente.

La dirección puede configurarse desde **Configurar servidor**, en el inicio de sesión, usando Probar conexión y Guardar dirección. Esa selección se conserva en AsyncStorage y tiene prioridad sobre el valor predeterminado. Cambiar de servidor requiere cerrar sesión; la caché de cuentas reales se separa también por servidor.

Para establecer el valor predeterminado del frontend de desarrollo se puede usar `EXPO_PUBLIC_API_URL`, siguiendo las [variables de entorno de Expo](https://docs.expo.dev/guides/environment-variables/). Desde `MascotaCare/`, copia `.env.example` a `.env.local`, descomenta la variable y escribe la URL completa, incluyendo `/api`:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api
```

Cambia la IP por la del equipo de tu API y usa su puerto. Reinicia Expo después del cambio. Si hay una dirección guardada desde la app, actualízala también. Las direcciones recomendadas por destino son:

| Destino | Host |
| --- | --- |
| Web en el mismo equipo | `localhost`. |
| Emulador Android estándar | `10.0.2.2`. |
| Simulador iOS en el equipo de la API | `localhost`. |
| Teléfono o tablet físicos | IP LAN del equipo de la API, por ejemplo `192.168.1.20`. |

Sin variable ni dirección guardada, el código utiliza `10.0.2.2` en Android y `localhost` en los demás destinos. En dispositivos físicos configura la IP real del backend mediante Configurar servidor o el valor predeterminado de desarrollo. Equipo y dispositivo deben comunicarse en la red y el puerto debe ser accesible. Si cambias `PORT`, utiliza el mismo puerto en la URL del frontend.

<a id="conexion-del-apk-con-el-backend"></a>

### Conexión del APK con el backend

El APK no necesita Expo ni Metro abiertos para ejecutarse. El backend y PostgreSQL sí deben estar disponibles para iniciar sesión y consultar o guardar datos de cuentas reales.

1. Enciende el servicio de PostgreSQL e inicia la API desde `MascotaCare/server/` con `npm run dev`.
2. Comprueba que la tablet puede acceder al equipo del backend y al puerto configurado, normalmente `4000`.
3. En el inicio de sesión, pulsa **Configurar servidor** e introduce `http://IP_DEL_EQUIPO:4000/api`, sustituyendo `IP_DEL_EQUIPO` por la IP real de esa computadora.
4. Pulsa **Probar conexión** y después **Guardar dirección**. La prueba comprueba `/api/estado`; no consulta PostgreSQL ni guarda la dirección por sí sola.
5. Vuelve al inicio y accede con una cuenta de esa API. Para cambiar de servidor con una sesión abierta, ciérrala primero.

Si cambia la IP del equipo, actualiza esa dirección sin recompilar el APK. `localhost` en la tablet se refiere a la propia tablet. Una API pública con dirección HTTPS estable requiere desplegar también el backend; subir solo PostgreSQL no elimina la dependencia de la computadora que lo ejecuta.

### Compilar un APK Android

Desde la raíz del repositorio:

```bash
cd MascotaCare
npm install
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview-local
```

El perfil de `eas.json` genera un APK de distribución interna, no una publicación en Google Play. Incluye una URL LAN predeterminada ilustrativa; la selección guardada en Configurar servidor permite usar la dirección real. `app.config.ts` habilita HTTP para ese perfil y declara el permiso de alarmas precisas. `.easignore` excluye servidor, variables locales, claves y adjuntos del archivo enviado a EAS.

Se generó el APK `PETCORE-v8.apk`, versión interna Android **8**, con paquete `com.petcore.mascotacare`. Se instala como **PETCORE**, con icono de huella de perro; conserva los adjuntos persistentes y el inicio de sesión sin credenciales demo visibles. La [identificación del instalador](../docs/ENTREGA-FINAL.md#identificacion-del-instalador-final) registra el build, el código compilado y su SHA-256. Puede instalarse sobre la versión anterior conservando el paquete y la firma. Las credenciales de Expo y los requisitos del servicio de compilación se configuran en el entorno de quien genera el build.

## Nombre e iconos de instalación

`app.json` y `app.config.ts` declaran **PETCORE** como nombre visible. El paquete Android `com.petcore.mascotacare` y la firma de compilación mantienen la identidad de instalación para actualizar sobre versiones anteriores.

Los iconos utilizan la huella `paw` de Ionicons, ya utilizada en la interfaz, sobre un fondo verde azulado. Se incluyen icono general, capas adaptativas de Android, máscara monocroma para iconos temáticos, favicon e imagen de inicio. El icono general es PNG RGB de 1024 × 1024; las capas de la huella y la imagen de inicio tienen transparencia.

Para regenerar los archivos desde `MascotaCare/`, con Python, Pillow y las dependencias npm instaladas:

```bash
python scripts/generar-iconos.py
```

El script utiliza la fuente incluida en `@expo/vector-icons`; no requiere servicios externos para crear los iconos. Cambiar estos recursos o el nombre de instalación requiere compilar y distribuir otro APK.

## Modo demostración

- **Correo:** `ana.garcia@email.com`.
- **Contraseña:** `123456`.

Si falla la conexión durante el acceso con estas credenciales, la app puede cargar mocks. Un rechazo de credenciales del servidor no habilita ese acceso alternativo. Crear cuentas requiere API activa.

Las fechas de los mocks están fijadas en septiembre de 2026 y pueden aparecer vencidas. El seed SQL utiliza fechas relativas a su inserción. El modo demo también guarda y recupera una copia independiente, pero no acredita consumo real de API.

## Uso en tablet

La app permite orientación vertical y horizontal. Con al menos 1000 unidades de ancho disponible y escala de fuente de hasta 1,5, la navegación pasa al lateral izquierdo. En ventanas más estrechas o con texto mayor vuelve a la barra inferior.

Inicio, agenda, ficha de salud, perfil y recordatorios distribuyen el contenido en dos columnas cuando hay espacio. Los formularios de mascota y visita también se ajustan al ancho disponible. Con texto ampliado se prioriza una sola columna para mantener la legibilidad. Girar la pantalla no borra los campos que estás editando.

Para probar un cambio de orientación en Expo Go, cierra y vuelve a abrir el proyecto después de cambiar `app.json`, y activa el giro automático en la tablet. En una aplicación instalada mediante APK es necesario generar una nueva compilación para aplicar cambios en la orientación nativa.

<a id="comprobar-el-codigo"></a>

## Comprobar el código

Desde `MascotaCare/`:

```bash
npm run lint
npx tsc --noEmit
npm test --prefix server
```

Las pruebas del servidor recorren rutas HTTP y sustituyen PostgreSQL; no verifican una base de datos real. El lint de Expo tiene como alcance predeterminado el frontend.

Para ejecutar todos los scripts del frontend en PowerShell:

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
- La clave base es `petcore:cache:v1:<origen>:usuario:<id>`. En cuentas API se añade `:servidor:<URL codificada>` para separar los datos de distintos servidores. IDs seguros numéricos y sus equivalentes en texto comparten la misma clave; BIGINT grandes conservan su precisión.
- La instantánea contiene versión, propietario, origen, fecha de actualización y las tres listas. Se valida antes de guardar y después de leer.
- Se guardan los campos estructurados de mascotas, citas y recordatorios, incluidos datos clínicos de la mascota, tipos de visita y opciones de repetición. No incluye sesión, tokens, contraseñas, fotos, comprobantes ni adjuntos locales. Las imágenes se recuperan desde la API al actualizar los datos.
- Las operaciones de una clave se ejecutan en orden; usuarios u orígenes distintos pueden operar simultáneamente. Una escritura captura sus datos al solicitarla.
- Una lectura corrupta o incompatible no borra automáticamente el contenido. El hook informa fallos de recuperación o guardado en `estadoDatos.errorCache` sin descartar los datos disponibles.

El contexto inicia la recuperación con el ID autenticado y el origen. Después de una consulta correcta, el hook guarda la instantánea. Un recordatorio confirmado por el servidor actualiza esa instantánea; una consulta iniciada antes de la confirmación no la deshace. Cerrar sesión limpia datos visibles e invalida operaciones pendientes, conservando la copia para el próximo acceso.

La recuperación no autentica: una cuenta real requiere API disponible al iniciar sesión. Para probar reutilización tras reiniciar, vuelve a iniciar sesión; para probar la conservación ante una falla, detén la API después del acceso y pulsa Actualizar. Verás el error junto a los datos disponibles; al iniciar la API y pulsar Reintentar se actualizan las listas y la copia.

Desde `MascotaCare/`, puedes probar este servicio por separado:

```bash
node scripts/test-storage.cjs
node scripts/test-flujo.cjs
```

## Estado de la integración

| Requisito | Estado |
| --- | --- |
| Hooks con utilidad real | Cumplido: `useState` en formularios/datos y `useEffect` en vencimientos. |
| API: obtener, procesar y mostrar | Implementado en código: cliente HTTP, contexto y agenda. |
| Carga, error y vacío | Implementado: consulta atómica, indicador de carga, error con reintento y vacío después de una respuesta correcta. |
| AsyncStorage | Implementado y probado: lectura, guardado y reutilización por usuario dentro de la app. |
| Flujo integrado | Implementado y probado en `flujo`: recuperación, API, interfaz y persistencia coordinadas. |
| Cámara, permisos y avisos locales | Integrados con formularios, agenda, preferencias y navegación. |
| Pruebas y video | Realizados según confirmación del equipo; video enlazado en la sección siguiente. |
| Documentación final | Arquitectura, instalación, persistencia, build y límites en la guía y en `docs/ENTREGA-FINAL.md`. |

## Evidencias del funcionamiento

El equipo confirmó el 1 de diciembre de 2026 que la app ya fue probada y que existe un video demostrativo:

- [Ver demostración de PetCore en YouTube](https://youtu.be/1vvpza_j6tY).
- [Registro de pruebas, evidencias y entrega](../docs/ENTREGA-FINAL.md#pruebas-y-evidencias).

La revisión automatizada actual terminó con **22 scripts del frontend y 107 pruebas del backend correctos**. La prueba adicional `npm run test:adjuntos`, ejecutada desde `server/`, verificó PostgreSQL real, reinicio de API, nuevo acceso, permisos y eliminación. Las suites con simulaciones complementan las pruebas funcionales de la app. El enlace del video fue proporcionado por el equipo y corresponde a su demostración previa, no a una grabación nueva de esta ampliación.

Para organizar la sustentación se pueden señalar en la grabación estos aspectos, cuando correspondan al contenido mostrado:

1. Obtención de datos de API con PostgreSQL activo.
2. Datos procesados en Inicio o Agenda.
3. Indicador de carga.
4. Error de consulta y reintento.
5. Vacío de un usuario sin datos.
6. Recuperación de AsyncStorage tras cerrar y abrir la app.
7. Actualización de los datos guardados tras otra consulta de API.

Al describir cada evidencia conviene indicar plataforma, versión del APK y si utiliza API, caché o demo. El [plan por ramas](../docs/PLAN-DESARROLLO.md) es histórico; los límites y el estado actual están en la documentación de entrega final.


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
al volver a acceder; en demo permanecen en los datos de la sesión.
`node scripts/test-fotos.cjs` comprueba selección, conversión, errores y recarga.
En `server`, `npm run test:fotos` comprueba el flujo con la API local iniciada.

## Adjuntos persistentes del historial

El historial permite adjuntar **PDF, JPEG, PNG y WebP** a citas realizadas, aplicaciones del carnet, tratamientos y observaciones. Los archivos se guardan en PostgreSQL como `BYTEA`, en `AdjuntoHistorial`, asociados a la mascota y a la clave del evento. No se guardan como rutas del teléfono ni se sirven mediante enlaces públicos.

- Hasta **3 archivos por selección**, **5 MiB en total por selección** y **20 adjuntos por mascota**.
- La API valida nombre, tipo, firma del contenido y tamaño; comprueba que el evento pertenece a la mascota y que esta pertenece al usuario autenticado.
- La subida es transaccional. La interfaz espera la confirmación del servidor antes de informar del guardado. Un fallo conserva la lista anterior.
- Las listas de mascotas incluyen solo los metadatos de los adjuntos. Al abrirlos se descarga el contenido con JWT: las fotos se amplían y los PDF se abren o comparten en móvil y se descargan en web.
- Eliminar un adjunto requiere confirmación. Eliminar la mascota elimina sus archivos mediante la relación con borrado en cascada.
- Los metadatos y contenidos de estos archivos no se incorporan a AsyncStorage. Para recuperarlos y abrirlos se requiere conexión a la API. En móvil, compartir un PDF crea una copia en la caché privada del dispositivo para el visor externo.
- En demo los archivos se conservan solo durante la sesión. Los adjuntos temporales de versiones antiguas deben volver a seleccionarse para guardarse permanentemente.

Para actualizar una base existente, desde `MascotaCare/server/`, con PostgreSQL encendido y `.env` configurado:

```bash
npm run db:migrate
npm run dev
```

La migración `008-adjuntos-historial.sql` crea la tabla y su índice sin borrar los datos existentes. Las instalaciones nuevas incluyen lo mismo en `db/schema.sql`. Para reproducir las comprobaciones:

```bash
# Desde MascotaCare/
node scripts/test-adjuntos.cjs
# Desde MascotaCare/server/, con PostgreSQL disponible
npm run test:adjuntos
```

La prueba real levanta una API temporal y crea cuentas propias que elimina al terminar. El frontend declara `expo-file-system` 58.0.12 para leer archivos nativos y preparar las copias de PDF; se utiliza la API asíncrona de SDK 58. Los APK desde la versión 7 incorporan esta ampliación, incluida la versión 8 actual. El backend debe ejecutar el código actualizado y la migración 008.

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
real de cámara y recepción fuera de la app corresponde a Android/iOS. El equipo
confirmó la realización de pruebas y del video; el protocolo sirve para repetir
escenarios. Consulta la [documentación APF3](../docs/APF3.md).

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
