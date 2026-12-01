const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { validarAdjuntos, MAX_BYTES } = require('../src/validation/adjuntos');

const pdf = Buffer.from('%PDF-1.4\nDocumento de prueba\n%%EOF').toString('base64');
const archivo = { nombre: 'consulta.pdf', mime: 'application/pdf', contenido: pdf };
test('adjuntos: valida formato real, nombre, base64, selección y tamaño total', () => {
  assert.deepEqual(validarAdjuntos({ clave: 'observacion-1', archivos: [archivo] }).archivos[0].contenido, Buffer.from(pdf, 'base64'));
  for (const body of [null, {}, { clave: ['observacion-1'], archivos: [archivo] }, { clave: 'cita-9999999999999999999', archivos: [archivo] }, { clave: '__proto__', archivos: [archivo] }, { clave: 'cita-1', archivos: [] },
    { clave: 'cita-1', archivos: [archivo,archivo,archivo,archivo] },
    ...[{ nombre: '../a.pdf' }, { nombre: '' }, { mime: 'image/svg+xml' }, { contenido: 'no es base64' }, { mime: 'image/png' }]
      .map(cambio => ({ clave: 'cita-1', archivos: [{ ...archivo, ...cambio }] }))]) {
    assert.throws(() => validarAdjuntos(body));
  }
  const grande = Buffer.alloc(MAX_BYTES, 65); grande.write('%PDF-');
  const alLimite = { ...archivo, contenido: grande.toString('base64') };
  assert.equal(validarAdjuntos({ clave: 'cita-1', archivos: [alLimite] }).archivos[0].contenido.length, MAX_BYTES);
  assert.throws(() => validarAdjuntos({ clave: 'cita-1', archivos: [alLimite, archivo] }), /5 MiB/);
  for (const [mime, contenido] of [['image/jpeg',Buffer.from([255,216,255,217])],['image/png',Buffer.from([137,80,78,71,13,10,26,10])],['image/webp',Buffer.from('RIFF0000WEBP')]]) {
    assert.equal(validarAdjuntos({ clave: 'carnet-1', archivos: [{ nombre: 'imagen', mime, contenido: contenido.toString('base64') }] }).archivos.length, 1);
  }
});

test('adjuntos HTTP: autenticación, propietario, evento, guardado, descarga y borrado', async () => {
  process.env.DATABASE_URL = 'postgres://usuario:password@localhost:5432/mascotacare_test';
  process.env.JWT_SECRET = 'secreto-de-prueba-con-al-menos-treinta-y-dos-caracteres';
  const existentes = new Map(); let secuencia = 0, cuota = 0, fallo = false, liberadas = 0;
  const consultas = [];
  const query = async (sql, valores = []) => {
    consultas.push({ sql, valores });
    if (/^(BEGIN|ROLLBACK|COMMIT)$/.test(sql)) return {};
    if (sql.startsWith('SELECT datos_salud')) return { rowCount: valores[0] === '1' && String(valores[1]) === '1' ? 1 : 0,
      rows: [{ datos_salud: { observaciones: [{ id: 1 }] } }] };
    if (sql.startsWith('SELECT COUNT')) return { rows: [{ total: cuota || existentes.size }] };
    if (sql.startsWith('INSERT')) {
      if (fallo) throw Error('Fallo de almacenamiento');
      const id = String(++secuencia);
      const registro = { id, clave: valores[1], nombre: valores[2], mime: valores[3], contenido: valores[4], bytes: valores[4].length };
      existentes.set(id, registro);
      const { contenido, ...meta } = registro;
      return { rows: [meta] };
    }
    const registro = String(valores[2]) === '1' && valores[1] === '1' ? existentes.get(valores[0]) : undefined;
    if (sql.startsWith('DELETE')) { if (registro) existentes.delete(registro.id); return { rowCount: registro ? 1 : 0 }; }
    return { rowCount: registro ? 1 : 0, rows: registro ? [registro] : [] };
  };
  const dbPath = require.resolve('../src/db');
  const anterior = require.cache[dbPath];
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query, connect: async () => ({ query, release: () => liberadas++ }) } };
  const routerPath = require.resolve('../src/routes/adjuntos.routes'); delete require.cache[routerPath];
  const app = express();
  app.use('/api/mascotas/:id/adjuntos', require('../src/middleware/auth'), require(routerPath));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: 'Error de solicitud.' }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const origen = `http://127.0.0.1:${server.address().port}/api/mascotas`;
  const solicitar = (ruta, method = 'GET', body, usuario = '1') => fetch(origen + ruta, {
    method, headers: { 'Content-Type': 'application/json', ...(usuario ? { Authorization: `Bearer ${jwt.sign({ id: usuario }, process.env.JWT_SECRET)}` } : {}) },
    ...(body && { body: JSON.stringify(body) }),
  });
  try {
    const datos = { clave: 'observacion-1', archivos: [archivo] };
    assert.equal((await solicitar('/1/adjuntos', 'POST', datos, null)).status, 401);
    assert.equal((await solicitar('/1/adjuntos', 'POST', datos, '2')).status, 404);
    assert.equal((await solicitar('/1/adjuntos', 'POST', { ...datos, clave: 'observacion-2' })).status, 404);
    assert.equal((await solicitar('/1/adjuntos', 'POST', { ...datos, clave: '__proto__' })).status, 400);
    const creado = await solicitar('/1/adjuntos', 'POST', datos); assert.equal(creado.status, 201);
    const [meta] = await creado.json(); assert.equal(meta.nombre, archivo.nombre); assert.equal(meta.contenido, undefined);
    assert.equal((await solicitar(`/1/adjuntos/${meta.id}`, 'GET', null, '2')).status, 404);
    const lectura = await solicitar(`/1/adjuntos/${meta.id}`);
    assert.equal(lectura.headers.get('cache-control'), 'no-store'); assert.equal((await lectura.json()).contenido, pdf);
    cuota = 20; assert.equal((await solicitar('/1/adjuntos', 'POST', datos)).status, 409); cuota = 0;
    fallo = true; assert.equal((await solicitar('/1/adjuntos', 'POST', datos)).status, 500); fallo = false;
    assert.ok(consultas.some(q => q.sql === 'ROLLBACK')); assert.ok(liberadas >= 5);
    assert.equal((await solicitar(`/1/adjuntos/${meta.id}`, 'DELETE', null, '2')).status, 404);
    assert.equal((await solicitar(`/1/adjuntos/${meta.id}`, 'DELETE')).status, 204);
    assert.equal((await solicitar(`/1/adjuntos/${meta.id}`)).status, 404);
    assert.equal((await solicitar('/1/adjuntos/no-valido')).status, 400);
    assert.equal((await solicitar('/no-valido/adjuntos', 'POST', datos)).status, 400);
    assert.equal((await solicitar('/9999999999999999999/adjuntos', 'POST', datos)).status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (anterior) require.cache[dbPath] = anterior; else delete require.cache[dbPath];
    delete require.cache[routerPath];
  }
});
