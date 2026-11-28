'use client';

// Persistencia real de la app interna (Sesión 6) — reemplaza el localStorage
// de Sesión 5. Las funciones puras (racha, semanas, reflexión...) siguen en
// lib/app.ts sin cambios; esto solo lee/escribe las 3 tablas de Supabase
// (perfiles/checkins/metas — ver supabase/migrations/).

import {
  calcularRacha,
  hoyISO,
  OBJETIVO_HABITO_DIAS,
  planificadorVacio,
  type EstadoApp,
  type EstadoSemaforo,
  type Frecuencia,
  type HabitoSemanal,
  type ModoMeta,
  type ObjetivoSemanal,
  type PlanificadorSemana,
  type TareaDia,
} from '@/lib/app';
import { crearClienteSupabase } from './client';

async function usuarioId(): Promise<string> {
  const supabase = crearClienteSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Sin sesión activa');
  return data.user.id;
}

export async function obtenerEstadoApp(): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();

  const [{ data: perfil }, { data: checkins, error: errorCheckins }, { data: metas, error: errorMeta }] = await Promise.all([
    supabase
      .from('perfiles')
      .select('fecha_inicio_trial, avatar_url, status, hotmart_plan_name, trial_ends_at, access_until')
      .eq('id', uid)
      .maybeSingle(),
    supabase.from('checkins').select('fecha, estado, nota, emocion, entradas, gastos').eq('user_id', uid).order('fecha'),
    supabase
      .from('metas')
      .select('id, tipo, nombre, modo, objetivo, actual, frecuencia, fecha_limite')
      .eq('user_id', uid)
      .order('created_at'),
  ]);
  if (errorCheckins) throw errorCheckins;
  if (errorMeta) throw errorMeta;

  let fechaInicioTrial = perfil?.fecha_inicio_trial ?? null;
  if (!perfil) {
    // Solo se manda `id` — `fecha_inicio_trial` ya NO es insertable desde el cliente (2026-11-28,
    // migración de cierre del hueco): antes se podía mandar cualquier fecha aquí mismo (incluso
    // una en el futuro) para fingir una prueba gratis eterna. El valor real lo pone el DEFAULT de
    // la columna en el servidor (today, hora UTC) — `hoyISO()` aquí es solo para mostrarlo ya
    // mismo en pantalla sin esperar a releer la fila.
    fechaInicioTrial = hoyISO();
    const { error } = await supabase.from('perfiles').insert({ id: uid });
    if (error) throw error;
  }

  return {
    checkins: (checkins ?? []).map((c) => ({
      fecha: c.fecha,
      estado: c.estado as EstadoSemaforo,
      nota: c.nota ?? null,
      emocion: c.emocion ?? null,
      entradas: c.entradas === null || c.entradas === undefined ? null : Number(c.entradas),
      gastos: c.gastos === null || c.gastos === undefined ? null : Number(c.gastos),
    })),
    metas: (metas ?? []).map((m) => ({
      id: m.id,
      tipo: m.tipo,
      nombre: m.nombre,
      modo: m.modo as ModoMeta,
      objetivo: Number(m.objetivo),
      actual: Number(m.actual),
      frecuencia: (m.frecuencia as Frecuencia | null) ?? null,
      fechaLimite: m.fecha_limite ?? null,
    })),
    fechaInicioTrial,
    avatarUrl: perfil?.avatar_url ?? null,
    estadoMembresia: (perfil?.status as EstadoApp['estadoMembresia']) ?? null,
    planHotmart: perfil?.hotmart_plan_name ?? null,
    trialTerminaEl: perfil?.trial_ends_at ?? null,
    accesoHasta: perfil?.access_until ?? null,
  };
}

const TIPOS_FOTO_VALIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO_FOTO = 5 * 1024 * 1024; // 5 MB

/** Sube la foto de perfil al bucket "avatars" (sobrescribe la anterior si ya tenía una) y
 * guarda su URL en perfiles.avatar_url. */
export async function subirFotoPerfilSupabase(archivo: File): Promise<EstadoApp> {
  if (!TIPOS_FOTO_VALIDOS.includes(archivo.type)) {
    throw new Error('Solo se aceptan fotos JPG, PNG o WEBP.');
  }
  if (archivo.size > TAMANO_MAXIMO_FOTO) {
    throw new Error('La foto pesa más de 5 MB — elige una más liviana.');
  }

  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const extension = archivo.type === 'image/png' ? 'png' : archivo.type === 'image/webp' ? 'webp' : 'jpg';
  const ruta = `${uid}/avatar.${extension}`;

  const { error: errorSubida } = await supabase.storage
    .from('avatars')
    .upload(ruta, archivo, { upsert: true, contentType: archivo.type });
  if (errorSubida) throw errorSubida;

  const { data: publica } = supabase.storage.from('avatars').getPublicUrl(ruta);
  const urlConCacheBust = `${publica.publicUrl}?t=${Date.now()}`;

  const { error: errorGuardado } = await supabase
    .from('perfiles')
    .update({ avatar_url: urlConCacheBust })
    .eq('id', uid);
  if (errorGuardado) throw errorGuardado;

  return obtenerEstadoApp();
}

export async function registrarCheckInSupabase(estadoSemaforo: EstadoSemaforo): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('checkins')
    .upsert({ user_id: uid, fecha: hoyISO(), estado: estadoSemaforo }, { onConflict: 'user_id,fecha' });
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Guarda (o borra, si llega vacío) la nota opcional "¿en qué se te fue?" del check-in de hoy —
 * no toca el estado tranquilo/alerta ya marcado. */
export async function registrarNotaCheckInSupabase(nota: string): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('checkins')
    .update({ nota: nota.trim() || null })
    .eq('user_id', uid)
    .eq('fecha', hoyISO());
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Guarda (o borra, si llega null) la emoción opcional de hoy — se ofrece DESPUÉS de marcar
 * el Semáforo, nunca lo reemplaza. */
export async function registrarEmocionCheckInSupabase(emocion: string | null): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('checkins')
    .update({ emocion })
    .eq('user_id', uid)
    .eq('fecha', hoyISO());
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Guarda cuánto entró y cuánto salió hoy — ambos opcionales e independientes entre sí
 * (dejar uno vacío no borra el otro). */
export async function registrarMontosDiaSupabase(entradas: number | null, gastos: number | null): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('checkins')
    .update({ entradas, gastos })
    .eq('user_id', uid)
    .eq('fecha', hoyISO());
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Suma (o resta, con delta negativo) a lo que ya llevaba hoy — para cuando hay varias entradas
 * o gastos en el mismo día y la usuaria no quiere calcular el total a mano cada vez. */
export async function agregarMontosDiaSupabase(deltaEntradas: number, deltaGastos: number): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { data: actual, error: errorLectura } = await supabase
    .from('checkins')
    .select('entradas, gastos')
    .eq('user_id', uid)
    .eq('fecha', hoyISO())
    .maybeSingle();
  if (errorLectura) throw errorLectura;
  const nuevasEntradas = Math.max(0, Number(actual?.entradas ?? 0) + deltaEntradas);
  const nuevosGastos = Math.max(0, Number(actual?.gastos ?? 0) + deltaGastos);
  const { error } = await supabase
    .from('checkins')
    .update({ entradas: nuevasEntradas, gastos: nuevosGastos })
    .eq('user_id', uid)
    .eq('fecha', hoyISO());
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Crea una meta nueva en modo "monto" (ahorrar / salir de deuda) — ahora INSERTA una fila
 * más, no reemplaza la existente: la usuaria puede tener varias metas a la vez. */
export async function crearMetaMontoSupabase(
  tipo: string,
  nombre: string,
  objetivo: number,
  actual: number,
  frecuencia: Frecuencia,
  fechaLimite: string | null
): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase.from('metas').insert({
    user_id: uid,
    tipo,
    nombre,
    modo: 'monto',
    objetivo: Math.max(1, objetivo),
    actual: Math.max(0, actual),
    frecuencia,
    fecha_limite: fechaLimite,
  });
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Cambiar el nombre, la frecuencia, el monto total y/o la fecha límite de una meta "monto"
 * ya creada (Editar en /app/meta) — no toca cuánto lleva ahorrado (actual). */
export async function actualizarDetalleMetaSupabase(
  id: string,
  nombre: string,
  frecuencia: Frecuencia,
  objetivo: number,
  fechaLimite: string | null
): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('metas')
    .update({ nombre, frecuencia, objetivo: Math.max(1, objetivo), fecha_limite: fechaLimite })
    .eq('user_id', uid)
    .eq('id', id);
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Crea una meta nueva en modo "hábito" (dejar impulso / entender) — se mide con la racha
 * real, nunca a mano. Varias metas en hábito comparten la misma racha (ver metaSincronizada). */
export async function crearMetaHabitoSupabase(tipo: string, nombre: string, checkins: EstadoApp['checkins']): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('metas')
    .insert({ user_id: uid, tipo, nombre, modo: 'habito', objetivo: OBJETIVO_HABITO_DIAS, actual: calcularRacha(checkins) });
  if (error) throw error;
  return obtenerEstadoApp();
}

export async function registrarAvanceMetaSupabase(id: string, delta: number): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { data: metaActual, error: errorLectura } = await supabase
    .from('metas')
    .select('actual')
    .eq('user_id', uid)
    .eq('id', id)
    .maybeSingle();
  if (errorLectura) throw errorLectura;
  if (!metaActual) return obtenerEstadoApp();
  const nuevoActual = Math.max(0, Number(metaActual.actual) + delta);
  const { error } = await supabase.from('metas').update({ actual: nuevoActual }).eq('user_id', uid).eq('id', id);
  if (error) throw error;
  return obtenerEstadoApp();
}

/** Borra una meta — acción irreversible, la UI pide confirmar antes de llamar esto. */
export async function eliminarMetaSupabase(id: string): Promise<EstadoApp> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase.from('metas').delete().eq('user_id', uid).eq('id', id);
  if (error) throw error;
  return obtenerEstadoApp();
}

// ── Planeador Semanal (Sesión 8) — ver lib/app.ts. Una fila por usuaria+semana; cada "actualizar"
// hace upsert tocando SOLO su columna (mismo patrón que registrarCheckInSupabase): si la fila de
// esa semana no existe todavía, se crea con los defaults de la tabla para el resto de campos. ──

export async function obtenerPlanificadorSemana(semanaInicio: string): Promise<PlanificadorSemana> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { data, error } = await supabase
    .from('planificador_semanas')
    .select('objetivos, agua, habitos, tareas, notas, gratitud')
    .eq('user_id', uid)
    .eq('semana_inicio', semanaInicio)
    .maybeSingle();
  if (error) throw error;
  if (!data) return planificadorVacio(semanaInicio);
  return {
    semanaInicio,
    // compatibilidad hacia atrás: los objetivos se guardaban como string[] antes de que la
    // usuaria pidiera poder marcarlos como cumplidos — un string suelto se trata como "sin marcar".
    objetivos: ((data.objetivos as (string | ObjetivoSemanal)[] | null) ?? []).map((o) =>
      typeof o === 'string' ? { texto: o, hecho: false } : o
    ),
    agua: (data.agua as number[] | null) ?? [0, 0, 0, 0, 0, 0, 0],
    habitos: (data.habitos as HabitoSemanal[] | null) ?? [],
    tareas: (data.tareas as TareaDia[][] | null) ?? [[], [], [], [], [], [], []],
    notas: data.notas ?? '',
    gratitud: (data.gratitud as string[] | null) ?? [],
  };
}

async function upsertCampoPlanificador(semanaInicio: string, campo: string, valor: unknown): Promise<void> {
  const supabase = crearClienteSupabase();
  const uid = await usuarioId();
  const { error } = await supabase
    .from('planificador_semanas')
    .upsert({ user_id: uid, semana_inicio: semanaInicio, [campo]: valor }, { onConflict: 'user_id,semana_inicio' });
  if (error) throw error;
}

export async function actualizarObjetivosSemana(semanaInicio: string, objetivos: ObjetivoSemanal[]): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'objetivos', objetivos);
}

export async function actualizarAguaSemana(semanaInicio: string, agua: number[]): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'agua', agua);
}

export async function actualizarHabitosSemana(semanaInicio: string, habitos: HabitoSemanal[]): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'habitos', habitos);
}

export async function actualizarTareasSemana(semanaInicio: string, tareas: TareaDia[][]): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'tareas', tareas);
}

export async function actualizarNotasSemana(semanaInicio: string, notas: string): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'notas', notas.trim() || null);
}

export async function actualizarGratitudSemana(semanaInicio: string, gratitud: string[]): Promise<void> {
  await upsertCampoPlanificador(semanaInicio, 'gratitud', gratitud);
}

export async function cerrarSesionSupabase(): Promise<void> {
  const supabase = crearClienteSupabase();
  await supabase.auth.signOut();
  try {
    window.localStorage.removeItem('respira_plan');
    window.localStorage.removeItem('respira_onboarding');
    window.localStorage.removeItem('respira_notificaciones');
  } catch {
    // localStorage no disponible — no hay nada que limpiar.
  }
}
