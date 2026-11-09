const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

// Las rutas cargan la misma configuración que producción, sin depender de .env.
process.env.DATABASE_URL = 'postgres://usuario:password@localhost:5432/mascotacare_test';
process.env.JWT_SECRET = 'secreto-de-prueba-con-al-menos-treinta-y-dos-caracteres';

// La prueba recorre las rutas HTTP reales, sustituyendo únicamente PostgreSQL.
const consultas = [];
let resultados = [];
const consultar = async (sql, parametros) => {
  consultas.push({ sql, parametros });
  if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*$/i.test(sql)) return { rowCount: 0, rows: [] };
  return resultados.shift() || { rowCount: 1, rows: [{ id: '1' }] };
};
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: consultar,
  connect: async () => ({ query: consultar, release() {} }),
} };

test('validación de las rutas HTTP', async (t) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.usuario = { id: '1' }; next(); });
  for (const recurso of ['auth', 'mascotas', 'citas', 'recordatorios']) {
    app.use(`/${recurso}`, require(`../src/routes/${recurso}.routes`));
  }
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const enviar = (metodo, ruta, body, token) => fetch(url + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const mascota = { nombre: 'Luna', raza: 'Mestiza', especie: 'Perro', edad: '3 años' };
  const cita = { titulo: 'Control', mascota_id: '1', fecha_hora: '2026-09-06T10:30:00-05:00' };
  const registro = { nombre: 'Ana', correo: 'ana@example.com', password: '123456' };
  const invalidos = [
    ['POST', '/auth/registro', { ...registro, nombre: ' '.repeat(5) }],
    ['POST', '/auth/registro', { ...registro, nombre: 'a'.repeat(121) }],
    ['POST', '/auth/registro', { ...registro, password: 123456 }],
    ['POST', '/auth/registro', { ...registro, password: '🔐'.repeat(19) }],
    ['POST', '/auth/login', { correo: ['ana@example.com'], password: '123456' }],
    ['POST', '/auth/login', { correo: 'sin-correo', password: '123456' }],
    ['POST', '/auth/login', {}],
    ['POST', '/mascotas', { ...mascota, peso: -1 }],
    ['POST', '/mascotas', { ...mascota, sexo: 'invalido' }],
    ['POST', '/mascotas', { ...mascota, nacimiento: '31/02/2020' }],
    ['POST', '/mascotas', { ...mascota, alergias: 'a'.repeat(1001) }],
    ['POST', '/mascotas/1/pesos', { peso: null, fecha: '2020-01-01' }],
    ['POST', '/mascotas/1/pesos', { peso: 5, fecha: '2999-01-01' }],
    ['POST', '/mascotas/1/pesos', { peso: 5, fecha: '2020-02-30' }],
    ['POST', '/mascotas', []],
    ['POST', '/mascotas', undefined],
    ['POST', '/mascotas', { ...mascota, nombre: {} }],
    ['POST', '/mascotas', { ...mascota, edad: 3 }],
    ['POST', '/mascotas', { ...mascota, raza: ' ' }],
    ['POST', '/mascotas', { ...mascota, especie: 'a'.repeat(61) }],
    ['POST', '/mascotas', { ...mascota, imagen: 'a'.repeat(501) }],
    ['PUT', '/mascotas/1', { estado: '' }],
    ['PUT', '/mascotas/1', { nombre: null }],
    ['PUT', '/mascotas/1', {}],
    ['PUT', '/mascotas/1', { usuario_id: 2 }],
    ['PUT', '/mascotas/1', { imagen: 'data:image/svg+xml;base64,PHN2Zz4=' }],
    ['GET', '/mascotas/no-es-id'],
    ['DELETE', '/mascotas/-1'],
    ['DELETE', '/citas/1.5'],
    ['PUT', '/recordatorios/9223372036854775808', { completado: true }],
    ['GET', '/citas?mascota_id='],
    ['GET', '/citas?mascota_id=1&mascota_id=2'],
    ['GET', '/recordatorios?solo_pendientes=si'],
    ['POST', '/citas', { ...cita, mascota_id: true }],
    ['POST', '/citas', { ...cita, mascota_id: 9007199254740992 }],
    ['POST', '/citas', { ...cita, fecha_hora: '2026-02-30T10:30:00Z' }],
    ['POST', '/citas', { ...cita, fecha_hora: '2026-09-06T24:00:00Z' }],
    ['POST', '/citas', { ...cita, fecha_hora: '2026-09-06T10:30:00' }],
    ['PUT', '/citas/1', { fecha_hora: 123 }],
    ['PUT', '/citas/1', { estado: false }],
    ['POST', '/citas', { ...cita, tipo_visita: 'vacuna' }],
    ['POST', '/citas', { ...cita, tipo_visita: null }],
    ['PUT', '/citas/1', { tipo_visita: 'desconocido' }],
    ['PUT', '/citas/1', { tipo_visita: ['vacunacion'] }],
    ['PUT', '/recordatorios/1', { completado: 'false' }],
    ['PUT', '/recordatorios/1', { completado: null }],
    ['PUT', '/recordatorios/1', { vence_en: '2025-02-29' }],
    ['PUT', '/recordatorios/1', { descripcion: 'a'.repeat(301) }],
  ];
  for (const [indice, [metodo, ruta, body]] of invalidos.entries()) {
    await t.test(`rechaza entrada inválida ${indice + 1}: ${metodo} ${ruta}`, async () => {
      consultas.length = 0;
      const respuesta = await enviar(metodo, ruta, body);
      assert.equal(respuesta.status, 400);
      assert.equal(typeof (await respuesta.json()).error, 'string');
      assert.equal(consultas.length, 0, 'No debe consultar la BD con entradas inválidas');
    });
  }

  await t.test('normaliza textos y conserva edad textual e imagen opcional', async () => {
    consultas.length = 0;
    const respuesta = await enviar('POST', '/mascotas', { ...mascota, nombre: ' Luna ', imagen: null });
    assert.equal(respuesta.status, 201);
    assert.deepEqual(consultas[0].parametros, ['1', 'Luna', 'Mestiza', 'Perro', '3 años', 'saludable', null, null, '[]', null, 'desconocido', '', '']);
  });
  await t.test('acepta malestar como estado de mascota', async () => {
    consultas.length = 0;
    const respuesta = await enviar('POST', '/mascotas', { ...mascota, estado: 'malestar' });
    assert.equal(respuesta.status, 201);
    assert.equal(consultas[0].parametros[5], 'malestar');
  });
  await t.test('persiste observaciones clínicas estructuradas sin adjuntos locales', async () => {
    consultas.length = 0;
    const observacion = { id: 1, tipo: 'consulta', titulo: 'Control anual', descripcion: 'Sin hallazgos.', fecha: '2026-01-01T00:00:00.000Z' };
    resultados = [
      { rowCount: 1, rows: [{ id: '1', datos_salud: { carnet: [], observaciones: [observacion], tratamientos: [] } }] },
    ];
    const respuesta = await enviar('PUT', '/mascotas/1/salud', { observaciones: [observacion] });
    assert.equal(respuesta.status, 200);
    assert.match(consultas[0].sql, /COALESCE.*datos_salud.*\|\| \$3::jsonb/);
    assert.deepEqual(JSON.parse(consultas[0].parametros[2]), { observaciones: [observacion] });
  });
  await t.test('repite un recordatorio del fin de mes en hora de Lima', async () => {
    consultas.length = 0;
    resultados = [
      { rowCount: 1, rows: [{ id: '1', repeticion: 'mensual', dia_repeticion: 31, vence_en: '2097-02-01T03:00:00Z' }] },
      { rowCount: 1, rows: [{ id: '1' }] },
    ];
    const respuesta = await enviar('PUT', '/recordatorios/1', { completado: true, zona_horaria: 'America/Lima' });
    assert.equal(respuesta.status, 200);
    assert.equal(consultas.find((consulta) => consulta.sql.includes('UPDATE Recordatorio')).parametros[3], '2097-03-01T03:00:00.000Z');
  });
  await t.test('conserva IDs BIGINT sin perder precisión', async () => {
    consultas.length = 0;
    assert.equal((await enviar('GET', '/citas?mascota_id=9223372036854775807')).status, 200);
    assert.equal(consultas[0].parametros[1], '9223372036854775807');
  });
  await t.test('acepta false y fechas bisiestas en actualizaciones parciales', async () => {
    consultas.length = 0;
    assert.equal((await enviar('PUT', '/recordatorios/1', { completado: false, vence_en: '2028-02-29T10:30:00Z' })).status, 200);
    assert.equal(consultas[2].parametros[2], '2028-02-29T10:30:00Z');
    assert.equal(consultas[2].parametros[3], false);
  });
  await t.test('crea, repite y elimina recordatorios propios', async () => {
    consultas.length = 0;
    const creado = { id: '20', mascota_id: '1', titulo: 'Medicación', descripcion: null, tipo: 'dosis', vence_en: '2028-02-29T10:30:00.000Z', repeticion: 'diaria', dia_repeticion: 29, completado: false, cita_id: null };
    resultados = [{ rowCount: 1, rows: [{ id: '1' }] }, { rowCount: 1, rows: [creado] }];
    const alta = await enviar('POST', '/recordatorios', { titulo: 'Medicación', mascota_id: '1', tipo: 'dosis', vence_en: '2028-02-29T10:30:00Z', repeticion: 'diaria' });
    assert.equal(alta.status, 201);
    assert.deepEqual(await alta.json(), creado);

    consultas.length = 0;
    const repetido = { ...creado, vence_en: '2028-03-01T10:30:00.000Z', ultima_realizacion: '2028-02-29T12:00:00.000Z' };
    resultados = [{ rowCount: 1, rows: [creado] }, { rowCount: 1, rows: [repetido] }];
    const cambio = await enviar('PUT', '/recordatorios/20', { completado: true });
    assert.equal(cambio.status, 200);
    assert.equal((await cambio.json()).completado, false);
    assert.match(consultas[2].sql, /ultima_realizacion/);

    consultas.length = 0;
    resultados = [{ rowCount: 1, rows: [] }];
    assert.equal((await enviar('DELETE', '/recordatorios/20')).status, 204);
  });
  await t.test('protege la eliminación de recordatorios asociados a citas', async () => {
    consultas.length = 0;
    resultados = [{ rowCount: 0, rows: [] }, { rowCount: 1, rows: [{ cita_id: '10' }] }];
    const respuesta = await enviar('DELETE', '/recordatorios/20');
    assert.equal(respuesta.status, 409);
    assert.match((await respuesta.json()).error, /asociado a una cita/);
  });
  await t.test('valida la propiedad de la mascota al crear citas', async () => {
    resultados = [{ rowCount: 0, rows: [] }];
    assert.equal((await enviar('POST', '/citas', cita)).status, 400);
    assert.equal((await enviar('POST', '/citas', cita)).status, 201);
  });
  const tiposVisita = ['consulta_malestar', 'control_preventivo', 'vacunacion', 'desparasitacion', 'seguimiento', 'otro'];
  for (const tipoVisita of tiposVisita) {
    for (const estadoSalud of ['saludable', 'malestar', 'vacuna_pendiente', 'en_tratamiento']) {
      await t.test(`crea ${tipoVisita} y conserva la mascota ${estadoSalud}`, async () => {
        consultas.length = 0;
        const citaCreada = { id: '10', ...cita, estado: 'programado', doctor: null, clinica: null, tipo_visita: tipoVisita };
        const recordatorioCreado = { id: '11', mascota_id: '1', cita_id: '10', titulo: 'Visita veterinaria', descripcion: 'Control', tipo: 'cita', vence_en: cita.fecha_hora, completado: false };
        const mascotaActual = { id: '1', nombre: 'Luna', raza: 'Mestiza', especie: 'Perro', edad: '3 años', estado: estadoSalud, imagen: null };
        resultados = [
          { rowCount: 1, rows: [mascotaActual] },
          { rowCount: 1, rows: [citaCreada] },
          { rowCount: 1, rows: [recordatorioCreado] },
        ];
        const respuesta = await enviar('POST', '/citas', { ...cita, tipo_visita: tipoVisita });
        assert.equal(respuesta.status, 201);
        assert.deepEqual(await respuesta.json(), {
          cita: citaCreada, recordatorio: recordatorioCreado, mascota: mascotaActual,
        });
        assert.deepEqual(consultas[2].parametros.slice(6), ['programado', tipoVisita]);
        assert.match(consultas[0].sql, /^BEGIN$/);
        assert.match(consultas[1].sql, /FOR UPDATE/);
        assert.match(consultas[3].sql, /INSERT INTO Recordatorio/);
        assert.match(consultas[4].sql, /^COMMIT$/);
        assert.ok(consultas.every((consulta) => !/UPDATE\s+Mascota/i.test(consulta.sql)), 'Una cita no debe cambiar la salud');
      });
    }
  }
  await t.test('admite clientes antiguos sin tipo y conserva el estado de cita solicitado', async () => {
    consultas.length = 0;
    const antigua = { id: '10', ...cita, estado: 'confirmado', tipo_visita: 'otro' };
    const mascotaActual = { id: '1', nombre: 'Luna', estado: 'saludable' };
    resultados = [
      { rowCount: 1, rows: [mascotaActual] },
      { rowCount: 1, rows: [antigua] },
      { rowCount: 1, rows: [{ id: '11', cita_id: '10' }] },
    ];
    const respuesta = await enviar('POST', '/citas', { ...cita, estado: 'confirmado' });
    assert.equal(respuesta.status, 201);
    assert.equal((await respuesta.json()).cita.tipo_visita, 'otro');
    assert.deepEqual(consultas[2].parametros.slice(6), ['confirmado', 'otro']);
  });
  await t.test('lista el tipo de visita de cada cita del usuario', async () => {
    consultas.length = 0;
    const citas = tiposVisita.map((tipo_visita, index) => ({ id: String(index + 1), ...cita, tipo_visita }));
    resultados = [{ rowCount: citas.length, rows: citas }];
    const respuesta = await enviar('GET', '/citas');
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), citas);
    assert.match(consultas[0].sql, /c\.tipo_visita/);
    assert.deepEqual(consultas[0].parametros, ['1']);
  });
  await t.test('edita solamente el tipo de visita y conserva salud y recordatorio', async () => {
    consultas.length = 0;
    const editada = { id: '10', ...cita, tipo_visita: 'vacunacion', estado: 'programado' };
    resultados = [
      { rowCount: 1, rows: [{ id: '10', estado: 'programado' }] },
      { rowCount: 1, rows: [editada] },
      { rowCount: 1, rows: [{ id: '11', cita_id: '10', completado: false }] },
    ];
    const respuesta = await enviar('PUT', '/citas/10', { tipo_visita: 'vacunacion' });
    assert.equal(respuesta.status, 200);
    assert.equal((await respuesta.json()).tipo_visita, 'vacunacion');
    assert.equal(consultas[2].parametros[7], 'vacunacion');
    assert.match(consultas[2].sql, /tipo_visita = COALESCE\(\$8, tipo_visita\)/);
    assert.ok(consultas.every((consulta) => !/UPDATE\s+Mascota/i.test(consulta.sql)));
    assert.deepEqual(consultas[3].parametros.slice(2), [undefined, undefined, false]);
  });
  await t.test('completa de forma atómica una cita pasada y su recordatorio', async () => {
    consultas.length = 0;
    const citaCompletada = { id: '10', mascota_id: '1', tipo_visita: 'vacunacion', titulo: 'Control', fecha_hora: '2020-01-01T12:00:00.000Z', doctor: null, clinica: null, estado: 'completado' };
    const recordatorioCompletado = { id: '11', mascota_id: '1', cita_id: '10', titulo: 'Visita veterinaria', descripcion: 'Control', tipo: 'cita', vence_en: '2020-01-01T12:00:00.000Z', repeticion: 'ninguna', completado: true };
    resultados = [
      { rowCount: 1, rows: [{ id: '10', fecha_hora: citaCompletada.fecha_hora, estado: 'programado' }] },
      { rowCount: 1, rows: [citaCompletada] },
      { rowCount: 1, rows: [recordatorioCompletado] },
    ];
    const respuesta = await enviar('POST', '/citas/10/completar', {});
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), { cita: citaCompletada, recordatorio: recordatorioCompletado });
    assert.match(consultas[0].sql, /^BEGIN$/);
    assert.match(consultas[1].sql, /FOR UPDATE/);
    assert.match(consultas[2].sql, /UPDATE CitaMedica SET estado = 'completado'/);
    assert.match(consultas[3].sql, /UPDATE Recordatorio SET completado = true/);
    assert.match(consultas[4].sql, /^COMMIT$/);
    assert.match(consultas[2].sql, /RETURNING.*tipo_visita/);
    assert.ok(consultas.every((consulta) => !/UPDATE\s+Mascota/i.test(consulta.sql)), 'Completar una vacuna no implica que la mascota esté saludable');
  });
  await t.test('no completa una cita futura', async () => {
    consultas.length = 0;
    resultados = [{ rowCount: 1, rows: [{ id: '10', fecha_hora: '2999-01-01T12:00:00.000Z', estado: 'programado' }] }];
    const respuesta = await enviar('POST', '/citas/10/completar', {});
    assert.equal(respuesta.status, 409);
    assert.match((await respuesta.json()).error, /aún no puede/);
    assert.match(consultas[2].sql, /^ROLLBACK$/);
  });
  await t.test('sincroniza al reprogramar una cita y su recordatorio', async () => {
    consultas.length = 0;
    const citaActualizada = { id: '10', mascota_id: '1', titulo: 'Control actualizado', fecha_hora: '2028-02-29T10:30:00.000Z', doctor: null, clinica: null, estado: 'programado' };
    const recordatorioActualizado = { id: '11', mascota_id: '1', cita_id: '10', titulo: 'Visita veterinaria', descripcion: 'Control actualizado', tipo: 'cita', vence_en: '2028-02-29T10:30:00.000Z', repeticion: 'ninguna', completado: false };
    resultados = [
      { rowCount: 1, rows: [{ id: '10', estado: 'programado' }] },
      { rowCount: 1, rows: [citaActualizada] },
      { rowCount: 1, rows: [recordatorioActualizado] },
    ];
    const respuesta = await enviar('PUT', '/citas/10', { titulo: 'Control actualizado', fecha_hora: '2028-02-29T10:30:00Z' });
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), { ...citaActualizada, recordatorio: recordatorioActualizado });
    assert.match(consultas[1].sql, /FOR UPDATE/);
    assert.match(consultas[3].sql, /UPDATE Recordatorio SET/);
    assert.match(consultas[4].sql, /^COMMIT$/);
  });
  await t.test('cancela una cita y completa su recordatorio asociado', async () => {
    consultas.length = 0;
    const citaCancelada = { id: '10', mascota_id: '1', titulo: 'Control', fecha_hora: '2028-02-29T10:30:00.000Z', doctor: null, clinica: null, estado: 'cancelado' };
    const recordatorioCancelado = { id: '11', mascota_id: '1', cita_id: '10', titulo: 'Visita veterinaria', descripcion: 'Control', tipo: 'cita', vence_en: '2028-02-29T10:30:00.000Z', repeticion: 'ninguna', completado: true };
    resultados = [
      { rowCount: 1, rows: [{ id: '10', estado: 'programado' }] },
      { rowCount: 1, rows: [citaCancelada] },
      { rowCount: 1, rows: [recordatorioCancelado] },
    ];
    const respuesta = await enviar('PUT', '/citas/10', { estado: 'cancelado' });
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), { ...citaCancelada, recordatorio: recordatorioCancelado });
    assert.equal(consultas[3].parametros[4], true);
  });
  await t.test('devuelve conflicto si el UPDATE intenta reabrir una cita existente', async () => {
    consultas.length = 0;
    resultados = [{ rowCount: 1, rows: [{ id: '1', estado: 'completado' }] }];
    assert.equal((await enviar('PUT', '/citas/1', { estado: 'pendiente' })).status, 409);
    assert.match(consultas[1].sql, /FOR UPDATE/);
    resultados = [{ rowCount: 0, rows: [] }];
    assert.equal((await enviar('PUT', '/citas/1', { estado: 'pendiente' })).status, 404);
  });
  await t.test('normaliza el correo y acepta una contraseña de 72 bytes', async () => {
    consultas.length = 0;
    resultados = [{ rowCount: 0, rows: [] }];
    assert.equal((await enviar('POST', '/auth/registro', {
      ...registro, correo: ' ANA@example.com ', password: 'á'.repeat(36),
    })).status, 201);
    assert.equal(consultas[0].parametros[0], 'ana@example.com');
  });
  await t.test('actualiza el perfil autenticado y renueva su token', async () => {
    consultas.length = 0;
    const token = jwt.sign({ id: '1', nombre: 'Ana', correo: 'ana@example.com' }, process.env.JWT_SECRET);
    resultados = [{ rowCount: 1, rows: [{ id: '1', nombre: 'Ana Pérez', correo: 'ana.perez@example.com' }] }];
    const respuesta = await enviar('PUT', '/auth/perfil', { nombre: ' Ana Pérez ', correo: ' ANA.PEREZ@example.com ' }, token);
    assert.equal(respuesta.status, 200);
    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.usuario.correo, 'ana.perez@example.com');
    assert.equal(jwt.verify(cuerpo.token, process.env.JWT_SECRET).correo, 'ana.perez@example.com');
    assert.deepEqual(consultas[0].parametros.slice(0, 3), ['1', 'Ana Pérez', 'ana.perez@example.com']);
    assert.equal(consultas[0].parametros[3], false, 'omitir la foto conserva la existente');
  });
  await t.test('guarda y elimina fotos de mascotas, filtrando por propietario', async () => {
    const imagen = 'data:image/jpeg;base64,/9j/2Q==';
    consultas.length = 0;
    resultados = [{ rowCount: 1, rows: [{ ...mascota, id: '1', imagen }] }];
    const alta = await enviar('POST', '/mascotas', { ...mascota, imagen });
    assert.equal(alta.status, 201);
    assert.equal((await alta.json()).imagen, imagen);
    assert.ok(consultas[0].parametros.includes(imagen));
    for (const foto of [imagen, null]) {
      consultas.length = 0;
      resultados = [{ rowCount: 1, rows: [{ id: '1', imagen: null, registros_peso: [] }] },
        { rowCount: 1, rows: [{ id: '1', imagen: foto }] }];
      const respuesta = await enviar('PUT', '/mascotas/1', { imagen: foto });
      assert.equal(respuesta.status, 200);
      assert.equal((await respuesta.json()).imagen, foto);
      const cambio = consultas.find((q) => /UPDATE Mascota/.test(q.sql));
      assert.deepEqual(cambio.parametros, ['1', '1', foto]);
    }
  });
  await t.test('foto de perfil vuelve al iniciar sesión y queda fuera del JWT', async () => {
    const imagen = 'data:image/jpeg;base64,/9j/2Q==';
    const token = jwt.sign({ id: '1' }, process.env.JWT_SECRET);
    const usuario = { id: '1', nombre: 'Ana', correo: 'ana@example.com', imagen };
    consultas.length = 0;
    resultados = [{ rowCount: 1, rows: [usuario] }];
    const cambio = await enviar('PUT', '/auth/perfil', { nombre: 'Ana', correo: usuario.correo, imagen }, token);
    assert.equal(cambio.status, 200);
    const cuerpo = await cambio.json();
    assert.equal(cuerpo.usuario.imagen, imagen);
    assert.equal(jwt.verify(cuerpo.token, process.env.JWT_SECRET).imagen, undefined);
    assert.deepEqual(consultas[0].parametros.slice(3), [true, imagen]);
    const bcrypt = require('bcryptjs');
    resultados = [{ rowCount: 1, rows: [{ ...usuario, password_hash: await bcrypt.hash('123456', 4) }] }];
    const acceso = await enviar('POST', '/auth/login', { correo: usuario.correo, password: '123456' });
    assert.equal(acceso.status, 200);
    assert.equal((await acceso.json()).usuario.imagen, imagen);
    resultados = [{ rowCount: 1, rows: [{ ...usuario, imagen: null }] }];
    const borrado = await enviar('PUT', '/auth/perfil', { nombre: 'Ana', correo: usuario.correo, imagen: null }, token);
    assert.equal(borrado.status, 200);
    assert.equal((await borrado.json()).usuario.imagen, null);
    const invalida = await enviar('PUT', '/auth/perfil', { nombre: 'Ana', correo: usuario.correo, imagen: 'data:image/jpeg;base64,basura' }, token);
    assert.equal(invalida.status, 400);
  });
});
