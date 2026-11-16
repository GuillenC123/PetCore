const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { crearReact, crearCargador, crearAlmacenamiento } = require('./helpers/react-cargador.cjs');

async function main() {
  const hooks = crearReact();
  const storage = crearAlmacenamiento();
  const cargar = crearCargador(hooks.react, storage);
  const api = cargar('src/services/api.ts');
  const cache = cargar('src/services/storage.ts');
  const { ServerProvider, SERVIDOR_KEY } = cargar('src/context/ServerContext.tsx');
  assert.equal(api.normalizarServidor(' http://192.168.1.5:4000/ '), 'http://192.168.1.5:4000/api');
  assert.equal(api.normalizarServidor('https://petcore.example/backend/api///'), 'https://petcore.example/backend/api');
  for (const invalida of ['192.168.1.1:4000', 'file:///tmp/api', 'https://user:secret@host/api', 'http://host/api?token=1', 'http://host/api#token']) {
    assert.throws(() => api.normalizarServidor(invalida));
  }
  storage.valores.set(SERVIDOR_KEY, 'http://192.168.1.6:4000/api');
  const render = () => hooks.render(() => ServerProvider({ children: 'App' }));
  assert.equal(render(), null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(render().props.value.direccion, 'http://192.168.1.6:4000/api');
  assert.equal(api.API_URL, 'http://192.168.1.6:4000/api');
  const datos = { mascotas: [{ id: 1, nombre: 'Luna', especie: 'Gato', raza: 'Mestiza', edad: '2 años', estado: 'saludable', imagen: null }], citas: [], recordatorios: [] };
  const destino = { usuarioId: 1, origen: 'api' };
  await cache.guardarCache(destino, datos);
  assert.equal((await cache.leerCache(destino)).estado, 'disponible');
  await render().props.value.guardar('http://192.168.1.7:4000');
  assert.equal(api.API_URL, 'http://192.168.1.7:4000/api');
  assert.equal((await cache.leerCache(destino)).estado, 'ausente');
  const guardar = storage.setItem;
  storage.setItem = async () => { throw new Error('Sin espacio'); };
  await assert.rejects(render().props.value.guardar('http://otro:4000/api'));
  assert.equal(api.API_URL, 'http://192.168.1.7:4000/api');
  storage.setItem = guardar;
  const fetchAnterior = global.fetch;
  try {
    const solicitudes = [];
    global.fetch = async (url, opciones) => {
      solicitudes.push({ url, opciones });
      return new Response(JSON.stringify(url.endsWith('/estado') ? { estado: 'ok', nombre: 'MascotaCare API' } : []));
    };
    await api.comprobarServidor('http://nuevo:4000');
    assert.equal(api.API_URL, 'http://192.168.1.7:4000/api', 'Probar no cambia el servidor activo');
    assert.equal(solicitudes[0].opciones.headers, undefined, 'La prueba no envía credenciales');
    await api.apiGetMascotas('token');
    assert.equal(solicitudes[1].url, 'http://192.168.1.7:4000/api/mascotas');
    global.fetch = async () => new Response(JSON.stringify({ estado: 'ok' }));
    await assert.rejects(api.comprobarServidor('http://otro:4000'), /No se pudo conectar/);
  } finally { global.fetch = fetchAnterior; }
  hooks.unmount();
  // La pantalla debe ocupar su contenedor para que el formulario desplazable tenga altura.
  const pantallaHooks = crearReact();
  const modulo = { exports: {} };
  const codigo = ts.transpileModule(fs.readFileSync('src/app/servidor.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  let usuario = null;
  const colores = { background: '#0b1220', text: '#ffffff' };
  new Function('require', 'module', 'exports', codigo)((nombre) => {
    if (nombre === 'react') return pantallaHooks.react;
    if (nombre === 'react-native') return { StyleSheet: { create: value => value }, Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View' };
    if (nombre === '@/context/AuthContext') return { useAuth: () => ({ usuario, logout() {} }) };
    if (nombre === '@/context/AppearanceContext') return { useAppColors: () => colores };
    if (nombre === '@/context/ServerContext') return { useServer: () => ({ direccion: api.API_URL, guardar: async () => {} }) };
    if (nombre === '@/services/api') return api;
    if (nombre === '@/components/AdaptiveLayout') return { layoutStyles: { form: {} } };
    if (nombre === '@/components/PetScreen' || nombre === '@/components/FormInput') return { __esModule: true, default: nombre };
    if (nombre === 'expo-router') return { router: {} };
    return require(nombre);
  }, modulo, modulo.exports);
  for (const sesion of [null, { id: 1 }]) {
    usuario = sesion;
    const vista = pantallaHooks.render(() => modulo.exports.default());
    assert.equal(vista.props.style.flex, 1);
    assert.equal(vista.props.style.backgroundColor, colores.background);
    assert.equal(vista.props.children.type, 'ScrollView');
  }
  pantallaHooks.unmount();
  console.log('OK: dirección normalizada, recuperación, guardado atómico, prueba sin credenciales y caché por servidor.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
