-- MATRIZ falsea la biometría del portador: el jugador ve NOMINAL aunque la gestación suba.
ALTER TABLE player_state ADD COLUMN fake_biometrics BOOLEAN NOT NULL DEFAULT FALSE;
