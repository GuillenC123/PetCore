const express = require('express');
const pool = require('../db');
const { validarAdjuntos, idValido } = require('../validation/adjuntos');

const router = express.Router({ mergeParams: true });
const metadata = 'id::text, clave, nombre, mime, octet_length(contenido) AS bytes';
router.use((req, res, next) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'Identificador inválido.' });
  }
  res.set('Cache-Control', 'no-store');
  next();
});
router.use(express.json({ limit: '8mb' }));

router.post('/', async (req, res) => {
  let datos;
  try { datos = validarAdjuntos(req.body); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  let conexion;
  try {
    conexion = await pool.connect();
    await conexion.query('BEGIN');
    const mascota = await conexion.query('SELECT datos_salud FROM Mascota WHERE id = $1 AND usuario_id = $2 FOR UPDATE', [req.params.id, req.usuario.id]);
    if (!mascota.rowCount) { await conexion.query('ROLLBACK'); return res.status(404).json({ error: 'Mascota no encontrada.' }); }
    const [, tipo, id] = datos.clave.match(/^(cita|carnet|tratamiento|observacion)-(-?\d+)$/);
    let existe;
    if (tipo === 'cita') {
      existe = (await conexion.query("SELECT 1 FROM CitaMedica WHERE id = $1 AND mascota_id = $2 AND usuario_id = $3 AND estado = 'completado'", [id, req.params.id, req.usuario.id])).rowCount > 0;
    } else {
      const lista = { carnet: 'carnet', tratamiento: 'tratamientos', observacion: 'observaciones' }[tipo];
      existe = (mascota.rows[0].datos_salud?.[lista] ?? []).some((registro) => String(registro.id) === id && (tipo !== 'carnet' || registro.fecha_aplicacion));
    }
    if (!existe) { await conexion.query('ROLLBACK'); return res.status(404).json({ error: 'El evento del historial ya no está disponible. Actualiza la ficha.' }); }
    const cantidad = await conexion.query('SELECT COUNT(*)::int AS total FROM AdjuntoHistorial WHERE mascota_id = $1', [req.params.id]);
    if (cantidad.rows[0].total + datos.archivos.length > 20) {
      await conexion.query('ROLLBACK'); return res.status(409).json({ error: 'La mascota admite hasta 20 adjuntos. Elimina alguno antes de añadir más.' });
    }
    const guardados = [];
    for (const archivo of datos.archivos) {
      const resultado = await conexion.query(`INSERT INTO AdjuntoHistorial(mascota_id, clave, nombre, mime, contenido) VALUES ($1,$2,$3,$4,$5) RETURNING ${metadata}`,
        [req.params.id, datos.clave, archivo.nombre, archivo.mime, archivo.contenido]);
      guardados.push(resultado.rows[0]);
    }
    await conexion.query('COMMIT');
    res.status(201).json(guardados);
  } catch {
    if (conexion) await conexion.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'No se pudieron guardar los adjuntos.' });
  } finally { conexion?.release(); }
});

router.get('/:adjuntoId', async (req, res) => {
  if (!idValido(req.params.adjuntoId)) return res.status(400).json({ error: 'Identificador inválido.' });
  try {
    const resultado = await pool.query(`SELECT a.nombre, a.mime, a.contenido FROM AdjuntoHistorial a
      JOIN Mascota m ON m.id = a.mascota_id WHERE a.id = $1 AND a.mascota_id = $2 AND m.usuario_id = $3`,
    [req.params.adjuntoId, req.params.id, req.usuario.id]);
    if (!resultado.rowCount) return res.status(404).json({ error: 'Adjunto no encontrado.' });
    const archivo = resultado.rows[0];
    res.json({ nombre: archivo.nombre, mime: archivo.mime, contenido: archivo.contenido.toString('base64') });
  } catch { res.status(500).json({ error: 'No se pudo recuperar el adjunto.' }); }
});

router.delete('/:adjuntoId', async (req, res) => {
  if (!idValido(req.params.adjuntoId)) return res.status(400).json({ error: 'Identificador inválido.' });
  try {
    const resultado = await pool.query(`DELETE FROM AdjuntoHistorial a USING Mascota m
      WHERE a.mascota_id = m.id AND a.id = $1 AND a.mascota_id = $2 AND m.usuario_id = $3`,
    [req.params.adjuntoId, req.params.id, req.usuario.id]);
    if (!resultado.rowCount) return res.status(404).json({ error: 'Adjunto no encontrado.' });
    res.sendStatus(204);
  } catch { res.status(500).json({ error: 'No se pudo eliminar el adjunto.' }); }
});

module.exports = router;
