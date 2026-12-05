# PETCORE: documentación técnica y entrega final

Actualización documental: 5 de diciembre de 2026. Rama de integración: `dev`.

## Propósito y alcance

PetCore permite a los propietarios organizar los datos y cuidados de sus
mascotas: ficha de salud, peso, carnet, tratamientos, citas y recordatorios.
La agenda centraliza lo pendiente y las notificaciones locales recuerdan sus
horarios. La aplicación contempla Android, iOS y web; el build instalable
generado para la entrega es Android.

El alcance corresponde a la organización de cuidados por el propietario.
Crear una cita no representa una reserva confirmada por una clínica externa.
La app no realiza diagnósticos ni registra automáticamente una vacuna por el
solo hecho de completar una visita.

## Arquitectura y responsabilidades

```text
Pantallas y componentes de React Native
             ↓
Contextos, hooks y utilidades de dominio
             ↓
Cliente HTTP con fetch → API Express → PostgreSQL
             ↕
Caché y preferencias con AsyncStorage

Agenda → cálculo de avisos → sincronizador → notificaciones del dispositivo
Formulario de foto → permisos → cámara/galería → procesamiento → API
```

| Capa | Implementación | Responsabilidad |
| --- | --- | --- |
| Interfaz | `src/app`, `src/components`, Expo Router | Navegación, formularios, secciones de salud, estados y diseño adaptable. |
| Estado | `AuthContext`, `useCargaDatos` | Sesión, consultas coordinadas, operaciones de datos y conservación de cambios. |
| Configuración | `AppearanceContext`, `ServerContext` | Tema, dirección de API y persistencia de preferencias. |
| Dominio | `src/utils` | Agenda, historial, peso, carnet, tratamientos, validaciones y horarios de avisos. |
| Servicios | `src/services` | HTTP, caché, imágenes, permisos y adaptadores nativos. |
| Backend | `server/src` | Autenticación, validación, propiedad de datos y operaciones SQL. |
| Datos | `server/db` | Esquema y migraciones de PostgreSQL. |

Las rutas de esta tabla son relativas a `MascotaCare/`.

## Tecnologías utilizadas

- React Native 0.88.0, React 19.3.0, Expo SDK 58, TypeScript 6 y Expo Router.
- React Context, hooks y AsyncStorage 2.2.0 para estado, ciclo de vida y caché.
- `expo-image-picker` y `expo-image-manipulator` para cámara, galería y JPEG.
- `expo-notifications` para permisos, canales, programación y recepción local.
- Node.js, Express 4, PostgreSQL, `pg`, bcryptjs y JWT para la API propia.
- Wikidata, consultado desde el backend, para el catálogo de razas en español.
- ESLint, TypeScript, scripts con assertions y `node:test` para comprobaciones.
- EAS Build con perfil `preview-local` para el APK Android.

Las versiones declaradas están en `MascotaCare/package.json`; las dependencias
resueltas se conservan en el archivo de bloqueo.

## API y modelo de datos

La API utiliza el prefijo `/api`. La dirección del servidor es configurable
desde el inicio de sesión y se conserva en el dispositivo.

| Recurso | Operaciones principales |
| --- | --- |
| `/estado` | Estado de la API; no prueba por sí solo la conexión con PostgreSQL. |
| `/auth/registro`, `/auth/login`, `/auth/perfil` | Crear cuenta, autenticar y editar el perfil. |
| `/mascotas` | Consultar, crear, editar y eliminar mascotas. |
| `/mascotas/:id/pesos`, `/mascotas/:id/salud` | Guardar peso y datos clínicos. |
| `/mascotas/:id/adjuntos` | Subir un lote de archivos del historial con autenticación. |
| `/mascotas/:id/adjuntos/:adjuntoId` | Recuperar o eliminar el archivo verificando su propietario. |
| `/citas` | Consultar, crear, reprogramar y cancelar visitas. |
| `/citas/:id/completar` | Registrar la realización y actualizar su recordatorio asociado. |
| `/recordatorios` | Consultar, crear, editar, completar, posponer o eliminar cuando corresponda. |
| `/razas?especie=Perro`, `/razas?especie=Gato` | Catálogo de razas con etiquetas españolas. |

PostgreSQL contiene las tablas `Usuario`, `Mascota`, `CitaMedica`,
`Recordatorio` y `AdjuntoHistorial`. La mascota contiene campos clínicos e historial de peso; el
carnet, las observaciones y los tratamientos se almacenan como datos
estructurados JSONB. Los adjuntos se conservan como BYTEA con clave de evento
y borrado en cascada al eliminar la mascota. Los identificadores BIGINT se preservan sin convertirlos
a números JavaScript que puedan perder precisión.

Las rutas protegidas validan el JWT y filtran por propietario. El backend
valida entradas, utiliza SQL parametrizado y hashes bcrypt para contraseñas.
`DATABASE_URL` y `JWT_SECRET` se configuran en el servidor y no se incorporan
al frontend. Los archivos de ejemplo contienen valores ilustrativos.

## Persistencia y flujo integrado

1. El usuario se autentica contra la API; se establece la sesión en memoria.
2. La app recupera la caché de su usuario y servidor, separada del modo demo.
3. Consulta mascotas, citas y recordatorios; muestra carga, datos, error o vacío.
4. Una respuesta correcta actualiza la interfaz y la instantánea local.
5. Las operaciones de una cuenta real se guardan mediante la API y actualizan
   el estado confirmado. Un fallo informa del error sin afirmar que se guardó.
6. Las respuestas tardías de una sesión anterior se invalidan al salir.

| Información | Persistencia actual |
| --- | --- |
| Cuenta, perfil y fotos de usuario/mascotas | PostgreSQL mediante la API. |
| Mascotas, citas, recordatorios, ficha, peso y datos clínicos | PostgreSQL mediante la API en cuentas reales. |
| Caché de datos | AsyncStorage por usuario, origen y servidor; excluye sesión y archivos de imagen. |
| Apariencia y dirección del servidor | AsyncStorage del dispositivo. |
| Preferencia de avisos | AsyncStorage por cuenta; programación en el sistema operativo. |
| PDF e imágenes adjuntas del historial | PostgreSQL con acceso autenticado, independientes de la sesión; temporales en demo. |
| Sesión y JWT | Memoria; se requiere iniciar sesión de nuevo tras reiniciar la app. |

La caché admite datos clínicos estructurados, pero no fotos ni comprobantes.
Tampoco contiene los metadatos ni el contenido de los archivos del historial.
No equivale a un modo de escritura sin conexión: una cuenta real necesita
autenticarse y confirmar sus operaciones con el backend. El modo demo se
identifica como tal y utiliza datos independientes.

## Funciones nativas y experiencia de uso

La cámara se solicita al pulsar Tomar foto; un rechazo permite seguir con la
galería y un bloqueo ofrece Ajustes. Cancelar conserva la foto anterior.
Las imágenes se validan y comprimen antes de enviarlas.

Los avisos de citas se programan hasta cuatro veces: 24 horas antes, a las
09:00 del mismo día o a la hora de la cita si es anterior, 30 minutos antes
y a la hora exacta. Las tomas utilizan su propio horario. Se omiten fechas
pasadas y se unifican coincidencias.

En Android, las tomas y el aviso a la hora de la cita usan alarmas precisas
cuando el usuario permite Alarmas y recordatorios. Los demás avisos, o la
falta de ese acceso, utilizan `bestEffort`. No se pide permiso de calendario.
La [documentación APF3](APF3.md) detalla permisos, errores y sincronización.

La interfaz utiliza temas claro, oscuro y automático, componentes reutilizables,
animaciones y distribución adaptable a móvil/tablet. La ficha separa Datos de
salud, Peso, Vacunas y desparasitación, Tratamientos e Historial.

## Instalación, conexión y build

La [guía de instalación](../MascotaCare/README.md#ejecutar-el-proyecto) describe
los requisitos, PostgreSQL, el esquema, las variables de entorno y el inicio.

- Desde la raíz: `cd MascotaCare/server` para ejecutar el backend. Si ya estás
  en `MascotaCare/`, utiliza `cd server`.
- PostgreSQL debe tener su servicio en ejecución. `npm run dev` inicia la API,
  no el servicio de base de datos.
- Para una base nueva se aplica `server/db/schema.sql`; para actualizar una
  existente se ejecuta `npm run db:migrate` desde `server/` con `.env` preparado.
- El frontend de desarrollo se inicia con `npm start` en `MascotaCare/`.
- El APK funciona sin Metro/Expo abierto, pero no incluye la API ni PostgreSQL.
- En una red local se configura la IP real del backend mediante Configurar
  servidor, Probar conexión y Guardar dirección. `localhost` en una tablet
  apunta a la propia tablet, no a la computadora.

Se generó el APK con versión interna Android **8** y paquete
`com.petcore.mascotacare`. Su nombre visible es **PETCORE**, con un icono de
huella de perro sobre fondo verde azulado. Conserva los adjuntos persistentes,
los cuatro avisos de cita y el inicio sin credenciales demo visibles.
Para incorporar cambios futuros se genera y distribuye otro APK siguiendo la
[guía de compilación](../MascotaCare/README.md#compilar-un-apk-android).

No se registra como realizado un despliegue público en la nube o publicación
en Google Play. El APK constituye el build generado para el proyecto.

<a id="identificacion-del-instalador-final"></a>

### Identificación del instalador final

| Dato | Valor |
| --- | --- |
| Archivo | `PETCORE-v8.apk` |
| Versión interna Android | `8` |
| Nombre visible verificado | `PETCORE` |
| Código compilado | Commit `b58ca8a` de `dev`; persistencia implementada en `e6fa991`. |
| Tamaño | 103897847 bytes. |
| Build EAS | [Registro de compilación versión 8](https://expo.dev/accounts/jol25/projects/MascotaCare/builds/17000e51-27e9-48a2-8587-7f21a4bbe118). |
| Fecha de cierre | 5 de diciembre de 2026, America/Lima. |

SHA-256 del archivo distribuido:

```text
BBD0B13FD4CD2252F847D5BC5A4C28D6A8FB90D3DFB3D2B742BA55AB0D9DF8F7
```

La verificación del artefacto comprobó sus archivos esenciales y, mediante
AAPT2, el nombre nativo PETCORE y `versionCode` 8. También se extrajeron las
capas del icono adaptativo y monocromo del APK y se revisó la huella empaquetada.
La configuración y los recursos PNG pasaron las comprobaciones de dimensiones,
transparencia y lint. Las funciones de la versión 7 se conservan; esta revisión
de artefactos no equivale a una nueva grabación en tablet.

La entrega anterior fue `PetCore-final-v7.apk`, del 1 de diciembre de 2026,
con SHA-256 `8ED5988B8C0D341F472217DE050DEEA2EC1EE9AF94487BBC09C4BA60EEA0CECE`.
La versión 8 actualiza su nombre e iconos y permite instalarse sobre ella.

Instalar como actualización sobre la versión anterior, sin desinstalar. La
conexión guardada sigue siendo configurable desde el inicio de sesión. Para los
adjuntos, el backend debe ejecutar el código actualizado y la migración 008.

## Pruebas y evidencias

| Evidencia | Estado registrado |
| --- | --- |
| Prueba funcional de la app | Realizada según confirmación del equipo el 1 de diciembre de 2026. |
| Video demostrativo | [Video de PetCore en YouTube](https://youtu.be/1vvpza_j6tY), proporcionado por el equipo. |
| Pruebas automatizadas del frontend | 22 scripts `test-*.cjs` correctos en la revisión del 1 de diciembre de 2026. |
| Pruebas automatizadas del backend | 107 pruebas correctas con `npm test` en esa revisión. |
| Integración real de adjuntos | `npm run test:adjuntos`: contenido recuperado tras reiniciar API y acceder de nuevo, aislamiento entre cuentas, validación y borrado con PostgreSQL real. |
| Build | APK Android versión interna 8 generado, descargado y verificado; nombre PETCORE, icono de huella e identificación en la sección anterior. |

Las pruebas automatizadas utilizan adaptadores y sustituyen PostgreSQL en la
suite HTTP. No certifican por sí solas el comportamiento físico del dispositivo.
Las pruebas funcionales y el video fueron confirmados por el equipo. Al repetir
la demostración, registrar modelo, versión del sistema y versión del APK para
identificar el entorno utilizado.

La persistencia de adjuntos es una ampliación posterior al video proporcionado.
Sus pruebas automatizadas y de PostgreSQL real están registradas aquí. Los APK
desde la versión 7 incluyen esa ampliación, incluida la versión 8 actual.
El video previo corresponde a la demostración realizada antes de incorporarla.

Los [comandos de comprobación](../MascotaCare/README.md#comprobar-el-codigo)
permiten repetir las suites, TypeScript y lint. Los resultados anteriores son
un registro fechado, no una garantía sobre futuras modificaciones.

## Correspondencia con la rúbrica final

| Criterio | Peso | Material de soporte |
| --- | --- | --- |
| Arquitectura e integración | 20 % | Capas, responsabilidades y flujo de este documento. |
| Funcionalidad y alcance | 25 % | Funciones del README y demostración de la app. |
| Datos, persistencia y recursos nativos | 20 % | API, PostgreSQL, caché y documento APF3. |
| Interfaz y experiencia de usuario | 15 % | Temas, navegación por secciones, adaptación y video. |
| Build, documentación y sustentación | 20 % | APK, instrucciones reproducibles, video y documentación técnica. |

Esta correspondencia organiza las evidencias; no representa una calificación
otorgada ni declara que todas las limitaciones del producto estén resueltas.

## Límites y cierre de entrega

- Adjuntos del historial: PDF, JPEG, PNG o WebP; hasta 3 archivos y 5 MiB por
  selección, y 20 por mascota. Se requiere conexión para recuperarlos. La
  migración `008-adjuntos-historial.sql` incorpora su tabla e índice.
- La sesión no se restaura automáticamente.
- Se programan hasta 50 avisos locales; los cambios del servidor requieren
  sincronizar la app. No hay notificaciones push ni programación en web.
- La disponibilidad de las razas depende del proveedor externo; se ofrecen
  reintento y entrada manual ante fallos.
- La API local y PostgreSQL deben estar disponibles para operaciones reales.
- El código de la entrega y su documentación se integran en `dev`. Distribuir
  el APK versión 8 identificado aquí y comprobar el acceso al video desde la
  cuenta del evaluador; los cambios futuros deben conservar su propio registro
  de versión y verificación.
