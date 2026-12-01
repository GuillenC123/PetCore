// Integración real: API temporal y cuentas propias; no modifica cuentas existentes.
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const net = require('node:net');
const path = require('node:path');
const pool = require('../src/db');

async function main() {
  const reserva = net.createServer();
  await new Promise(resolve => reserva.listen(0, '127.0.0.1', resolve));
  const puerto = reserva.address().port;
  await new Promise(resolve => reserva.close(resolve));
  let servidor, token, mascotaId;
  const cuentas = [];
  const origen = `http://127.0.0.1:${puerto}/api`;
  async function pedir(ruta, metodo = 'GET', datos, status = 200, autorizacion = token) {
    const r = await fetch(origen + ruta, {
      method: metodo, signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(autorizacion ? { Authorization: `Bearer ${autorizacion}` } : {}) },
      ...(datos !== undefined && { body: JSON.stringify(datos) }),
    });
    const cuerpo = r.status === 204 ? null : await r.json();
    assert.equal(r.status, status, `${metodo} ${ruta}: ${r.status} ${cuerpo?.error ?? ''}`);
    return cuerpo;
  }
  async function iniciar() {
    servidor = spawn(process.execPath, [path.join(__dirname, '../src/index.js')], {
      env: { ...process.env, PORT: String(puerto) }, stdio: 'ignore', windowsHide: true,
    });
    for (let i = 0; i < 60; i++) {
      try { await pedir('/estado'); return; }
      catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    throw Error('No inició la API temporal.');
  }
  async function detener() {
    if (!servidor || servidor.exitCode !== null) return;
    const proceso = servidor;
    await new Promise(resolve => { proceso.once('exit', resolve); proceso.kill(); });
  }
  async function registrar() {
    const correo = `adjuntos-${randomUUID()}@example.com`, password = randomUUID();
    const datos = await pedir('/auth/registro','POST',{nombre:'Prueba adjuntos',correo,password},201);
    cuentas.push({id:datos.usuario.id,correo,password});
    return datos;
  }
  try {
    await iniciar();
    const principal = await registrar(); token = principal.token;
    const mascota = await pedir('/mascotas','POST',{nombre:'Adjuntos temporal',raza:'Mestizo',especie:'Perro',edad:'2 años'},201);
    mascotaId = mascota.id;
    await pedir(`/mascotas/${mascotaId}/salud`,'PUT',{observaciones:[{id:1,tipo:'consulta',titulo:'Control',descripcion:'Prueba de persistencia',fecha:new Date(Date.now()-60000).toISOString()}]});
    // Supera el límite JSON de 1 MiB del resto de recursos; esta ruta está limitada aparte.
    const contenido = Buffer.alloc(1200 * 1024, 65); contenido.write('%PDF-1.4\n');
    const archivo = {nombre:'control.pdf',mime:'application/pdf',contenido:contenido.toString('base64')};
    const ruta = `/mascotas/${mascotaId}/adjuntos`;
    const [guardado] = await pedir(ruta,'POST',{clave:'observacion-1',archivos:[archivo]},201);
    assert.equal(guardado.contenido,undefined); assert.equal(guardado.bytes,contenido.length);
    assert.deepEqual((await pool.query('SELECT contenido FROM AdjuntoHistorial WHERE id=$1 AND mascota_id=$2',[guardado.id,mascotaId])).rows[0].contenido,contenido);
    const otra = await registrar();
    await pedir(`${ruta}/${guardado.id}`,'GET',undefined,404,otra.token);
    await pedir(`${ruta}/${guardado.id}`,'DELETE',undefined,404,otra.token);
    await pedir(ruta,'POST',{clave:'observacion-1',archivos:[archivo]},404,otra.token);
    await pedir(`${ruta}/${guardado.id}`,'GET',undefined,401,null);
    await pedir(ruta,'POST',{clave:'observacion-999',archivos:[archivo]},404);
    await pedir(ruta,'POST',{clave:'observacion-1',archivos:[{...archivo,mime:'image/png'}]},400);
    await detener(); await iniciar();
    const cuenta = cuentas[0];
    token = (await pedir('/auth/login','POST',{correo:cuenta.correo,password:cuenta.password})).token;
    const listado = await pedir('/mascotas');
    assert.equal(listado[0].archivos_historial[0].id,String(guardado.id));
    assert.ok(JSON.stringify(listado).length < 20000,'Las listas no descargan el contenido de los archivos');
    assert.equal((await pedir(`${ruta}/${guardado.id}`)).contenido,archivo.contenido,'Persiste tras reiniciar la API y volver a acceder');
    await pedir(`${ruta}/${guardado.id}`,'DELETE',undefined,204);
    await pedir(`${ruta}/${guardado.id}`,'GET',undefined,404);
    assert.equal((await pedir('/mascotas'))[0].archivos_historial.length,0);
    await pedir(ruta,'POST',{clave:'observacion-1',archivos:[archivo]},201);
    await pedir(`/mascotas/${mascotaId}`,'DELETE',undefined,204);
    assert.equal(Number((await pool.query('SELECT COUNT(*) FROM AdjuntoHistorial WHERE mascota_id=$1',[mascotaId])).rows[0].count),0,'Eliminar mascota elimina sus archivos');
    console.log('OK PostgreSQL real: contenido persistente, API reiniciada, nuevo acceso, metadatos, permisos, validación, borrado y cascada.');
  } finally {
    await detener();
    for (const cuenta of cuentas) {
      await pool.query('DELETE FROM Mascota WHERE usuario_id=$1',[cuenta.id]);
      await pool.query('DELETE FROM Usuario WHERE id=$1 AND correo=$2',[cuenta.id,cuenta.correo]);
    }
    await pool.end();
  }
}
main().catch(error => { console.error(error.message); process.exitCode=1; });
