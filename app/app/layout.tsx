// APP INTERNA — shell con nav inferior. Protegida con sesión real de
// Supabase Auth (Sesión 6): sin sesión, redirige a /entrar — nadie ve datos
// de otra persona ni una app "vacía" haciéndose pasar por la de alguien más.
// AppFondo necesita `isolate` en el padre (mismo bug ya documentado en
// components/funnel/ui.tsx: sin isolate, el bg del padre tapa el fondo
// decorativo).
//
// GATE DE ACCESO (2026-11-25, hueco de seguridad real cerrado; endurecido 2026-11-28): tener
// sesión NO basta — se lee `perfiles` y se decide con `tieneAccesoAhora` (FSM pura en
// lib/membership-fsm.ts): sin acceso vigente (prueba gratis vencida, sin pago, cancelada fuera
// de su ciclo ya pagado, etc.) → al paywall, no a la app. Desde el 2026-11-28, SIN `status` no
// hay acceso — ya no existe una prueba gratis local solo por tener sesión (ver nota de
// `tieneAccesoAhora`); /entrar tampoco crea cuentas nuevas por su cuenta, así que llegar aquí
// sin `status` solo pasa si la dueña creó la cuenta a mano sin ponerle estado todavía.

import { redirect } from 'next/navigation';
import { AppFondo, BottomNav } from '@/components/app/ui';
import { crearClienteSupabaseServidor } from '@/lib/supabase/server';
import { tieneAccesoAhora, type EstadoMembresia } from '@/lib/membership-fsm';

export default async function AppInternaLayout({ children }: { children: React.ReactNode }) {
  const supabase = await crearClienteSupabaseServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/entrar');

  const { data: perfil } = await supabase
    .from('perfiles')
    .select('status, trial_ends_at, access_until, grace_ends_at')
    .eq('id', data.user.id)
    .maybeSingle();

  const acceso = tieneAccesoAhora(
    {
      status: (perfil?.status ?? null) as EstadoMembresia | null,
      trialEndsAt: perfil?.trial_ends_at ?? null,
      accessUntil: perfil?.access_until ?? null,
      graceEndsAt: perfil?.grace_ends_at ?? null,
    },
    new Date()
  );
  if (!acceso) redirect('/paywall');

  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)] [font-family:var(--font-body)]">
      <AppFondo />
      <div className="mx-auto flex w-full max-w-[500px] flex-1 flex-col">{children}</div>
      <BottomNav />
    </div>
  );
}
