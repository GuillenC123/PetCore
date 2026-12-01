-- Los archivos pertenecen a una mascota y se eliminan con ella.
CREATE TABLE IF NOT EXISTS AdjuntoHistorial (
    id BIGSERIAL PRIMARY KEY,
    mascota_id BIGINT NOT NULL REFERENCES Mascota(id) ON DELETE CASCADE,
    clave VARCHAR(100) NOT NULL,
    nombre VARCHAR(180) NOT NULL,
    mime VARCHAR(32) NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
    contenido BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 1 AND 5242880),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_adjunto_historial_mascota_clave ON AdjuntoHistorial(mascota_id, clave, id);
