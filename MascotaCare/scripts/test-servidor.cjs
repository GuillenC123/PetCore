const assert = require('node:assert/strict');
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
  console.log('OK: dirección normalizada, recuperación, guardado atómico, prueba sin credenciales y caché por servidor.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
