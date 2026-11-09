ALTER TABLE Mascota ADD COLUMN IF NOT EXISTS estado_salud VARCHAR(16)
    CHECK (estado_salud IN ('saludable', 'malestar', 'sin_registrar'));
