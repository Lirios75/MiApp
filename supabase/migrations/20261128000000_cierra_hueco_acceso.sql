-- Cierre del hueco de acceso (2026-11-28): antes, el rol `authenticated` podía insertar
-- `fecha_inicio_trial` con CUALQUIER valor (incluida una fecha en el futuro) al crear su propia
-- fila de `perfiles` — alguien con conocimientos técnicos podía llamar la API de Supabase
-- directamente (sin pasar por la pantalla de la app) y fingir una prueba gratis que nunca vence.
-- Desde este fix, `tieneAccesoAhora()` (lib/membership-fsm.ts) ya no lee `fecha_inicio_trial`
-- para decidir el acceso de nadie, así que esa fecha ya no sirve para colarse — pero se revoca
-- el permiso de todas formas, en vez de dejar una puerta sin uso abierta por las dudas.
revoke insert (fecha_inicio_trial) on public.perfiles from authenticated;
grant insert (id) on public.perfiles to authenticated;
