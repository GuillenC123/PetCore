# PETCORE

Aplicación para que los dueños organicen la salud y los cuidados de sus mascotas: fichas de salud, visitas, tratamientos, peso, vacunas, historial y recordatorios.

La aplicación se instala con el nombre **PETCORE** y un icono de huella de perro. La carpeta y el identificador técnico de proyecto Expo (`slug`) conservan `MascotaCare`. El frontend contempla Android, iOS y web.

## Demostración y entrega

- [Video demostrativo de PetCore](https://youtu.be/1vvpza_j6tY).
- El equipo confirmó que la app ya fue probada y que el video fue realizado.
- APK actual Android versión interna **8**, archivo `PETCORE-v8.apk`: nombre visible PETCORE, icono de huella de perro, adjuntos persistentes e inicio de sesión sin credenciales demo visibles.
- [Documentación técnica y registro de entrega final](docs/ENTREGA-FINAL.md).

## Funcionalidades actuales

| Área | Funciones |
| --- | --- |
| Inicio | Cuidados de hoy y vencidos, mascotas y accesos rápidos. |
| Ficha de salud | Nacimiento o edad, sexo, alergias y condiciones. |
| Peso | Una medición por día, correcciones, historial y gráfica. |
| Carnet | Vacunas, desparasitación, próximas aplicaciones y comprobantes. |
| Tratamientos | Indicaciones, duración, horarios y registro de tomas. |
| Agenda | Visitas, medicamentos y recordatorios; filtros por mascota y fecha. |
| Historial | Eventos de salud, consultas, observaciones y adjuntos PDF o fotografías. |
| Recordatorios | Crear, editar, completar, posponer y repetir tareas. |
| Perfil y acceso | Login, registro, edición de perfil, ayuda y cierre de sesión. |
| Cámara y fotografías | Captura o selección de fotos del usuario, mascotas y comprobantes del carnet. |
| Avisos locales | Citas, tomas y recordatorios programados en el dispositivo, con permisos y prueba de recepción. |
| Configuración | Servidor configurable, permisos y apariencia clara, oscura o automática. |

Agendar una visita guarda su cita y recordatorio mediante la API, sin cambiar automáticamente el estado de salud. Se distinguen consulta por malestar, control preventivo, vacunación, desparasitación, seguimiento y otro. Al completar una vacunación o desparasitación se ofrece abrir el carnet para confirmar los datos; la cita no registra por sí sola una aplicación.

## Arquitectura y tecnologías

El frontend usa **React Native 0.88.0, React 19.3.0, Expo SDK 58, Expo Router y TypeScript 6**. React Context comparte sesión y datos; `useCargaDatos` coordina recuperación, consultas y guardado; las utilidades procesan las respuestas y `fetch` consulta la API. AsyncStorage conserva caché y preferencias. `expo-image-picker`, `expo-image-manipulator` y `expo-notifications` integran las funciones nativas.

La API propia usa **Node.js, Express 4, PostgreSQL y pg**, con validaciones, consultas SQL parametrizadas, bcrypt y JWT.

```text
PetCore/
├── MascotaCare/
│   ├── src/app/          Pantallas y navegación
│   ├── src/components/   Interfaz y módulos de salud
│   ├── src/context/      Sesión y datos compartidos
│   ├── src/services/     Cliente HTTP y servicio de caché
│   ├── src/utils/        Reglas y transformación de datos
│   ├── src/hooks/        Tiempo, guardado y apariencia
│   ├── server/src/       API Express
│   ├── server/db/        Esquema y datos iniciales
│   └── scripts/          Pruebas del frontend
└── docs/                 Documentación técnica, entrega y antecedentes
```

Después del acceso, el flujo es **recuperar copia local → mostrarla → consultar API → actualizar interfaz → guardar nueva copia**. Las consultas siguen pasando por contexto, cliente HTTP, Express y PostgreSQL. Demo utiliza una copia independiente.

## Estado del proyecto final

| Requisito | Estado |
| --- | --- |
| `useState` y `useEffect` con funciones reales | Cumplido: formularios, estado compartido y vencimientos. |
| Obtener, procesar y mostrar datos de API | Implementado mediante la API propia y el catálogo de razas en español. |
| Carga, error y vacío | Implementado: consulta atómica, indicador de carga, error con reintento y vacío tras una respuesta correcta. |
| AsyncStorage: guardar, recuperar y reutilizar | Implementado y probado: recuperación por usuario, guardado y reutilización dentro de la app. |
| Flujo integrado | Implementado y probado: hooks, API, interfaz y almacenamiento conectados. |
| Cámara, permisos y notificaciones | Integrados en el flujo de perfil, mascotas, carnet y agenda. |
| Interfaz | Temas, animaciones y adaptación a móvil/tablet. |
| Pruebas y video | Realizados según confirmación del equipo; video enlazado en esta documentación. |
| Build | APK Android versión interna 8 generado y verificado, con nombre PETCORE e icono de huella. |

En cuentas reales, el perfil, las fotos, las mascotas, las visitas, los recordatorios y los datos clínicos se guardan mediante la API en PostgreSQL. AsyncStorage conserva una copia por usuario y servidor para reutilizar datos después de autenticarse. La caché no recupera automáticamente la sesión ni reemplaza el servidor.

Los PDF y las imágenes adjuntas al historial se guardan en PostgreSQL, asociados a la mascota y al evento. Se recuperan con una cuenta autenticada después de reiniciar la app o la API; se admite su eliminación con confirmación. El modo demo mantiene datos separados y solo conserva sus adjuntos durante la sesión. Los avisos son locales, no push: los cambios remotos se incorporan al sincronizar la app.

## Ejecución

Necesitas Node.js compatible con Expo SDK 58, npm y PostgreSQL para la API real. Consulta la [referencia de Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/) y la guía de instalación.

Desde la raíz:

```bash
cd MascotaCare
npm install
npm start
```

Pulsa `w` para web. La [guía completa](MascotaCare/README.md#ejecutar-el-proyecto) documenta PostgreSQL, configuración e inicio del servidor, conexión desde dispositivos y comprobaciones.

Para usar la API real, PostgreSQL debe tener su servicio en ejecución. Después de crear la base, aplicar el esquema y configurar `server/.env` siguiendo la guía, abre otra terminal desde la raíz del repositorio:

```bash
cd MascotaCare/server
npm install
npm run db:migrate
npm run dev
```

Si ya estás en `MascotaCare/`, basta con `cd server`. Estos comandos ejecutan migraciones y el backend; no encienden PostgreSQL. Para una base nueva, aplica primero el esquema de la guía. Los comandos `psql` pueden ejecutarse desde otra carpeta si la ruta al archivo SQL es correcta.

En un dispositivo físico, abre **Configurar servidor** desde el inicio de sesión. Introduce, por ejemplo, `http://192.168.1.20:4000/api`, pulsa **Probar conexión** y luego **Guardar dirección**. Sustituye esa IP por la del equipo de la API. Equipo y dispositivo deben poder comunicarse por la red; el APK no incluye el backend ni PostgreSQL. La [guía de conexión del APK](MascotaCare/README.md#conexion-del-apk-con-el-backend) detalla el procedimiento.

## Documentación y desarrollo

- [Guía de la aplicación y uso en tablet](MascotaCare/README.md).
- [Arquitectura, alcance y entrega final](docs/ENTREGA-FINAL.md).
- [Cámara, permisos y notificaciones](docs/APF3.md).
- [Plan histórico del avance 2](docs/PLAN-DESARROLLO.md).
- [Evidencias del funcionamiento](MascotaCare/README.md#evidencias-del-funcionamiento).

`dev` reúne la integración de los avances, incluido `avance-3`, la documentación final y los adjuntos persistentes. El plan del avance 2 se conserva como antecedente. La documentación de entrega identifica el APK final, el código compilado y su huella SHA-256.
