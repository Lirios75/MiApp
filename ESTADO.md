# ESTADO — Respira
Última actualización: 2026-11-28 | Sesión actual: 8

🔒 CHECKPOINT (2026-11-28) — auditoría completa del sistema de venta pedida por la usuaria (acceso,
recorrido Hotmart, píxel de Meta). Arreglados puntos 1 y 3 (punto 2 — compra real de punta a
punta — queda pendiente de hacer JUNTAS, es la próxima acción).

**Punto 1 — cierre del hueco de acceso (más estricto que el fix del 25-nov):**
- `app/entrar/page.tsx`: `signInWithOtp` ahora manda `shouldCreateUser: false` — ya NO se crean
  cuentas nuevas solas con solo escribir un correo. Si el correo no tiene cuenta, mensaje
  amigable con link a la landing ("empieza tu prueba gratis aquí") en vez de un error feo.
- `lib/membership-fsm.ts` (`tieneAccesoAhora`): se QUITÓ la "prueba gratis local" que daba 7 días
  gratis solo por tener una fila de perfil, sin ningún evento de Hotmart. Ahora: sin `status` real
  (viene de Hotmart o lo pone la dueña a mano) → CERO acceso, siempre. Efecto colateral bueno: de
  paso se cerró un fail-open que encontré (`app/app/layout.tsx` dejaba pasar si la consulta de
  `perfil` fallaba o no traía fila — ahora cualquier caso sin `perfil.status` va al paywall).
- `lib/supabase/datos.ts` + migración `20261128000000_cierra_hueco_acceso.sql`: se revocó el
  permiso que dejaba al cliente (con la llave pública) insertar `fecha_inicio_trial` con
  CUALQUIER fecha (incluida una en el futuro) llamando la API de Supabase directo, sin pasar por
  la pantalla — hueco técnico que ya no tiene efecto en el acceso (el campo ni se lee para eso)
  pero se cerró igual, no dejar una puerta sin uso abierta "por si las dudas".
- **Acceso manual para las 3 usuarias de prueba** (`linarios31@gmail.com`,
  `apoyolaboral1231@gmail.com`, `apoyogyr@gmail.com`): las 3 ya quedaron con `status = active` en
  `perfiles` (la primera se hizo a mano en esta sesión; las otras 2 ya lo tenían de antes, de
  compras de prueba reales por Hotmart) — acceso ilimitado, sin fecha de vencimiento.
- **Receta sin programar para agregar más adelante** (hasta ~10 amigas): (1) Supabase →
  Authentication → Users → "Add user" → poner el correo → crear. (2) Copiar el User UID que
  queda. (3) Table Editor → `perfiles` → Insert row → `id` = ese UID, `status` = `active` → guardar.
  Con eso esa persona ya puede pedir su enlace mágico en `/entrar` con acceso ilimitado.
- Verificado: tsc ✓ build ✓ · 13 pruebas puras de `tieneAccesoAhora`/`tieneAccesoCompleto`/
  `transicionValida` (sin status→sin acceso así tenga fechas falsas, active/trialing/cancelled/
  past_due vigentes y vencidos, refunded/chargeback, no reactivar un reembolso) — todas pasaron ·
  Playwright mockeando el gate del servidor: `status: 'active'` → se queda en `/app`; `status: null`
  (sin fila o sin estado) → redirige a `/paywall` (confirma el fail-open cerrado) · Playwright
  mockeando `signInWithOtp` en `/entrar`: correo desconocido → mensaje amigable con link a la
  landing; correo conocido → sigue el flujo normal del código de 8 dígitos. Mocks revertidos y
  confirmados con `diff` contra el código real antes de commitear.

**Punto 3 — píxel de Meta (ahora SÍ avisa registro y compra):**
- `app/paywall/page.tsx`: dispara `CompleteRegistration` al llegar al paywall (el momento más
  cercano a "se registró" que existe — el modelo es onboarding-first, la cuenta de Supabase real
  recién se crea DESPUÉS de pagar, vía el webhook). Verificado con Playwright interceptando
  `window.fbq`: dispara correctamente después del `PageView`.
- `lib/meta-capi.ts` (nuevo): avisa el evento `Purchase` a Meta desde el SERVIDOR (Conversions
  API) — tiene que ser así porque el pago ocurre en Hotmart, no en nuestra página; nunca hay un
  "gracias por tu compra" en nuestro sitio donde disparar un píxel de navegador. El correo SIEMPRE
  va hasheado (SHA-256), nunca en texto plano. Limitación conocida y aceptada: sin IP ni
  user-agent de la compradora (Hotmart no los manda), el emparejamiento se apoya solo en el
  correo — menos preciso, pero infinitamente mejor que no avisar nada (que es lo que había antes).
  Conectado en `app/api/webhooks/hotmart/route.ts`, mismo punto y misma condición que el aviso de
  venta real a la dueña (`resultado === 'applied' && nuevoEstado === 'active'`) — nunca lanza por
  sí sola (ni si falta el token, ni si Meta rechaza el evento, ni si falla la red), para no tumbar
  el webhook ni afectar el acceso ya otorgado.
- **Pendiente de la usuaria**: generar el Access Token de la Conversions API en
  business.facebook.com/events_manager2 (pixel → Configuración → Conversions API → Generar
  token) y pegarlo en Vercel como `META_CAPI_TOKEN` — sin esto, el código NO lanza error, solo
  registra en el log que falta y no avisa la compra (fail-safe, no fail-loud).
- Verificado: tsc ✓ build ✓ · 7 pruebas puras de `avisarCompraRealAMeta` (sin token no llama a
  Meta y no lanza; con token arma el payload correcto — URL, `event_name: Purchase`, valor/moneda,
  correo hasheado de 64 caracteres hex y CONFIRMADO que el correo en texto plano no aparece en
  ningún lado del payload; si Meta rechaza el evento o la red falla, tampoco lanza) — las 7
  pasaron.

**Pendiente (punto 2, próxima acción con la usuaria):** hacer una compra real de punta a punta
(landing → Hotmart → pago real, ella puede reembolsarla después) para confirmar que todo el
camino funciona en producción, no solo en pruebas simuladas — nunca se ha visto un pago 100%
real pasar por TODO el camino.

✅ Publicado a producción (`main`) y confirmado por la usuaria con pruebas reales en vivo
(2026-11-28): `linarios31@gmail.com` entra normal con su código de 8 dígitos; un correo inventado
sin cuenta ve el mensaje "No encontramos una cuenta..." con link a la landing, sin enviar nada.
Los 2 cambios del punto 1 funcionan en producción tal como se diseñaron.

⏸️ PENDIENTE (2026-11-28, bloqueado del lado de la usuaria, no del código): el token de Meta
Conversions API no se puede generar todavía — el píxel de Respira no está dentro de un
"portafolio comercial" (Business Manager) en Meta, requisito previo de Meta para generar ese
token. Se deja para más adelante; mientras tanto `lib/meta-capi.ts` sigue en modo fail-safe (sin
`META_CAPI_TOKEN`, no avisa nada a Meta pero tampoco rompe el webhook ni el acceso — ya probado).
Cuando la usuaria arme el portafolio comercial, retomar: generar el token → pegarlo en Vercel como
`META_CAPI_TOKEN` → confirmar "configurada".

✅ PUNTO 2 CONFIRMADO (2026-11-28) — compra real de punta a punta hecha por la usuaria con
`linarios31+prueba@gmail.com` (truco del "+" de Gmail, confirmado que tanto la app como Hotmart lo
aceptan sin problema): landing → onboarding → paywall → checkout real de Hotmart → "Período Gratis"
(Hotmart NO cobró, solo validó la tarjeta) → llegó el correo de Respira con el código de 8 dígitos
→ entró a `/app` con acceso completo ("Hoy" normal, racha en 0 días porque es cuenta nueva). Camino
completo funcionando en producción, confirmado con evidencia real (capturas de Hotmart + Gmail +
la app).

Durante esta prueba salieron 2 hallazgos reales de la usuaria (no eran bugs del gate, son UX) — AMBOS
resueltos en el momento:
1. **El link "Entrar" de la landing era demasiado sutil** — la usuaria tocó el botón grande de
   compra por error, buscando cómo "entrar". Arreglado en `components/landing/Hero.tsx`: de
   `text-tertiary` sin subrayado a `text-primary` + `font-semibold` + subrayado. Mismo lugar,
   mismo tamaño — solo más notorio. Verificado: tsc ✓ build ✓ · capturas mobile/desktop en
   `docs/revisiones/hero-entrar-mobile-375.png`/`hero-entrar-desktop.png`. Publicado a producción.
2. **El correo del código solo tenía un link escondido ("Toca aquí"), sin la dirección escrita** —
   la usuaria no sabía a dónde ir si no confiaba en el link. Arreglado directamente por la usuaria
   en Supabase (Authentication → Emails → Templates → "Magic link or OTP"): se agregó la línea
   `<p>O entra tú misma en <strong>respira.ikigaihumano.com/entrar</strong> y usa el código de
   arriba.</p>` sin tocar las variables `{{ .Token }}`/`{{ .ConfirmationURL }}`. Guardado y
   confirmado por la usuaria. (Este cambio vive en la configuración de Supabase, no en este repo
   de código — no hay archivo que commitear por esto.)

También se ocultó el botón "Continuar con Google" en `/entrar` (pedido de la usuaria) — no estaba
conectado a nada real, solo mostraba "Muy pronto vas a poder entrar así"; podía confundir. Si se
activa en el futuro, debe seguir la misma regla del correo: solo deja entrar a cuentas existentes.

**Estado del sistema de venta tras esta sesión: los 3 puntos de la auditoría quedaron resueltos**
(1: cierre de acceso ✅, 2: recorrido completo confirmado con compra real ✅, 3: píxel con
CompleteRegistration funcionando ✅ y Purchase programado pero esperando el token de Meta
⏸️ bloqueado del lado de la usuaria, portafolio comercial pendiente).

✅ CHECKPOINT (2026-11-26) — la usuaria comparó la landing con la de un competidor (Penso, app
financiera chilena) que muestra botones "Descárgala en Google Play/App Store" justo en su página
de ventas. Se le explicó que no podemos copiar eso literalmente: esos botones implican presencia
real en las tiendas, que ella decidió NO perseguir (ver checkpoint 2026-11-19, optó por la
instalación gratis desde el navegador). Se agregó el equivalente honesto: una pregunta nueva en el
FAQ de la landing (`app/page.tsx`) — "¿Tengo que descargarla de alguna tienda?" → explica que se
instala gratis desde el navegador en iPhone/Android, sin tiendas. La usuaria pidió sumarlo directo,
sin relanzar el revisor-visual esta vez — cambio aislado (1 ítem más en el `<Faq>` ya certificado,
mismo patrón visual), no toca ninguno de los 5 defectos abiertos del veredicto NO LISTA anterior.
Verificado: tsc ✓ build ✓ · captura a 375px en `docs/revisiones/landing-faq-instalar-375.png`.
Nota aditiva completa en `docs/revisiones/landing-veredicto.md`.

💡 IDEA GUARDADA PARA MÁS ADELANTE (no es Respira, es otro proyecto futuro): la usuaria quiere
crear, en otro momento, una app de PRODUCTIVIDAD separada basada en Kaizen + Pomodoro (micro-
mejoras 1% diarias, "candado" de una mejora a la vez, auditoría de tiempo con 3 etiquetas
alto-impacto/operativo/desperdicio, temporizador de enfoque con bóveda de distracciones, revisión
semanal de amplificación). De ese contenido, SOLO 2 ideas puntuales ya se incorporaron A RESPIRA
(ver checkpoint de abajo, 2026-11-26) — el resto NO se construye aquí, sería un proyecto nuevo,
con su propia Constitución del Producto (01-IDEACION.md) cuando ella lo pida.

✅ CHECKPOINT (2026-11-26) — la usuaria pegó el contenido completo de un video de Kaizen +
Pomodoro (productividad/gestión del tiempo) y preguntó cómo implementarlo en Respira. Es un
sistema de OTRA app (temporizadores, auditoría de tiempo, bóveda de distracciones) — meterlo
entero habría sido construir una segunda app encima de la primera, pisando la FICHA-MODELO/
FICHA-AVATAR ya decididas (cosa juzgada). Se le explicó la tensión y se le ofrecieron 2 caminos
por AskUserQuestion; **eligió el chico: "Solo las 2 ideas que calzan"** — nada de módulo nuevo de
Enfoque/Pomodoro.
Implementado (ambas, pequeñas y aditivas, sin pantallas nuevas):
1. **Racha flexible** ("no rompas la racha dos veces", `lib/app.ts` `calcularRacha`): un solo día
   sin marcar el Semáforo ya NO resetea la racha a 0 — se perdona una vez (el número no sube ese
   día pero tampoco se pierde) y recién 2 días seguidos sin marcar la cortan de verdad. Nueva
   función `rachaEnPausa()` detecta el momento exacto (hoy y ayer sin marcar, pero con racha viva
   gracias al perdón) y dispara un aviso cálido en "Hoy" (`app/app/page.tsx`): "Ayer no marcaste,
   pero tu racha de X días sigue viva — retómala hoy." Beneficia también el "actual" de las metas
   modo hábito (`lib/app.ts`/`meta/page.tsx`), que reusan la misma función — más forgiving, sin
   tocarlas directamente. Cambio de bajo riesgo: incrementa clemencia, antes solo cortaba en seco.
2. **Candado Kaizen suave** ("consolida uno a la vez", `app/app/planeador/page.tsx`
   `HabitosCard`): al intentar sumar un 2º hábito o más en la misma semana, NO se bloquea — se
   muestra una invitación a pensarlo ("Consolida uno a la vez: suele rendir más que sumar varios
   de golpe.") con dos botones, "Mejor espero" (cancela) y "Agregarlo igual" (sigue sin fricción
   real). Deliberadamente blando, no un hard-lock: horas antes se le había confirmado a la usuaria
   que hábitos/tareas NO tienen límite — un bloqueo real habría contradicho esa respuesta sin
   avisarle; esto es una sugerencia que ella puede ignorar con un toque.
Verificado: tsc ✓ build ✓ (en el código real, sin mocks) · 10 pruebas puras de
`calcularRacha`/`rachaEnPausa` compilando el .ts a mano y corriendo con Node (racha simple, racha
desde ayer, 1 día perdonado, 2 días consecutivos SÍ resetean, perdón se gasta una sola vez, sin
checkins, hoy ya marcado desactiva el aviso) — las 10 pasaron · probado con Playwright mockeando
`crearClienteSupabaseServidor` + `obtenerEstadoApp`/`obtenerPlanificadorSemana` (gate `?mockseed=1`,
revertido después — el código real no tiene restos del mock, confirmado con `diff` contra backup):
captura de "Hoy" con el aviso de pausa en `docs/revisiones/hoy-racha-pausa-375.png`, captura del
candado + flujo completo "agregar 2º hábito → nudge → Agregarlo igual → aparece en la lista" en
`docs/revisiones/planeador-candado-kaizen-375.png`. Cambio aditivo sobre una pantalla ya cerrada
(Hoy, certificada) y sobre el Planeador (ya aceptado "tal cual" por decisión explícita de la
usuaria en la Sesión 8 anterior) — no amerita relanzar el revisor-visual completo, mismo criterio
que el ajuste de claridad de "Semana". Pendiente: que la usuaria lo use unos días y diga si el
aviso de pausa se siente útil o sobra, y si el candado debería ser más firme (hoy es 100%
saltable).

🔒 CHECKPOINT (2026-11-25) — BUG DE SEGURIDAD REAL encontrado y corregido: la app interna
(`/app/*`) solo revisaba que hubiera una sesión de Supabase — NUNCA volvía a mirar si esa
sesión tenía una prueba gratis vigente o un pago real. Cualquiera que creara una cuenta en
`/entrar` (sin pasar por Hotmart ni la landing) tenía acceso completo y gratis PARA SIEMPRE.
Se descubrió investigando la pregunta de la usuaria sobre dar acceso gratis a 8 personas.
De paso apareció un 2do bug relacionado: `tieneAccesoCompleto()` (lib/membership-fsm.ts) existía
pero no la llamaba nada en todo el proyecto, y además trataba el estado `'trialing'` como acceso
eterno (nunca comparaba contra `trial_ends_at`) — es decir, ni siquiera alguien que SÍ pasó por
Hotmart con el trial real quedaba protegido una vez pasados los 7 días.
Fix: `app/app/layout.tsx` ahora lee `perfiles` (status, trial_ends_at, access_until,
grace_ends_at, fecha_inicio_trial) después de confirmar la sesión, y decide con la nueva función
`tieneAccesoAhora()` (lib/membership-fsm.ts): si nunca hubo un evento de Hotmart, solo vale la
prueba gratis LOCAL de 7 días desde el primer ingreso (`fecha_inicio_trial`); si sí hubo un
evento de Hotmart, se respeta su estado real (`trialing` hasta `trial_ends_at`, `active` siempre,
`cancelled` hasta `access_until`, `past_due` hasta `grace_ends_at`, cualquier otro estado =
bloqueado). Sin acceso → directo a `/paywall` (no a una pantalla nueva — el paywall ya funciona
bien sin datos de onboarding, probado). También corregido `tieneAccesoCompleto()` para que
`'trialing'` sí venza.
Verificado: tsc ✓ build ✓ · 9 pruebas unitarias de la lógica pura (compilando el .ts a mano y
corriéndolo con Node, sin red) cubriendo los 9 casos reales (trial local vigente/vencido, sin
fila de perfil todavía, active/trialing-vigente/trialing-vencido/cancelled-vigente/
cancelled-vencido/refunded) — todas pasaron · probado end-to-end con Playwright mockeando
`crearClienteSupabaseServidor` y `obtenerEstadoApp`: una cuenta con prueba vencida cae en
`/paywall` y ve los planes reales sin romperse; una cuenta con `active` entra normal a "Hoy".
**Esto significa que las 8 personas de las que preguntó la usuaria SÍ pueden entrar gratis por
los primeros 7 días sin tarjeta (mandándoles el link de /entrar directo), pero después de esos 7
días el gate las manda al paywall como a cualquier otra — si ella quiere que tengan acceso más
largo, hay que extenderles `access_until`/cambiar su `status` a mano en Supabase (no hay UI
para esto todavía, sería la próxima mejora si lo pide).**
⚠️ Pendiente de probar en producción real (este sandbox no tiene red hacia el Supabase real):
que la usuaria pruebe con una cuenta de prueba cuyo trial ya venció y confirme que cae al
paywall, y que una cuenta con plan activo siga entrando normal — avisar si algo no cuadra.

✅ CHECKPOINT (2026-11-25) — re-certificación de la landing CERRADA por decisión de la usuaria
("ya no continúes con más vueltas... creo que ya es suficiente"). Pidió revisar la landing;
se relanzó el revisor-visual 2 veces más sobre la versión actual del código (ya sin los 3
motivos viejos del techo de septiembre — placeholders, "check-in", emojis — los 3 resueltos
hace semanas, documentado abajo en Problemas conocidos). Resultado real, con ojos frescos:
29/40·16/20·19/20 (pasada A) → se corrigieron 4 de sus 5 defectos (nav de anclas Precios/
Preguntas en desktop, feedback de carga + bloqueo de doble-tap en los CTA, salida "¿Ya tienes
cuenta?" en Oferta y CtaFinal, capturas por sección en vez de un PNG gigante de 14 mil px) →
32/40·15/20·18/20 (pasada B, NO LISTA todavía — craft bajó 1 punto por un defecto de METODOLOGÍA
de captura, no del código: las capturas por sección se tomaron a mitad de la animación de
entrada en 3 secciones, cortando contenido real que el código sí pinta). La usuaria decidió
parar aquí, con las 4 mejoras reales ya incorporadas. Cambiado en: `components/landing/Hero.tsx`
(nav de anclas desktop-only), `components/landing/ui.tsx` (`CtaButton` con spinner + router.push
+ bloqueo de doble-tap, respeta Cmd/Ctrl/Shift-click), `components/landing/Oferta.tsx` y
`CtaFinal.tsx` (link "¿Ya tienes cuenta? Entra aquí", nuevo prop `loginHref`), `app/page.tsx`
(conecta `loginHref="/entrar"` + `id="faq"` a Faq, antes sin id — #faq no hacía nada). Verificado:
tsc ✓ build ✓ · probado con Playwright que "Precios" navega a #oferta y que el CTA muestra el
spinner y llega a /onboarding · 10 capturas por sección + 1 de header desktop en
`docs/revisiones/landing-0{1-10}-*-375.png` y `landing-header-desktop.png`. Veredicto completo
de las 2 pasadas en `docs/revisiones/landing-veredicto.md` (historial de todas las rondas
anteriores conservado debajo). Pendiente SI se retoma en el futuro (NO ahora, por pedido de la
usuaria): recapturar Solución/Problema/CtaFinal esperando a que termine el stagger de entrada
antes de la captura, decidir si el EcoAnillo del Hero se sube de opacidad/grosor o se retira (en
mobile real sigue sin notarse), agregar timeout+reintento al spinner del CTA si /onboarding tarda,
y revisar el contraste real del link "¿Ya tienes cuenta?" sobre el fondo oscuro de CtaFinal.

⏸️ CHECKPOINT (2026-11-25) — la usuaria avisó, con captura real de su celular: la gente "casi no
entiende" el gráfico de barras "Últimas 4 semanas" en Semana (altura y color sin explicación).
Fix: subtítulo fijo ("Qué parte de cada semana marcaste tranquila"), leyenda de color
(verde=más tranquila, naranja=más de alerta — mismo lenguaje que el resto de la app) y el %
exacto escrito ENCIMA de cada barra (antes solo la altura, a ojo); semanas sin ningún día marcado
muestran "—" en vez de inventar un porcentaje. Cambiado en: `app/app/semana/page.tsx`
(`TendenciaSemanas`). No tocó la base de datos. Verificado: tsc ✓ build ✓ · captura real a 375px
con datos de prueba (2 semanas 100% tranquilas, 1 sin datos, 1 con un solo día de alerta) en
`docs/revisiones/semana-tendencia-375.png` — reproduce fielmente la duda real de la usuaria
(semana sin datos y semana de alerta, antes indistinguibles). Pantalla ya certificada (Semana) —
cambio aditivo de claridad, no amerita relanzar el revisor-visual completo. Pendiente: que la
usuaria lo revise en la app real.

⏸️ CHECKPOINT (2026-11-19) — la usuaria preguntó "¿cómo hago para que la app me aparezca en Play
Store y Safari?". Se le explicó la diferencia: hoy la app YA se instala gratis desde el navegador
(Chrome/Safari → "Agregar a pantalla de inicio") en cualquier celular; entrar a las TIENDAS
oficiales (Play Store/App Store) es un trámite aparte, con costo (Google $25 una vez, Apple $99/
año) y revisión de ellos. **La usuaria eligió la opción gratuita/recomendada** — no tiendas por
ahora. Hecho: antes el único aviso de instalación era `InstalarAppAviso` en "Hoy", que aparecía
UNA sola vez y desaparecía para siempre al cerrarlo (localStorage) — si la clienta no instalaba
ahí mismo, no había otra forma de encontrar las instrucciones. Agregada una fila PERMANENTE
"Instalar en tu celular" dentro de Ajustes en `app/app/cuenta/page.tsx` — siempre visible, se
expande al tocarla y muestra las instrucciones correctas según el celular (detecta iOS/Android
por user-agent; si ya está instalada, dice "Ya la tienes instalada ✓"; en computador, explica que
hay que abrir el enlace desde el celular). No se tocó `InstalarAppAviso` (el aviso de una vez
sigue igual, esto es un refuerzo permanente, no un reemplazo). Verificado: tsc ✓ build ✓ ·
capturas reales a 375px simulando Android e iPhone (user-agent real de cada uno, no solo visual)
en `docs/revisiones/cuenta-instalar-android-375.png` y `cuenta-instalar-ios-375.png` — ambas
muestran el texto correcto para su plataforma. Pantalla secundaria (Cuenta, sin revisor-visual obligatorio) — cambio aditivo simple,
no amerita relanzar el revisor. Pendiente: que la usuaria lo revise en su celular real.

✅ CHECKPOINT (2026-11-16) — Fase 2 (Planeador Semanal, 5to ícono "Plan") CERRADA — la usuaria
decidió dejarla así tras 4 rondas de revisor-visual: "Ya déjala así y continúa". Construida:
objetivos (3 líneas), agua por día, hábitos personalizados con checklist L-D, tareas por día con
"Deshacer" al borrar, gratitud y notas — todo en tarjetas colapsables (solo Agua y Tareas abren
por defecto). Header con el anillo de la marca (doble aro, abertura de 270° real de
`components/RespiraMark.tsx`) mostrando datos reales: verde = % de hábitos cumplidos, naranja =
% de tareas hechas, con leyenda. Nueva tabla `planificador_semanas` (RLS + grants incluidos en la
misma migración, lección aprendida del bug de grants de octubre) en
`supabase/migrations/20261116000000_planificador_semanal.sql`.
Historial del revisor-visual (primera pantalla de este tipo → obligatorio): ronda 1 → NO LISTA
27/40·12/20 (sin feedback de error, sin confirmación consistente al borrar, sin feedback de tap,
6 tarjetas abiertas a la vez sin acción primaria, sin dispositivo ownable) → ronda 2 → NO LISTA
33/40·13/20 (los 5 anteriores resueltos; quedó pendiente: aviso de error poco visible al hacer
scroll, anillo genérico de un solo color) → ronda 3 → NO LISTA 30/40·15/20 (craft subió a
sobresaliente en movimiento 4/4; 2 fixes de esa ronda introdujeron defectos nuevos: contraste
blanco-sobre-naranja y contradicción de color entre el anillo y el check de tarea) → ronda 4:
corregidos ambos (texto oscuro sobre naranja, check de tarea pasa a naranja, anillo con la
abertura real de 270°, títulos dentro de la escala catalogada 19px, degradé de scroll en los
chips de día) — **la 4ª pasada del revisor no alcanzó a terminar (se reinició el contenedor) y la
usuaria pidió parar ahí antes de relanzarla.** Queda SIN certificación formal (nunca llegó a
"Veredicto: LISTA"), aceptada por decisión explícita de la usuaria — mismo patrón que landing/
onboarding (ver Problemas conocidos). Verificado lo que si se puede verificar sin el revisor:
tsc ✓ build ✓ · captura real a 375px en `docs/revisiones/planeador-375.png` · veredicto completo
de las 4 rondas en `docs/revisiones/planeador-veredicto.md`. No re-abrir esta pantalla ni
relanzar el revisor sobre ella sin que la usuaria lo pida.
**MIGRACIÓN YA EJECUTADA POR LA USUARIA (2026-11-16) — "Success. No rows returned", confirmado
por captura.** La Fase 2 queda 100% lista para usar en la app real.

⏸️ CHECKPOINT (2026-11-16, tarde) — pedido de la usuaria: "Los objetivos no se miden?". Los
objetivos de la semana eran solo texto (sin marcar cumplido), a diferencia de hábitos/tareas.
Agregado: cada objetivo ahora tiene su propio check — el mismo círculo numerado (1/2/3) es el
botón; al tocarlo se convierte en un ✓ y el texto queda tachado (mismo lenguaje visual que el
check de "tarea hecha"). No se puede marcar un objetivo vacío. Gratitud NO cambió — sigue siendo
solo texto, no se "cumple" (decisión de diseño: gratitud no es una meta). Cambiado en: `lib/app.ts`
(nuevo tipo `ObjetivoSemanal = {texto, hecho}`, `PlanificadorSemana.objetivos` pasa de `string[]` a
`ObjetivoSemanal[]`), `lib/supabase/datos.ts` (`obtenerPlanificadorSemana` lee con compatibilidad
hacia atrás — si encuentra un string suelto de antes del cambio, lo trata como "sin marcar", no
revienta; `actualizarObjetivosSemana` ahora guarda objetos), `app/app/planeador/page.tsx` (nuevo
componente `ObjetivosSemanaCard`, separado de `ObjetivosCard` que sigue sirviendo solo para
Gratitud). El anillo del header NO se tocó — sigue siendo solo hábitos/tareas, sin mezclar un
tercer color. Verificado: tsc ✓ build ✓ · captura real a 375px con el objetivo 1 marcado
(tachado + check azul, resumen "1/3 cumplidos") en `docs/revisiones/planeador-375.png`. Cambio
aditivo sobre una pantalla ya aceptada sin certificación formal — no amerita relanzar el
revisor-visual completo. Pendiente: que la usuaria pruebe marcar un objetivo en la app real.

⏸️ CHECKPOINT (2026-11-16) — construyendo "Mi año en píxeles" dentro de Semana → pestaña Año. La
usuaria mostró fotos de un planeador físico de papel ("Mi año en píxeles" + "Planeador Semanal") y
pidió adaptar eso a la app, ya cerrando el año. Se le presentó el filtro de feature: "Mi año en
píxeles" encaja perfecto (visualiza datos que la app YA guarda — el Semáforo de cada día — sin
pedir nada nuevo); "Planeador Semanal" (objetivos/agua/hábitos/gratitud/tareas) es ajeno a la
promesa central (dejar de gastar por ansiedad). **Decisión de la usuaria: quiere LAS DOS cosas**
("sería un buen completo... para el inicio del año") — override informado y explícito, se respeta.
Se dividió en 2 fases: Fase 1 = Año en píxeles (ahora, sin tabla nueva) — Fase 2 = Planeador
Semanal (más grande, necesita tabla nueva en Supabase + decidir dónde vive en la navegación).
Fase 1: agregado componente `AnioEnPixeles` en `app/app/semana/page.tsx` (pestaña "Año", debajo
del toggle, antes de "Cómo te fue") — una fila por mes, un cuadrito de 8px por día posible, verde
si tranquilo, naranja si alerta, gris si no marcado, invisible si el día aún no llega o el mes no
tiene ese día. Solo informativo (a 8px no es tappable). Verificado: tsc ✓ build ✓ · captura real a
375px en `docs/revisiones/ano-pixeles-375.png` (se ve bien: 12 filas ENE-NOV con datos, DIC vacío
por ser futuro, leyenda Tranquilo/Alerta clara). Pantalla secundaria (ampliación aditiva de Semana,
ya certificada) — no amerita relanzar el revisor-visual completo.
**Pendiente de la usuaria**: responder si el Planeador Semanal (Fase 2) va como un 5to ícono en la
barra de abajo o dentro de una pestaña que ya existe — antes de diseñar su tabla y pantalla.

✅ CHECKPOINT (2026-11-04, noche) — aviso de "instala el ícono en tu pantalla de inicio" dentro de
la app. La usuaria notó un riesgo real: su hija supo instalar el ícono porque ella la ayudó a mano
(el mismo truco de siempre), pero una clienta real sin esa ayuda recibe el enlace/código, entra a
la app en el navegador, y no tiene forma de saber que puede (y conviene) guardarla como un ícono
en su pantalla de inicio — "por eso a lo mejor pueden solicitar reembolso" (preocupación válida:
si no "se siente como una app", pierde credibilidad).
Fix: nuevo componente `InstalarAppAviso` (`components/app/ui.tsx`), agregado en "Hoy"
(`app/app/page.tsx`) justo debajo del encabezado. Detecta sola si el celular es iPhone o Android
(el gesto es distinto en cada uno) y muestra el paso correcto:
- iPhone: ícono de compartir → "Agregar a inicio".
- Android: menú de 3 puntos → "Agregar a pantalla de inicio".
No aparece en computador, ni si la app ya está instalada (se detecta el modo standalone). Se
cierra con una X y no vuelve a insistir (recordado en localStorage, igual que otras preferencias
de la app). No empuja el selector de Semáforo fuera de la vista ni toca ningún flujo existente.
Verificado: tsc ✓ build ✓ · capturas reales simulando iPhone y Android con Playwright en
`docs/revisiones/hoy-instalar-ios-375.png` y `hoy-instalar-android-375.png` · probado que cerrar
funciona y que no reaparece al recargar. Nota agregada en
`docs/revisiones/pantalla-principal-veredicto.md` (cambio aditivo sobre pantalla ya certificada,
no amerita relanzar el revisor-visual completo). Pendiente: que la usuaria lo revise en la app
real, idealmente desde un celular que todavía no tenga el ícono instalado.

🐛 CHECKPOINT (2026-11-04, noche) — BUG REAL encontrado y corregido antes de que afectara a una
clienta de verdad: el campo de código en `/entrar` estaba limitado a 6 dígitos (`maxLength={6}`),
pero el código que este proyecto de Supabase genera en realidad tiene **8 dígitos** — confirmado
en vivo, la usuaria no podía ni terminar de escribirlo (el campo se cortaba a los 6). Con esto,
NADIE habría podido entrar nunca usando el código nuevo (el enlace seguía funcionando aparte, así
que no bloqueaba del todo, pero el código — la pieza que se armó esta misma noche para resolver
el problema del enlace — habría estado rota desde el primer día). Causa: asumí 6 dígitos (el
default de fábrica de Supabase) sin verificar la longitud real del proyecto, que ya estaba
configurado distinto. Fix: nueva constante `LONGITUD_CODIGO = 8` en `app/entrar/page.tsx`, usada
en todos los lugares que antes tenían el 6 fijo (el límite del campo, la validación del botón, los
guiones del placeholder). De paso se redujo el espaciado entre los números del código en la
plantilla de correo de Supabase (estaba demasiado ancho, dificultando leerlo bien — otra causa de
que el primer intento fallara). Verificado: tsc ✓ build ✓ · probado en el navegador escribiendo
los 8 dígitos completos — captura en `docs/revisiones/entrar-codigo8-375.png`. **CONFIRMADO POR
LA USUARIA EN VIVO**: pidió un código nuevo, lo copió directo del correo (en vez de escribirlo a
mano) y entró correctamente a `/app`. De paso se redujo el `letter-spacing` del código en la
plantilla de Supabase de 8px a 4px, para que se lea más fácil. **El login con código de un solo
uso queda 100% cerrado y funcionando de punta a punta.**

✅ CHECKPOINT (2026-11-04, noche) — texto del Área de Miembros de Hotmart actualizado (acción de
la usuaria, no código). Tras la confusión de la compra de prueba (pensó que tenía que "descargar"
algo desde el área genérica de cursos de Hotmart, cuando la app real se abre por otro lado), la
usuaria editó el contenido "Calendario de cursos" en Hotmart → RESPIRA → Área de Miembros →
Contenido, explicando con claridad: la app no se descarga ahí, hay que revisar el correo (y spam)
por el mensaje de "Respira" con el código de 6 dígitos + enlace, entrar a
`respira.ikigaihumano.com/entrar`, y qué hacer si el correo no llega (escribir a
lina.rios@ikigaihumano.com). Guardado y publicado. Esto reduce la confusión para la próxima
clienta real que compre y llegue a esta pantalla de Hotmart antes de encontrar el correo real.

✅ CHECKPOINT (2026-11-04, noche) — login con CÓDIGO de 6 dígitos, además del enlace. Durante la
compra de prueba de hoy, a la usuaria le llegaron 3 correos seguidos de "Your sign-in link"
porque el enlace se "gastaba" antes de que ella lo tocara (algo que ya abre el enlace primero,
típicamente el previsualizador del cliente de correo) — cada vez tocaba el enlace ya vencido y
tenía que pedir uno nuevo. Dijo: "me parece muy complicado... podrían pensar que es mentira todo".
Causa raíz real: el flujo dependía SOLO del enlace mágico, que es justamente el tipo de enlace
que estos previsualizadores consumen sin querer. Fix de raíz: `/entrar` ahora pide también un
CÓDIGO de 6 dígitos que la usuaria escribe a mano — un código nunca se "gasta solo" porque nadie
lo escribe por ella, así que este problema no puede volver a pasar con el código (el enlace se
deja como alternativa para quien prefiera tocarlo). Cambiado en `app/entrar/page.tsx`:
`supabase.auth.signInWithOtp()` sigue mandando el mismo correo de siempre (sin tocar Supabase),
pero ahora se agrega `supabase.auth.verifyOtp({ email, token, type: 'email' })` para validar el
código. Verificado: tsc ✓ build ✓ · probado en el navegador escribiendo el código letra por letra
(el filtro deja solo dígitos, máximo 6) — captura en `docs/revisiones/entrar-codigo-375.png` y
`entrar-codigo-lleno-375.png`. Pantalla secundaria (login) — no requiere revisor-visual completo
por el checklist del SO, basta esta medición + verificación funcional.
⚠️ PENDIENTE DE LA USUARIA (no es código, es el panel de Supabase): la plantilla de correo que usa
Supabase para este envío sigue siendo la que trae POR DEFECTO (en inglés, sin la marca de
Respira, "Your sign-in link") — eso también contribuye a que el correo se vea poco confiable.
Para que el correo muestre el código de 6 dígitos de forma clara y con la marca, hay que editar
la plantilla en Supabase: Authentication → Email Templates → Magic Link, y agregar la variable
`{{ .Token }}` (el código) al texto, en español. Ofrecido guiarla paso a paso cuando quiera.

✅ CHECKPOINT (2026-11-04, noche) — píxel de Meta (Facebook/Instagram Ads) conectado, primer
prerrequisito del GATE de publicidad paga (`docs/sistema/34-ADQUISICION-Y-TRAFICO.md`: "SIN
PÍXEL VERIFICADO CON UNA COMPRA DE PRUEBA, NO SE LANZA PAID"). La usuaria creó el píxel en Meta
Business Suite (ID `1079795125061777`, la guie paso a paso por el panel) y yo lo conecté en el
código:
- `lib/pixel.ts` (NUEVO): el ID del píxel (no es secreto, va embebido en cualquier página que lo
  use) + `pixelPageview()` y `pixelTrack(evento, parametros)`.
- `components/MetaPixel.tsx` (NUEVO): carga el script base del píxel UNA sola vez en el layout
  raíz y dispara "PageView" en cada cambio de pantalla (usa `usePathname` — sin esto, Meta solo
  vería la primera pantalla que alguien visita, no el resto del camino hasta pagar).
- `app/layout.tsx`: agregado `<MetaPixel />` al `<body>` — cubre TODA la app (landing, onboarding,
  paywall, y también la app interna).
- `app/paywall/page.tsx`: `empezarPrueba()` ahora dispara el evento `InitiateCheckout` (con el
  monto y moneda del plan elegido) justo ANTES de salir hacia el checkout real de Hotmart — así
  Meta ve el momento en que alguien decide pagar, no solo cuando ya pagó (eso lo reporta Hotmart
  por su cuenta, aparte).
Verificado: tsc ✓ build ✓ · probado en vivo contra la versión de PRODUCCIÓN (no solo dev, para
evitar el doble-disparo que hace React a propósito en desarrollo): confirmé con un navegador real
que el píxel carga con el ID correcto y el evento "PageView" se dispara una sola vez, limpio.
⚠️ Lo que NO pude verificar desde este entorno (sin acceso a internet real hacia
connect.facebook.net/pay.hotmart.com): que el evento "InitiateCheckout" efectivamente LLEGUE a
Meta al hacer clic en pagar — el código está escrito de forma idéntica y comprobada a como ya
funciona "PageView" (mismo mecanismo, una sola línea antes de la redirección), pero la
confirmación final de que el evento REALMENTE llega es, de todas formas, el mismo paso que pide
el sistema (34) antes de prender cualquier campaña: una compra de prueba real mirando el
Administrador de eventos de Meta en vivo (Meta → Administrador de eventos → "Probar eventos").
Siguiente paso exacto (ella, no bloqueado por código):
1. Abrir Meta → Administrador de eventos → pestaña "Probar eventos" (o "Test events"), copiar el
   código de prueba que ahí aparece.
2. Visitar su página real (`respira.ikigaihumano.com`) y navegar landing → onboarding → paywall
   → elegir un plan → "Empezar mis 7 días gratis", mirando esa pestaña en tiempo real.
3. Confirmar que llegan PageView (en cada pantalla) e InitiateCheckout (al tocar pagar).
4. Hacer una compra de prueba real completa (como ya hizo 2 veces antes) y confirmar que el
   evento "Purchase" también llega (ese lo manda Hotmart directo, con la integración nativa del
   panel).
5. Recién con los 3 eventos confirmados en vivo, anotar aquí "Píxel Meta verificado con compra de
   prueba el [fecha]" — solo ENTONCES se puede prender la primera campaña paga (gate del 34).

✅ ACTUALIZACIÓN (2026-11-04, noche) — Pasos 2-3 de arriba YA HECHOS: prueba en vivo con el
Administrador de eventos de Meta (pestaña "Probar eventos" del píxel "Respira"). La usuaria
recorrió landing → onboarding → paywall → eligió un plan → tocó "Empezar mis 7 días gratis" con
esa pestaña abierta, y confirmamos juntas lo que llegó:
- "Recibiendo actividad: pay.hotmart.com y respira.ikigaihumano.com" — ambos lados (el código y
  Hotmart) están mandando datos al mismo píxel.
- "PageView" llegó varias veces (una por pantalla visitada), método "Configuración manual" — es
  el código de `components/MetaPixel.tsx`, confirmado funcionando en vivo.
- "Iniciar pago" (= InitiateCheckout) llegó DOS veces al tocar pagar: una vía "Configuración
  manual" (nuestro código, `app/paywall/page.tsx`) y otra vía "Integración con socios" (el checkout
  de Hotmart, que también tiene el mismo ID configurado) — las dos reportando es lo esperado, no
  un duplicado problemático.
- También aparecieron varios eventos "Subscribed..." (clics detectados automáticamente por el
  píxel de Meta en cualquier botón de la página) — normales, no son parte de lo que programamos,
  no afectan nada.
**PageView e InitiateCheckout quedan VERIFICADOS EN VIVO.** Solo falta el paso 4 (compra de
prueba real completa, para confirmar que el evento "Purchase" también llega desde Hotmart) antes
de poder anotar el cierre final del gate y prender la primera campaña paga.

✅ CHECKPOINT (2026-11-04, noche) — PASO 4 CERRADO: el evento "Comprar" (Purchase) también llegó,
confirmado en la pestaña **"Resumen"** del píxel (no en "Probar eventos" — hallazgo de la propia
usuaria: Hotmart manda este aviso desde su servidor, sin el código de prueba de Meta pegado, así
que no aparece en la vista filtrada de pruebas, solo en el resumen general de actividad real del
píxel). Se vio: "Comprar · Activo · Navegador · 2 · Última recepción: hace una hora" — coincide
con las 2 compras de prueba hechas hoy. **LOS 3 EVENTOS DEL GATE DE PUBLICIDAD QUEDAN VERIFICADOS
EN VIVO: PageView, InitiateCheckout ("Iniciar pago") y Purchase ("Comprar").** Con esto, el píxel
de Meta (`docs/sistema/34-ADQUISICION-Y-TRAFICO.md`, gate "SIN PÍXEL VERIFICADO CON UNA COMPRA DE
PRUEBA, NO SE LANZA PAID") queda 100% cerrado. **La usuaria ya puede encender su primera campaña
paga en Meta/Instagram** — pendiente solo de que ella decida el presupuesto y la segmentación
(fuera del alcance de este checkpoint, decisión de negocio suya).

✅ ACTUALIZACIÓN (2026-11-04, noche) — Paso 1 de arriba YA HECHO: la usuaria conectó el mismo ID
del píxel (`1079795125061777`) en Hotmart (Herramientas → Píxel de Seguimiento → Facebook +
Instagram → Evento vía Web), guiada paso a paso por el panel. Marcó las 3 casillas de eventos
("Ventas realizadas", "Visitas en la Página de Pago", "Visitas en la Página de Producto Hotmart")
y guardó — confirmado en pantalla: "ID del Píxel de Facebook: 1079795125061777 · Evento vía Web:
Configurado". NO se configuró la API de Conversión (CAPI, más avanzada, pide un token aparte) —
queda como mejora opcional para más adelante, no bloqueante. Con esto, tanto el código (landing/
onboarding/paywall) como Hotmart (checkout/compra) ya están avisando al mismo píxel. Pendiente:
pasos 2-5 de arriba (la prueba en vivo con "Probar eventos" de Meta + la compra de prueba final).

🔍 INVESTIGACIÓN (2026-11-04, noche) — reporte de una amiga de la usuaria: "al pagar siempre lo
lleva a plan anual y si se quiere devolver a mensual no lo deja". Investigado a fondo con prueba
real en navegador (no solo lectura de código): el selector de plan en `/paywall` SÍ funciona bien
— tocar "Mensual" cambia la selección correctamente (capturado con aria-checked) y el botón de
pago manda al link de checkout de Hotmart CORRECTO para ese plan (confirmado interceptando la
request real: `...?off=aarlhwza`, el mensual, no el anual). NO es un bug de nuestro código.
Explicación más probable de lo que vio la amiga: (1) el plan "Anual" viene PRESELECCIONADO al
entrar (decisión de diseño, no bug — resalta el plan con descuento) — si no se toca "Mensual" antes
de pagar, se va al anual; y/o (2) una vez en la página de pago de Hotmart (ya no es nuestra app,
es el sitio externo de Hotmart), esa página queda fija al plan elegido — Hotmart no ofrece ahí un
botón para cambiar de plan; hay que volver atrás en el navegador a nuestra app y elegir el otro
plan antes de pagar de nuevo. Capturas de evidencia:
`docs/revisiones/paywall-plan-mensual-seleccionado-375.png` (Mensual queda bien marcado al
tocarlo). **DECISIÓN (2026-11-04): la usuaria pidió quitar la preselección** — "ya dos personas me
dicen lo mismo". Implementado, ver checkpoint más abajo.

✅ CHECKPOINT (2026-11-04, noche) — quitada la preselección del plan en el paywall. El plan Anual
ya NO viene marcado por defecto al entrar a `/paywall` — ahora hay que tocar "Anual" o "Mensual" a
propósito antes de poder pagar (el botón de abajo dice "Elige un plan para continuar" y queda
deshabilitado hasta entonces). Pedido explícito de la usuaria al mismo tiempo: el badge "5 MESES
GRATIS" y el texto "Ahorras ~40% vs. mensual" del plan Anual se mantienen SIEMPRE visibles (no
dependen de la selección) — sigue quedando claro cuál conviene más, solo que ya no se elige sola.
Cambiado en `app/paywall/page.tsx`: `plan` ahora es `'anual' | 'mensual' | null` (arranca en
`null`), `montoCobro` y el texto del timeline del día 7 manejan el caso sin elegir, y
`empezarPrueba()` no hace nada si no hay plan elegido (guard, aunque el botón ya está
deshabilitado). Verificado: tsc ✓ build ✓ · capturas reales a 375px:
`docs/revisiones/paywall-sin-elegir-375.png` (nadie marcado, botón deshabilitado) y
`paywall-mensual-elegido-375.png` (tras tocar Mensual). Nota agregada en
`docs/revisiones/paywall-veredicto.md` (cambio real a la pantalla certificada, no solo
re-verificación — certificación 37/40·20/20·19/20 queda marcada como PRE-cambio, recomendado
relanzar el revisor-visual la próxima vez que se trabaje en esta pantalla). Pendiente: que la
usuaria confirme viendo las capturas, y que pruebe en la app real para ver si esto reduce los
reportes de "me llevó al plan que no quería".

✅ CHECKPOINT (2026-11-04, noche) — últimos 2 defectos del onboarding, RESUELTOS: los 5
pendientes conocidos de esa pantalla quedan todos corregidos.
1. El botón "Salir sin guardar" del aviso de salida decía eso aunque ya te hubieras comprometido
   (y tu compromiso ya estaba guardado). Fix: mismo patrón que el botón "Seguir aquí" ya
   corregido antes — `ConfirmSalir` recibe `labelSalir={comprometido ? 'Salir' : undefined}` desde
   `app/onboarding/page.tsx`. El paywall no se vio afectado (pasa su propio texto siempre).
2. Sostener el botón para comprometerse era un punto sin retorno a las preguntas anteriores, sin
   ningún aviso antes de soltar. Fix: se agregó una línea bajo el botón — "No podrás volver a las
   preguntas anteriores después de esto."
Verificado: tsc ✓ build ✓ · 2 capturas reales a 375px: `docs/revisiones/onboarding-aviso-antes-375.png`
(el aviso nuevo) y `onboarding-salirlabel-comprometido-375.png` (el botón ya dice "Salir", no
"Salir sin guardar"). Nota agregada en `docs/revisiones/onboarding-veredicto.md`. Pendiente: que
la usuaria confirme viendo las capturas.

⏸️ CHECKPOINT (2026-11-04, noche) — últimos 2 "detalles chicos" del paso de compromiso del
onboarding, RESUELTOS. La usuaria pidió corregir los 2 puntos que quedaban de los 5 defectos
conocidos de esa pantalla:
1. La barra de progreso de arriba se veía 100% llena ANTES de sostener el botón. Fix:
   `progresoDePaso()` en `app/onboarding/page.tsx` ahora recibe también `comprometido` — se queda
   en 92% hasta que el gesto de sostener termina, recién ahí salta a 100%.
2. El botón "Seguir aquí" del aviso de salida, ya comprometida, en realidad te sacaba a la
   pantalla de planes (no te dejaba "aquí"). Fix: `ConfirmSalir` (`components/funnel/ui.tsx`)
   ahora acepta un `labelSeguir` opcional (por defecto sigue diciendo "Seguir aquí" — el paywall,
   que sí te deja en la misma pantalla, no cambió). En onboarding, ya comprometida, dice "Seguir a
   mi plan", que sí describe lo que hace.
Verificado: tsc ✓ build ✓ · 3 capturas reales a 375px:
`docs/revisiones/onboarding-progreso-antes-375.png` (barra con resto gris, NO 100%),
`onboarding-progreso-despues-375.png` (barra 100% tras el gesto),
`onboarding-confirmsalir-comprometido-375.png` (botón dice "Seguir a mi plan"). Nota agregada en
`docs/revisiones/onboarding-veredicto.md`. Quedan sin tocar los defectos 1 (botón "Salir sin
guardar" no cambia de texto) y 3 (sin aviso de "punto sin retorno") — la usuaria no los pidió esta
vez; no re-abrir sin que ella lo pida. Pendiente: que la usuaria confirme viendo las capturas.

⏸️ CHECKPOINT (2026-11-04, noche) — espacio vacío del paso de compromiso del onboarding,
RESUELTO. De los 3 pendientes que la usuaria decidió dejar como estaban hace un rato, volvió
sobre uno y pidió corregirlo explícitamente ("este me parece importante"): el hueco vacío grande
arriba del título en las 2 pantallas del paso de compromiso (antes de sostener el botón, y la de
"¡Listo, quedó registrado!"). Causa raíz: el bloque de contenido se centraba verticalmente en toda
la altura disponible (`justify-center` en un contenedor alto) — al ser contenido corto, el espacio
sobrante quedaba repartido arriba y abajo, y el de arriba se sentía "vacío" sin nada que lo
ancle cerca del encabezado. Fix: se quitó el centrado y se ancló el contenido cerca de arriba con
aire razonable (`pt-12`, 48px de la escala del proyecto) en los 2 estados — el anillo decorativo
de fondo (ya existente, `FunnelFondo`) sigue dándole peso visual a la parte baja, que no queda
vacía tampoco. Cambiado en `app/onboarding/page.tsx` (paso 6, ambos estados). Verificado: tsc ✓
build ✓ · capturas reales a 375px en `docs/revisiones/onboarding-compromiso-antes-375.png` y
`onboarding-celebracion-375.png`. Nota agregada en `docs/revisiones/onboarding-veredicto.md`. Los
otros 4 defectos conocidos de esa pantalla (botón "Salir sin guardar", aviso de punto sin retorno,
barra de progreso al 100% antes de tiempo, "Seguir aquí" mal etiquetado) y los otros 2 pendientes
que la usuaria dejó así (anillo del Hero, detalles chicos) siguen sin tocarse — no re-abrir sin
que ella lo pida. Pendiente: que la usuaria confirme viendo la captura real.

⏸️ CHECKPOINT (2026-11-04, noche) — revisión de 2 pendientes viejos (landing/onboarding), de la
sección "Problemas conocidos" que databan de septiembre. La usuaria pidió verlos de nuevo con
capturas reales (le mostré landing-hero, landing "¿Te suena?", y los 2 pasos de compromiso del
onboarding). De los 4 puntos que le mostré, eligió corregir SOLO 1:
- **Emojis a color de "¿Te suena?" en la landing → RESUELTO.** Reemplazados por íconos SVG de
  línea (`IconChip` del mismo kit, `tone="muted"`, ya usado en Garantía/Hero — no se inventó nada
  nuevo). Cambiado en `components/landing/Problema.tsx` (la interfaz `PreguntaProblema` ahora pide
  `icon: LucideIcon` en vez de `emoji: string`), `app/page.tsx` (Wallet/EyeOff/RotateCcw/Frown
  para las 4 preguntas reales) y `components/landing/EJEMPLO-page.tsx` (la plantilla del kit,
  actualizada igual para que siga compilando — no es parte de esta app, es referencia para
  próximos proyectos). Verificado: tsc ✓ build ✓ · captura real a 375px en
  `docs/revisiones/landing-te-suena-iconos-375.png`. Nota agregada en
  `docs/revisiones/landing-veredicto.md` (no se relanzó el revisor-visual completo — swap puntual
  de ícono dentro de un chip ya certificado). Pendiente: que la usuaria confirme viendo la captura.
- Los otros 3 (anillo decorativo del Hero, espacio vacío en los pasos de compromiso del
  onboarding, detalles chicos de esos mismos pasos) — la usuaria decidió DEJARLOS COMO ESTÁN por
  ahora. Re-verifiqué el del anillo con una captura real en navegador (no solo headless) para
  descartar que fuera un problema del renderizador: sigue sin verse con claridad, confirmado que
  es un pendiente real, no un falso positivo — anotado en Problemas conocidos. Los otros 2 quedan
  exactamente como estaban documentados desde septiembre. No re-abrir ninguno de los 3 sin que la
  usuaria lo pida de nuevo.

⏸️ CHECKPOINT (2026-11-04, noche) — pestaña "Año" agregada en Semana: la usuaria pidió un resumen
por año además de Semana/Mes ("también... es posible el resumen del año también?"). Hecho: tercera
pestaña "Año" en el mismo toggle de siempre, con su propia navegación (← 2026 →, igual que Semana/
Mes), mostrando "Cómo te fue" (celebración/alerta/neutral, mismo componente compartido) y "Tu año
en números" (entró/salió/neto) filtrando los check-ins por año. Cambiado en:
`app/app/semana/page.tsx` (`offsetAno`, `anioVista`, bloque `vista === 'año'`). No tocó la base de
datos. Verificado: tsc ✓ build ✓ · renderizado real a 375px con datos de 2 años distintos (2025 y
2026), navegando entre ellos con ← → — confirmado que cada año solo suma SUS propios días/montos,
sin mezclar — capturas en `docs/revisiones/semana-ano-375.png` (2026) y
`semana-ano-anterior-375.png` (2025, con ← ya funcionando). Re-verificación del paywall anotada
(sin relación). Pendiente: que la usuaria lo revise en la app real.
Resumen de lo ya cerrado antes en esta misma sesión (Sesión 7), con checkpoints detallados más
abajo: emoción opcional + montos del día (sumar/restar) en Hoy, metas múltiples (lista/detalle/
crear/editar/borrar) con navegación quedándose en el detalle al guardar, total de ahorro/deuda
sumando todas las metas de dinero, "Cómo te fue" rediseñado como celebración/alerta en vez de
texto plano, y el año agregado a la fecha de Semana.

⏸️ CHECKPOINT (2026-11-04, noche): la usuaria notó que la fecha de la pestaña "Semana" (ej.
"2-8 nov") no mostraba el año, a diferencia de "Mes" que sí lo muestra ("Noviembre 2026") — con
navegación sin límite hacia atrás, dos semanas de distinto año podían verse iguales. Corregido:
`formatearRangoSemana` (`components/app/ui.tsx`) ahora siempre incluye el año ("2-8 nov 2026").
No tocó la base de datos. Verificado: tsc ✓ build ✓ · probado en el navegador. Captura en
`docs/revisiones/semana-375.png`. Pendiente: que la usuaria lo revise en la app real.

⏸️ CHECKPOINT (2026-11-04, noche): la usuaria dijo que "Cómo te fue" (Semana y Mes) se sentía muy
simple, como texto plano — pidió algo tipo alerta y/o felicitación. Nuevo componente `ComoTeFue`
(compartido por las dos vistas): cuando la semana/mes fue TODA tranquila, tarjeta verde con ícono
de celebración ("¡Vas muy bien!"); cuando fue TODA de alerta, tarjeta naranja con ícono de alerta
("Semana de cuidado"); cuando está mezclado o no hay datos aún, se queda neutral (sin veredicto —
nunca un juicio sobre la persona, solo el tono que ya tenía el mensaje de texto). Cambiado en:
`app/app/semana/page.tsx`. No tocó la base de datos. Verificado: tsc ✓ build ✓ · probados los 3
estados navegando entre semanas reales en el navegador (captura del estado "bien" en
`docs/revisiones/semana-375.png`). Pendiente: que la usuaria lo revise en la app real.

⏸️ CHECKPOINT (2026-11-04, noche): en "Tus metas" ahora hay una tarjeta de totales arriba de la
lista — "Llevas en total" y "Te falta en total", sumando TODAS las metas de dinero (ahorro y
salir de deuda juntas; las metas en modo hábito, que no tienen monto, no entran en la suma). Solo
aparece si hay al menos una meta de dinero. Cambiado en: `app/app/meta/page.tsx` (dentro de
`ListaMetas`). No tocó la base de datos. Verificado: tsc ✓ build ✓ · probado con 2 metas de dinero
($650k/$2M y $300k/$800k) → mostró correctamente $950.000 llevado y $1.850.000 por faltar.
Captura en `docs/revisiones/meta-375.png`. Pendiente: que la usuaria lo revise en la app real.

⏸️ CHECKPOINT (2026-11-04, noche): la usuaria notó que "cuánto entró y salió hoy" (REEMPLAZABA el
número del día) la obligaba a sumar a mano si tenía varios gastos/entradas en el mismo día. Pedido
explícito: que la app sume/reste sola, SIN pedir motivo ni categoría ("algo básico" — decisión
confirmada: no agregar un campo de motivo, mantiene la diferencia con un presupuesto tradicional
que la usuaria ya había elegido antes). Agregados dos controles rápidos de "+" (uno verde para
sumar a lo que entró, uno naranja para sumar a lo que salió) junto a los totales del día — mismo
gesto que "Registrar avance" de Tu meta. "Editar" sigue existiendo para corregir un error a mano
(reemplaza el número exacto). Cambiado en: `lib/supabase/datos.ts` (nueva
`agregarMontosDiaSupabase`, suma sobre lo que ya había) y `app/app/page.tsx` (nuevo componente
`AgregarMonto`). No tocó la base de datos — no hay migración nueva. Verificado: tsc ✓ build ✓ ·
probado en el navegador sumando $10.000 a entradas y $5.000 a gastos sobre un día que ya tenía
$50.000/$18.000 — quedó en $60.000/$23.000 correctamente. Captura en
`docs/revisiones/pantalla-principal-375.png`. Pendiente: que la usuaria lo pruebe en la app real.

⏸️ CHECKPOINT (2026-11-04, noche): la usuaria pidió un ajuste de navegación en "Tu meta" — al
guardar una meta (la primera o una nueva), ahora se queda mostrando SU detalle (anillo, registrar
avance, editar, borrar) en vez de volver a la lista. El botón "←" de arriba sigue llevando al
resumen de todas las metas cuando quiera volver. Cambiado en: `app/app/meta/page.tsx` (nueva
función `alCrearMeta`, usada por los dos flujos de creación). No tocó la base de datos. Verificado:
tsc ✓ build ✓ · probado el flujo completo en el navegador (crear meta → queda en su detalle →
"←" → vuelve a la lista con las dos metas) — capturas actualizadas en
`docs/revisiones/meta-detalle-375.png` y `meta-375.png`. Re-verificación del paywall anotada (sin
relación). Pendiente: que la usuaria lo pruebe en la app real.

⏸️ CHECKPOINT (2026-11-04, tarde): dos ajustes más pedidos por la usuaria tras probar la app real:
1. El botón y los montos de "Cuánto entró y salió hoy" (Hoy) eran muy chicos — ahora el botón de
   abrirlo es de ancho completo con ícono, y los montos ya guardados se ven más grandes (19px) en
   una tarjeta propia. Solo cambio visual, sin tocar datos.
2. Pidió poder comparar mes a mes (no solo semana a semana). Agregado: pestañas "Semana"/"Mes" en
   /app/semana. La vista "Mes" (elegida por la usuaria entre esa y una gráfica — prefirió el
   resumen simple) tiene su propia navegación (← mes →) y muestra "Cómo te fue" + "Tu mes en
   números" (entró/salió/neto) para el mes que se esté viendo — sin la grilla de días ni la
   gráfica de 4 semanas, que solo tienen sentido por semana.
Cambiado en: `app/app/page.tsx` (botón/montos más visibles) y `app/app/semana/page.tsx` (pestañas
+ vista de mes). No tocó la base de datos — no hay migración nueva. Verificado: tsc ✓ build ✓ ·
renderizado real a 375px con datos de 2 meses distintos, navegando entre ellos — capturas en
`docs/revisiones/semana-375.png` (pestaña Semana) y `mes-375.png` (pestaña Mes, con cifras reales
del mes). Pendiente: que la usuaria lo revise en la app real.

⏸️ CHECKPOINT (2026-11-04): la app ahora admite VARIAS metas de ahorro a la vez (antes solo una
por usuaria — pedido explícito de la usuaria). La pantalla "Tu meta" ahora es:
- Con 0 metas: el formulario de siempre, prellenado con la respuesta del onboarding (sin cambios).
- Con 1+ metas: una LISTA con el avance de cada una (anillo + monto/días), botón "+ Meta nueva"
  que primero pregunta el tipo (ahorrar/salir de deuda/dejar impulso/entender) y luego pide
  nombre+monto+fecha (igual que antes). Tocar una meta abre su detalle: registrar avance, editar,
  o BORRARLA (con confirmación, "no se puede deshacer").
- En "Hoy", la tarjeta de meta ahora adelanta la que tiene MÁS avance, con "+N más" si hay varias.
Decisión técnica (no se le preguntó a la usuaria, es implementación pura): la tabla `metas` tenía
`user_id` como clave primaria (forzaba una sola fila); la migración le agrega un `id` propio y
quita esa restricción. Cambiado en: `supabase/migrations/20261104000000_metas_multiples.sql`
(YA EJECUTADA por la usuaria en el SQL Editor, 2026-11-04 — "Success"), `lib/app.ts` (`Meta.id`, `EstadoApp.metas` ahora es lista,
`metasSincronizadas`, `modoDeTipo`), `lib/supabase/datos.ts` (todas las funciones de meta ahora
reciben un `id`; nueva `eliminarMetaSupabase`), `app/app/meta/page.tsx` (reescrita: lista + tipo +
detalle + borrar) y `app/app/page.tsx` (vista previa adaptada). Verificado: tsc ✓ build ✓ ·
renderizado real a 375px con 3 metas de prueba (lista, detalle y selector de tipo) — capturas en
`docs/revisiones/meta-375.png`, `meta-detalle-375.png`, `meta-tipo-375.png`. Re-verificación del
paywall anotada (sin relación). Pendiente: que la usuaria pruebe crear una segunda meta en la app
real y confirme.

⏸️ CHECKPOINT (2026-11-03): 3 ajustes pedidos por la usuaria, los 3 tocados con su OK explícito
(uno de ellos respondido vía pregunta de opciones — eligió en los 2 casos la versión más liviana,
la recomendada, para no chocar con el posicionamiento "30 segundos, no es otro presupuesto" de
toda la página de ventas):
1. "Frase del día" rediseñada como tarjeta propia (etiqueta + texto grande en cursiva + botón de
   compartir real). Mismo texto de siempre (`reflexionDeHoy()`), solo el vestido visual cambió.
2. Emoción opcional DESPUÉS de marcar el Semáforo — 4 opciones que calzan con tranquilo/alerta
   (nunca las 10 de la referencia de un golpe), nadie está obligado a usarla. Columna nueva
   `emocion` en `checkins`.
3. "Cuánto entró y cuánto salió hoy" — un numerito simple y opcional por día (NO un presupuesto
   detallado por categorías), con el total de la semana visible en /app/semana. Columnas nuevas
   `entradas`/`gastos` en `checkins`.
Cambiado en: `supabase/migrations/20261103000000_checkin_emocion_montos.sql` (YA EJECUTADA por la
usuaria en el SQL Editor, 2026-11-04 — "Success. No rows returned"), `lib/app.ts` (catálogo de
emociones + campos nuevos de `CheckIn`),
`lib/supabase/datos.ts` (lee/guarda los campos nuevos), `app/app/page.tsx` (Hoy) y
`app/app/semana/page.tsx`. Verificado: tsc ✓ build ✓ · renderizado real a 375px con datos de
prueba (sesión de Supabase simulada temporalmente solo para la captura, revertida después —
`docs/revisiones/pantalla-principal-375.png` y `semana-375.png` actualizados). Nota en
`docs/revisiones/pantalla-principal-veredicto.md` explicando por qué no se relanzó el
revisor-visual completo (aditivo, opcional, no toca el selector de 1 toque). Pendiente: que la
usuaria lo pruebe en la app real (marcar su día, ver si aparece la emoción y el campo de montos)
y confirme.

⏸️ CHECKPOINT (2026-10-18, noche): nuevo LOGO implementado — la usuaria vio 3 opciones (anillo
partido / dos anillos / mitad y mitad) en una comparativa y eligió "dos anillos" (verde afuera,
naranja adentro, como inhalar/exhalar). Al construirlo encontré y corregí un bug real de matemática
de arcos SVG (el segundo valor de `stroke-dasharray` tiene que ser el COMPLEMENTO del arco, no la
circunferencia completa — si no, el anillo interior se veía como un pedacito roto en vez de un arco
completo); lo verifiqué renderizando con un navegador real antes de darlo por bueno, no solo de
mirarlo en código. Reemplaza al anillo único azul que tenía la app antes. Cambiado en:
`components/RespiraMark.tsx` (la marca animada que usan el header y varias pantallas) y
regenerados `app/icon.png`, `app/apple-icon.png`, `public/icons/icon-192.png`, `icon-512.png`,
`icon-512-maskable.png`. Documentado en FICHA-ARTE.md. Verificado: tsc ✓ build ✓ · visto en el
navegador real en la landing y como ícono. NO se tocó el anillo grande decorativo del fondo del
Hero de la landing (es otro elemento, ya certificado, no es el logo). **CERRADO (2026-10-18,
noche): la usuaria confirmó en su celular real que el logo nuevo se ve bien** (tras mover los
últimos commits a `main` — producción solo publica desde ahí — y reinstalar el ícono de la
pantalla de inicio, que se queda guardado en el celular y no se actualiza solo). Nada pendiente.

⏸️ CHECKPOINT (2026-10-18): cerrado el bug real de moneda del webhook de Hotmart (el pago en COP de
compradores LATAM ya no se rechaza) y re-verificado con una segunda compra real completa. Agregada
fecha límite opcional a metas de monto (migración ejecutada, falta probarla en vivo). Activado el
programa de afiliados de Hotmart (35% recurrente, aprobación manual) con kit de afiliados completo
subido a Drive. Construido aviso por correo a la dueña en cada venta real (`lib/email.ts` +
`RESEND_API_KEY` en Vercel, desplegado, aún sin probar con una venta real). Corregidas y aprobadas
3 piezas de copy en la landing (PS a "15 Días", "Check-in"→"Registro", aclaración de cobro día 8
bajo cada plan) y entregado el calendario de contenido de 30 días. Confirmado: la app y la landing
NO tienen ningún número de celular/WhatsApp configurado — el único contacto es el correo
lina.rios@ikigaihumano.com (footer, legales, Cuenta). Próximo paso: probar en vivo el aviso de
venta real y la fecha límite de metas; pendiente de antes, la prueba de reembolso/cancelación.

⏸️ CHECKPOINT (2026-10-15): tras migrar Hoy/Semana/Meta/Cuenta a Supabase real, las 3 pantallas
quedaron con el skeleton de carga pegado — causa real: faltaban los GRANT base de Postgres para
el rol `authenticated` sobre `perfiles`/`checkins`/`metas` (RLS solo filtra filas, no da acceso a
la tabla; confirmado con 403 en la consola del navegador). Fix ya escrito, commiteado y pusheado:
`supabase/migrations/20261015000000_grants.sql`. De paso se agregó `ErrorCarga` (componente
compartido en `components/app/ui.tsx`) + estado de error en las 3 pantallas, para que un fallo de
red/permiso muestre "Reintentar" en vez de quedarse cargando para siempre — queda como mejora
permanente, no solo parche del bug. El SQL del fix ya se ejecutó con éxito en la base real ("Success. No rows returned", confirmado
por captura). **Bug de permisos CERRADO y VERIFICADO EN VIVO** (2026-10-15, capturas reales desde
el celular de la usuaria en `mi-app-olive.vercel.app`): Hoy marcó "día tranquilo" y quedó
guardado con racha de 1 día, Semana mostró el mismo día con su punto verde + fechas reales
(12-18 oct), Meta mostró su meta real "Ahorrar para algo" ($5000 de $20.000, 25%) con el anillo
de progreso, Cuenta mostró el plan real ("Mensual $6.99/mes, prueba gratis 7 de 7 días"). **La
migración completa de localStorage a Supabase queda 100% cerrada y probada end-to-end con datos
reales de la usuaria.**

⏸️ CHECKPOINT (2026-10-15, tarde): la usuaria pidió un cambio en "Tu meta": que al crear la meta
pueda ESCRIBIR para qué está ahorrando (antes era un nombre fijo tipo "Ahorrar para algo") y
elegir CADA CUÁNTO ahorra (diario/semanal/mensual/semestral/anual) — aplica solo a metas de
ahorro/deuda (modo "monto"); las de hábito (dejar impulso/entender) siguen midiéndose en racha,
sin este campo. Implementado:
- `lib/app.ts`: nuevo tipo `Frecuencia` + `OPCIONES_FRECUENCIA`, `Meta.frecuencia` (nullable).
- `supabase/migrations/20261015020000_meta_frecuencia.sql`: agrega la columna `frecuencia` a
  `metas` (con check de los 5 valores válidos). **Falta que la usuaria la ejecute en el SQL
  Editor de Supabase** (mismo procedimiento de siempre — cuidado con la traducción de Chrome).
- `lib/supabase/datos.ts`: `crearMetaMontoSupabase` ahora pide la frecuencia;
  `actualizarDetalleMetaSupabase` (nueva) permite cambiar nombre/frecuencia de una meta ya creada
  sin tocar su monto.
- `app/app/meta/page.tsx`: al crear la meta, ahora pide primero "¿Para qué es tu meta?" (texto
  libre) y luego "¿Cada cuánto quieres ahorrar?" (chips Diario/Semanal/Mensual/Semestral/Anual).
  La meta ya creada muestra el nombre + un chip con la frecuencia, y un botón "Editar" (mismo
  patrón que "Cambiar" en Hoy) para cambiarlos después sin perder el progreso.
Verificado: tsc ✓ build ✓. La migración SQL ya se ejecutó con éxito en la base real ("Success. No
rows returned", confirmado por captura). Siguiente paso exacto: la usuaria prueba crear/editar
una meta con nombre propio y frecuencia en `mi-app-olive.vercel.app/app/meta` — pendiente su
confirmación. Después: dominio propio, luego Hotmart.

⏸️ CHECKPOINT (2026-10-15, noche): dos pedidos más de la usuaria sobre "Hoy":
1. Nota opcional "¿En qué se te fue?" después de marcar el Semáforo — **decisión de diseño
   consultada y acordada con la usuaria**: opcional y fuera del paso de 1 toque (no obligatoria),
   para no repetir el error de las apps de la competencia que piden anotar cada gasto y la gente
   abandona (ver "Reporte de validación" arriba). Aparece como link "+ ¿En qué se te fue?" debajo
   de la confirmación del día; se puede editar después. Implementado: `lib/app.ts` (`CheckIn.nota`),
   `supabase/migrations/20261015030000_checkin_nota.sql` (columna `nota` en `checkins`, **falta
   que la usuaria la ejecute**), `lib/supabase/datos.ts` (`registrarNotaCheckInSupabase`),
   `app/app/page.tsx` (`ConfirmacionDia` con el formulario opcional).
2. Color distinto para la tarjeta de reflexión diaria — hecho con el MISMO acento de marca (fondo
   con un tinte sutil en vez de blanco plano), sin agregar un color nuevo a la paleta. La usuaria
   también preguntó por emojis en esa tarjeta — se le explicó por qué NO (rompe la consistencia
   con los íconos de línea que usa el resto de la app) y aceptó mantener los íconos SVG.
Verificado: tsc ✓ build ✓. La migración SQL de `nota` ya se ejecutó con éxito en la base real
("Success. No rows returned"). La usuaria PROBÓ Y CONFIRMÓ en vivo: el nombre/frecuencia editable
de la meta y la nota opcional de Hoy quedan 100% cerrados y funcionando.

⏸️ CHECKPOINT (2026-10-15, noche) — app instalable en el celular (PWA): la usuaria preguntó cómo
hacer que la app, al comprarla, quede como un ícono en el celular (no solo abierta en el
navegador). Se le explicó la diferencia entre esto (gratis, funciona ya, "Agregar a pantalla de
inicio") y publicar en App Store/Google Play (trámite aparte, con costo y revisión, no es lo que
pidió). Implementado — app instalable:
- Generados los íconos de la app con el anillo de respiración de la marca (mismo mark de
  `components/RespiraMark.tsx`, azul-lila `#5468D4` sobre crema `#FAF6EF`) con Playwright en
  este sandbox: `app/icon.png` (512), `app/apple-icon.png` (180, iPhone), `public/icons/
  icon-192.png`, `icon-512.png`, `icon-512-maskable.png` (con más margen, para Android). Se quitó
  el favicon por defecto de Next.
- `app/manifest.ts`: manifest de la app (nombre, colores de marca, `start_url: '/app'`,
  `display: 'standalone'`) — Next lo sirve automático en `/manifest.webmanifest`.
- `app/layout.tsx`: metadata de `appleWebApp` (capable, título) + `viewport.themeColor` (color de
  la barra del navegador en el celular) — SOLO metadata del `<head>`, cero cambios visuales en
  ninguna pantalla (confirmado por diff).
Verificado: tsc ✓ build ✓ (rutas `/icon.png`, `/apple-icon.png`, `/manifest.webmanifest` generadas
correctamente). **La usuaria PROBÓ Y CONFIRMÓ en vivo**: instaló el ícono en su Android (con
"Navegador Mi", el navegador de Xiaomi) y se ve con su marca — funciona.
⚠️ Nota operativa descubierta probando (igual que la de Chrome-traduce — documentar para no
re-diagnosticar si vuelve a pasar): el enlace mágico del correo puede abrirse en un navegador
DISTINTO al que instaló el ícono (ej. Gmail abre en "el navegador" por defecto del teléfono, que
puede no ser el mismo donde está instalada la PWA) — como son apps distintas, cada una guarda su
propia sesión y el ícono no queda logueado aunque el correo sí haya funcionado. Nada roto del
lado del código (confirmado: es aislamiento de almacenamiento entre apps del sistema operativo,
no un bug de Respira). Solución que funcionó: desde el correo, "Copiar URL" en vez de tocar el
enlace directo, abrir el ícono de Respira ya instalado, pegar la URL en su barra de direcciones y
entrar ahí. La usuaria pidió agregar el tip — hecho en `app/entrar/page.tsx` (pantalla propia, no se tocó la
plantilla de correo de Supabase): en la vista "Revisa tu correo" (justo después de pedir el
enlace) se agregó una nota corta "Si ya tienes el ícono de Respira en tu pantalla de inicio,
ábrelo desde ahí en cuanto toques el enlace del correo." Verificado: tsc ✓ build ✓.
⏸️ CHECKPOINT (2026-10-15, noche) — dos ajustes más en Tu meta, pedidos por la usuaria:
1. Faltaba "Quincenal" entre las frecuencias (solo estaban diario/semanal/mensual/semestral/
   anual) — agregado en `lib/app.ts` (`OPCIONES_FRECUENCIA`) + nueva migración
   `supabase/migrations/20261015040000_meta_frecuencia_quincenal.sql` (reemplaza el check de la
   columna `frecuencia` para incluir `quincenal`) — **falta que la usuaria la ejecute**.
2. "Editar" en la meta solo dejaba cambiar nombre y frecuencia, no el monto total — ahora también
   permite cambiar "¿Cuánto quieres ahorrar en total?" sin perder lo ya ahorrado (`actual` no se
   toca). `actualizarDetalleMetaSupabase` ahora recibe también el objetivo.
Verificado: tsc ✓ build ✓. NO se pudo probar en vivo en este sandbox. ⏸️ CHECKPOINT (2026-10-15, noche) — Semana ahora muestra la nota de cada día: la usuaria preguntó
si la nota opcional de Hoy se guardaba y si se podía ver en el calendario — confirmado que sí se
guarda, pero no se veía en ningún lado más que el mismo día. Pidió agregarlo, implementado en
`app/app/semana/page.tsx`: los días YA marcados (no futuros) ahora son tocables — al tocar uno se
abre un panel debajo del calendario con la fecha completa, si fue día tranquilo/alerta, y la nota
de ese día (o "No escribiste en qué se te fue ese día." si no escribió nada). Solo lectura — para
editar una nota pasada se sigue haciendo desde Hoy (día de hoy únicamente, ya existía). Verificado:
tsc ✓ build ✓. La migración de `quincenal` ya se ejecutó con éxito en la base real ("Success. No
rows returned"). ⏸️ CHECKPOINT (2026-10-15, noche) — montos con puntos de miles mientras se escriben: la usuaria
preguntó si debía escribir "10.000.000" o "10000000" en los campos de monto de Meta — se le
explicó que el campo no entendía puntos, y pidió que se formatearan solos. Implementado en los 3
campos de monto de `app/app/meta/page.tsx` (crear meta, editar meta, registrar avance): ahora son
`type="text" inputMode="numeric"` en vez de `type="number"`, y mientras la usuaria escribe se ven
los puntos de miles (ej. escribe "10000000", ve "10.000.000"). Nuevas funciones compartidas en
`components/app/ui.tsx`: `formatearMiles` (dígitos → texto con puntos) y `soloDigitos` (texto →
solo números, para guardar el valor real). Verificado: tsc ✓ build ✓. NO se pudo probar en vivo
en este sandbox. La usuaria PROBÓ Y CONFIRMÓ: los puntos de miles funcionan.

⏸️ CHECKPOINT (2026-10-16) — foto de perfil: la usuaria preguntó si la app se podía personalizar
(subir una foto u otra idea que yo propusiera). Se le preguntó para acotar el alcance y confirmó
"foto de perfil en Cuenta". Implementado:
- `supabase/migrations/20261016000000_avatar_perfil.sql`: columna `avatar_url` en `perfiles` +
  bucket de Supabase Storage "avatars" (público para lectura, cada usuaria solo puede subir/
  cambiar/borrar el suyo vía RLS sobre `storage.objects`, carpeta por `user_id`) — **falta que la
  usuaria la ejecute** (es SQL, mismo procedimiento de siempre, en el mismo editor).
- `lib/app.ts`: `EstadoApp.avatarUrl`.
- `lib/supabase/datos.ts`: `subirFotoPerfilSupabase` (valida tipo JPG/PNG/WEBP y máximo 5 MB,
  sube a `avatars/<uid>/avatar.<ext>` con `upsert`, guarda la URL pública con cache-bust en
  `perfiles.avatar_url`).
- `app/app/cuenta/page.tsx`: círculo de foto arriba de "Tu plan" (ícono de persona si no tiene
  foto) con un botón de cámara para cambiarla — abre el selector de archivos del celular
  directamente (sin librería de recorte, para no sobre-construir: la imagen se recorta visualmente
  con `object-cover` en el círculo, no se guarda recortada).
Verificado: tsc ✓ build ✓. La migración ya se ejecutó con éxito en la base real ("Success. No
rows returned"). La usuaria probó: dio error "No pudimos subir tu foto" — diagnosticado por consola del navegador
(mismo método de siempre): `403` al subir. Causa raíz encontrada: el GRANT original de la Sesión
6 solo daba `select, insert` en `perfiles` (nunca se necesitó `update` hasta ahora) — igual bug
que el de checkins/metas, esta vez en perfiles. Fix en
`supabase/migrations/20261016010000_grant_update_perfiles.sql` (agrega `update` en perfiles +
confirma los grants base de `storage.objects`/`storage.buckets` para el rol autenticado, por si
también faltaban) — ya ejecutada con éxito en la base real ("Success. No rows returned").
Pero el GRANT no resolvió el problema real: la foto seguía sin verse. Diagnóstico extendido con
la consola/Network del navegador (varias rondas, filtrando por "avatar" y por `method:PATCH`):
la subida a Storage daba 200, el PATCH a perfiles daba 204 ("éxito")... pero al mirar la tabla
`perfiles` directo en el Editor de Supabase, `avatar_url` seguía en NULL. Causa raíz real:
`perfiles` NUNCA tuvo una POLÍTICA de RLS para "update" (la migración inicial solo creó las de
select e insert) — sin esa política, RLS bloquea la fila en silencio y el PATCH "tiene éxito"
pero no actualiza ninguna fila. Fix en
`supabase/migrations/20261016020000_rls_update_perfiles.sql` (crea la política de update en
`perfiles`, mismo patrón que checkins/metas) — ya ejecutada con éxito en la base real ("Success.
No rows returned"). **La usuaria PROBÓ Y CONFIRMÓ: su foto ya se ve correctamente en Cuenta.** Feature de foto de
perfil 100% cerrada y funcionando.

⏸️ CHECKPOINT (2026-10-16) — dominio propio, EN CURSO. La usuaria eligió usar un subdominio de
su dominio existente `ikigaihumano.com` (gratis, ya lo tiene) en vez de comprar uno nuevo:
**`respira.ikigaihumano.com`**. Hecho hasta ahora:
- En Vercel (proyecto `mi-app`): agregado el dominio `respira.ikigaihumano.com` (Settings →
  Domains → Add Existing), ambiente Production.
- En Hostinger (DNS de `ikigaihumano.com`): agregado el registro que pidió Vercel —
  `CNAME respira → d6eed6c8a1e1cf6c.vercel-dns-017.com` — confirmado guardado correctamente en
  la lista de registros.
- Pendiente: que el DNS propague (minutos a ~1h) y Vercel marque "Valid Configuration" al darle
  Refresh.
Hecho: (1) Vercel generando el certificado SSL del dominio nuevo (DNS ya propagado), (2) en
Supabase Auth → Configuración de URL: "Site URL" ya es `https://respira.ikigaihumano.com`, y
"URLs de redireccionamiento" tiene AMBAS: `https://mi-app-olive.vercel.app/**` (la vieja, se deja
por si acaso) y `https://respira.ikigaihumano.com/**` (la nueva). **La usuaria PROBÓ Y CONFIRMÓ: `respira.ikigaihumano.com` funciona de punta a punta** (sesión real,
datos reales, mismo backend). El código no necesitó cambios: el redirect del login usa
`window.location.origin` (dinámico), no una URL fija. **Dominio propio 100% cerrado.**

⏸️ CHECKPOINT (2026-10-16) — Hotmart, EN CURSO (ver `docs/sistema/18-VENTA-HOTMART.md`, la fuente
canónica de todo este bloque). Plan de 4 fases explicado a la usuaria en simple:
1. Ella en Hotmart: crear el producto tipo SUSCRIPCIÓN + área de miembros (1 clase con el
   instructivo de acceso) + planes mensual/anual con prueba gratis de 7 días + enviar a aprobar.
2. Yo en código: endpoint seguro del webhook (hottok en tiempo constante, dedupe por event_id,
   FSM de membresía, tabla `processed_events`/`webhook_log`) + conectar el paywall real al
   checkout de Hotmart + flujo de cuenta tras la compra.
3. Juntas: conectar el webhook en Hotmart (pegar la URL del endpoint + copiar el HOTTOK a una
   variable de entorno).
4. Juntas: compra de prueba de punta a punta antes de anunciar.
**Modelo de creación de usuario:** 2A (onboarding-first / preview anónimo) — coherente con la
decisión de Sesión 1 ("Freemium con suscripción, onboarding-first") y con que hoy el paywall YA
manda a `/entrar` sin cuenta previa (simulación honesta, `app/paywall/page.tsx` líneas ~66-76).
Decisión técnica, no se le pregunta a la usuaria.
Progreso de la Fase 1 (en Hotmart, app.hotmart.com): producto "RESPIRA" tipo Suscripción creado,
con descripción, idioma (Español), país (Colombia), categoría ("Finanzas e Inversiones") e imagen
(el ícono de marca que ya existía en `public/icons/icon-512.png`) — pasó a "Fijación de precios".
⚠️ HALLAZGO IMPORTANTE: el panel real de Hotmart para "Plazo para solicitar el reembolso" NO
ofrece 14 días — solo 7/15/21/30. Se subió la garantía de 14 a **15 días** (sigue cumpliendo
garantía > prueba de 7) y se corrigió en TODO el proyecto para quedar consistente:
`lib/pricing.ts` (`GARANTIA_DIAS`, usado por el paywall), `app/page.tsx` (landing),
`app/reembolsos/page.tsx`, `docs/copy/landing.md`, `docs/copy/onboarding-paywall.md`,
`FICHA-MERCADO.md` §4. Verificado: tsc ✓ build ✓. Re-verificación del paywall hecha (SÍ le cambia
el número que muestra, pero no la estructura/diseño — certificación 37/40·20/20·19/20 sigue
vigente). Decisión confirmada con la usuaria: precios en **dólares (USD)**, no reales brasileños (default de
Hotmart) ni pesos colombianos. Plan **Mensual** casi listo en Hotmart: nombre "Mensual",
descripción, moneda USD, $6.99, periodicidad mensual, "Pago al contado", "Hasta que el cliente
cancele", claves de seguimiento apagadas (no necesarias aún) — a punto de guardar. **Ambos planes ya creados y guardados en Hotmart**: Mensual ($6.99 USD, pago al contado, hasta
cancelar) y Anual ($49.99 USD, mismo esquema). Plazo de reembolso: 15 días. **Prueba gratis de 7
días activada en AMBOS planes** (modalidad "Gratuito" — no modalidad "Período de prueba", que es
otra cosa — confirmado en la tabla, columna "prueba" = 7 en Mensual y Anual). También se completó
el "Contenido" del Área de Miembros con el texto del instructivo de acceso (adaptado del modelo de
18-VENTA-HOTMART.md, con el link real `respira.ikigaihumano.com/entrar` y el correo de soporte
`lina.rios@ikigaihumano.com` — ya aclarado con la usuaria que este correo SÍ es el correcto, no se
confunde con `notificaciones@mail.ikigaihumano.com` que es solo de envío automático). Falta:
completar lo que falte de "Fijación de precios" y "Página de producto"/"Página de Venta" si no
están ya marcadas, y hacer clic en "Finalizar registro" (Paso D) para enviar a aprobación.

⏸️ CHECKPOINT (2026-10-16, noche) — producto RESPIRA (ID 8740950) enviado a aprobación en
Hotmart: la usuaria hizo clic en "Finalizar registro" con el checklist completo en verde
(Información básica, Fijación de precios, Página de Venta, Datos personales, Área de Miembros,
Contenido) y Hotmart respondió "Enviado a aprobación — este proceso puede tardar hasta 15
minutos". Estado actual: "En análisis". Fase 1 del plan de 4 (ella en Hotmart) queda
sustancialmente cerrada en cuanto Hotmart apruebe. Resumen de lo configurado: planes Mensual
$6.99/mes y Anual $49.99/año (USD), ambos con 7 días de prueba gratis (modalidad "Gratuito"),
garantía de reembolso 15 días. **Aprobado por Hotmart** (2026-10-16, noche — captura real del
panel: "¡Todo listo para vender!", checklist completo en verde). Fase 1 CERRADA.

⏸️ CHECKPOINT (2026-10-16, noche) — Fase 2 de Hotmart: CÓDIGO del webhook construido y verificado
(tsc ✓ build ✓), siguiendo `docs/sistema/18-VENTA-HOTMART.md` (las 4 defensas: autenticidad,
frescura, idempotencia, máquina de estados). Archivos nuevos:
- `supabase/migrations/20261017000000_hotmart_webhook.sql`: agrega a `perfiles` las columnas
  reales de membresía (`email`, `status`, `plan`, `hotmart_subscriber_code`,
  `hotmart_plan_name`, `trial_ends_at`, `first_paid_at`, `access_until`, `grace_ends_at`) + las
  tablas `processed_events` (dedupe) y `webhook_log` (auditoría) + la función
  `apply_hotmart_event` (atómica: dedupe + cambio de estado juntos). **Falta que la usuaria la
  ejecute** (mismo procedimiento SQL de siempre).
  ⚠️ CIERRE DE SEGURIDAD DE PASO: mientras construía esto encontré que las políticas de RLS de
  `perfiles` (hechas para la foto de perfil) dejaban a CUALQUIER usuaria autenticada
  actualizar/crear su propia fila CON CUALQUIER COLUMNA — incluidas `status`/`plan` — es decir,
  con la clave pública cualquiera podía auto-otorgarse Pro gratis sin pagar. Cerrado con permisos
  a nivel de COLUMNA (Postgres los soporta junto a RLS): `authenticated` solo puede tocar
  `avatar_url` (update) y `id`/`fecha_inicio_trial` (insert) — igual que antes para la foto —,
  el resto de columnas de membresía solo las escribe la función de arriba (corre como
  `service_role`). Esto va en la MISMA migración.
- `lib/hotmart-verify.ts`: verifica el hottok en tiempo constante (`crypto.timingSafeEqual`,
  anti timing-attack) + ventana anti-replay de 5 min.
- `lib/membership-fsm.ts`: traduce evento de Hotmart + monto cobrado → estado
  (trialing/active/past_due/cancelled/expired/refunded/chargeback) y bloquea reactivar un
  reembolso/contracargo con un evento viejo reentregado.
- `lib/supabase/admin.ts`: cliente con la llave SERVICE ROLE (SOLO servidor) + función que crea
  la cuenta de quien compró (o la reutiliza si ya existía) ANTES de tocar `perfiles` — para
  nunca dejar un pago "procesado" sin cuenta real detrás.
- `lib/hotmart.ts`: el product id real (8740950) + los dos links de checkout — **vacíos por
  ahora, pendientes de que la usuaria los comparta** (Hotmart → menú del producto → "Ver mis
  Hotlinks"). Mientras estén vacíos, el paywall sigue mandando a `/entrar` como hasta ahora (sin
  romper nada en producción).
- `app/api/webhooks/hotmart/route.ts`: el endpoint en sí — valida → verifica catálogo
  (producto+moneda+importe esperados) → resuelve/crea la cuenta → aplica el estado de forma
  atómica (RPC) → envía el enlace de acceso reusando Supabase Auth + Resend YA conectados (sin
  montar un envío de correo aparte).
- `app/paywall/page.tsx`: el botón de "Empezar mis 7 días gratis" ahora manda al checkout REAL
  de Hotmart si el link ya está cargado (si no, sigue igual que hasta hoy).
- `lib/app.ts` / `lib/supabase/datos.ts` / `app/app/cuenta/page.tsx`: Cuenta ahora muestra el
  plan y el estado REALES en cuanto exista una compra confirmada por Hotmart (antes era una
  adivinanza hecha en el navegador con `localStorage`); si todavía no hay compra, se ve
  exactamente igual que antes (sin regresión para su cuenta de pruebas actual).
⚠️ Alcance decidido (DECIDE-INFORMA-AVANZA, documentado aquí): por ahora NO se construyó el
libro mayor de ingresos (`payment_transactions`) ni el job semanal de reconciliación que pide el
SO — son para no duplicar INGRESOS en reportes financieros, no afectan si el acceso se otorga
bien o mal (eso sí está cubierto). Se agregan antes de necesitar reportes de plata reales.
Tampoco se mapeó `SWITCH_PLAN` (cambio nativo mensual↔anual) — se ignora sin romper nada; se
agrega si se habilita esa opción en el panel de Hotmart.
Siguiente paso exacto (3 cosas, en este orden):
1. La usuaria ejecuta la migración SQL nueva en Supabase (igual que siempre).
2. La usuaria agrega en Vercel una variable de entorno nueva: `SUPABASE_SERVICE_ROLE_KEY` (la
   copia del panel de Supabase, Configuración → API, directo a Vercel — nunca pegada en el chat)
   y otra `HOTMART_HOTTOK` (se consigue en el Paso E de abajo).
3. Paso E de `18-VENTA-HOTMART.md`: conectar el webhook en el panel de Hotmart (pegar la URL del
   endpoint ya desplegado + elegir los eventos + copiar el HOTTOK a Vercel) y mandar un test.
Después: pedirle los 2 links de "Hotlinks" para completar `lib/hotmart.ts`, y hacer la compra de
prueba de punta a punta (Paso F) antes de anunciar la venta.

⏸️ CHECKPOINT (2026-10-15/16, noche) — Fase 2, Paso E CERRADO: la usuaria completó las 3 cosas
pedidas arriba (migración SQL ejecutada, `SUPABASE_SERVICE_ROLE_KEY` y `HOTMART_HOTTOK` agregadas
en Vercel + redeploy) y conectó el webhook en Hotmart (URL `https://respira.ikigaihumano.com/
api/webhooks/hotmart`, versión 2.0.0, 6 eventos: compra aprobada/completa/reembolsada, chargeback,
cancelación de suscripción, cambio de plan — "pago atrasado/recurrencia" no apareció como opción
en el panel de su cuenta, no bloqueante). Envió la prueba de Hotmart ("Enviar prueba de
configuración") y los 6 eventos de prueba dieron **"200 - Procesado"** — confirma que la URL y el
HOTTOK están bien conectados y el endpoint no se cae con ningún evento. ⚠️ Honesto: esta prueba
NO confirma todavía que el flujo completo (crear cuenta real + mandar el correo de acceso) esté
funcionando — los eventos de prueba de Hotmart traen datos ficticios (producto/monto/correo de
prueba) que el filtro de "catálogo permitido" del webhook (`app/api/webhooks/hotmart/route.ts`)
rechaza a propósito sin romperse (responde 200 igual, por diseño, para no hacer que Hotmart
reintente algo que nunca va a coincidir) — por eso no se creó ninguna cuenta nueva con esta
prueba, y es lo esperado. La única forma de confirmar el flujo real es la compra de prueba de
verdad (Paso F). Siguiente paso exacto: pedirle a la usuaria los 2 links de "Hotlinks" (Hotmart →
menú del producto → "Ver mis Hotlinks") para completar `lib/hotmart.ts` y conectar el botón del
paywall al checkout real; después, una compra de prueba real (puede ser reembolsable) para
verificar: se crea la cuenta, llega el correo de acceso, el plan queda activo en Cuenta.

⏸️ CHECKPOINT (2026-10-16, noche) — `lib/hotmart.ts` completado con los 2 links reales de
checkout que compartió la usuaria (Hotmart → Hotlinks → "Página de Pago" de cada plan, con su
código de oferta). El botón "Empezar mis 7 días gratis" del paywall AHORA SÍ sale de la app y
lleva al cobro real de Hotmart (antes simulaba yendo a `/entrar`). Verificado: tsc ✓ build ✓.
Re-verificación del paywall anotada (cero cambio visual, certificación sigue vigente — ver
`docs/revisiones/paywall-veredicto.md`). **Falta la prueba real de punta a punta (Paso F):**
hacer una compra de prueba (puede ser reembolsable) desde el paywall real y confirmar: llega al
checkout correcto → el webhook la procesa → se crea la cuenta → llega el correo de acceso → al
entrar, Cuenta muestra el plan activo. Siguiente paso exacto: guiar a la usuaria a abrir su app
en el celular, llegar hasta el paywall, y hacer la compra de prueba.

⏸️ CHECKPOINT (2026-10-17) — PRUEBA E2E REAL hecha + BUG REAL encontrado y corregido antes de
que afectara una venta real. La usuaria compró de verdad (plan Anual, prueba gratis, comprador
"Pedro Torres" / apoyogyr@gmail.com, transacción HP1983914456) — "¡Compra aprobada!" en Hotmart,
y le llegaron los 2 correos propios de Hotmart (instructivo de acceso + "definir contraseña").
Revisando el correo de Hotmart encontré que el precio aparecía en **COP (pesos colombianos)**,
no en USD — la usuaria confirmó: en el checkout de Hotmart el comprador puede elegir pagar en su
moneda local y Hotmart lo liquida a la TRM (tasa de cambio) del día. El webhook tenía un filtro
de seguridad (`montoEsperadoValido` en `app/api/webhooks/hotmart/route.ts`) que SOLO aceptaba
pagos en USD con los montos exactos $6.99/$49.99 — con pagos en otra moneda, ese filtro iba a
**rechazar por error compras reales** de LATAM (el mercado entero de esta app). Corregido:
- `montoEsperadoValido` ya no exige USD ni un monto exacto — solo descarta un valor negativo
  (imposible). La defensa real contra eventos ajenos sigue siendo el `productId` (HOTMART_PRODUCT_ID).
- `calcularVentanasDeAcceso` (decide si un plan cancelado es mensual o anual para calcular hasta
  cuándo le queda acceso pagado) ya NO compara el monto contra $49.99 — ahora usa el NOMBRE del
  plan (`hotmart_plan_name`, que sí es estable sin importar la moneda).
Verificado: tsc ✓ build ✓. Publicado.
Confirmado con el detalle del webhook (la usuaria copió el JSON real del evento desde Hotmart):
`"price":{"value":0,"currency_value":"COP"}` — exactamente el caso que el filtro viejo rechazaba.
La respuesta guardada de ESE intento fue `{"received":true,"ignored":"catalog"}` (200, pero sin
crear nada) — confirma el diagnóstico al 100%. El reenvío manual del mismo evento (desde el
Historial de Hotmart) chocó con la protección anti-replay (evento de +30 min, marcado "stale") —
correcto por diseño, no reprocesa eventos viejos; para probar el arreglo hacía falta un evento
NUEVO, no un reenvío.

✅ CHECKPOINT (2026-10-17) — PRUEBA E2E REAL CONFIRMADA DE PUNTA A PUNTA. Segunda compra de
prueba (plan Mensual, prueba gratis, comprador "Juan Torres" / apoyolaboral1231@gmail.com,
transacción HP1740399051) con el código ya corregido:
1. Hotmart: "¡Compra aprobada!" ✓
2. Llegó el correo de **Respira** (no solo el de Hotmart) con el enlace de acceso — confirma que
   el webhook creó la cuenta real y disparó el enlace mágico vía Supabase Auth + Resend ✓
3. (Nota operativa ya conocida: el primer enlace dio "otp_expired" — típico de que Gmail abre el
   link solo para revisarlo antes de que la usuaria lo toque, consumiéndolo. Se resolvió pidiendo
   un enlace nuevo y usando "Copiar URL" en vez de tocar el botón directo — mismo truco ya
   documentado en el checkpoint de Resend de la Sesión 6.)
4. La usuaria entró a `/app` con la cuenta real, recién creada ✓
5. **Cuenta mostró el plan REAL que mandó Hotmart**: "Mensual · $6.99/mes" + "Prueba gratis
   activa — termina el 23 oct" — ya no es la adivinanza de `localStorage`, es el dato real de
   `perfiles.status`/`hotmart_plan_name`/`trial_ends_at` escrito por el webhook ✓
**Fase 2 de Hotmart (18-VENTA-HOTMART.md) queda CERRADA en su flujo esencial**: compra → cuenta
real → correo de acceso → plan visible correctamente. Pendiente, no bloqueante para vender:
probar un reembolso/cancelación de prueba (para confirmar que el acceso se corta bien) y el
`payment_transactions`/reconciliación semanal que quedaron fuera de alcance a propósito (ver
checkpoint de más arriba). Siguiente paso sugerido: la usuaria puede anunciar la venta — o, si
quiere más tranquilidad antes, hacer una prueba de cancelación/reembolso con cualquiera de las
2 compras de prueba ya hechas.
La usuaria decidió dejar la prueba de reembolso/cancelación para la próxima sesión. Siguiente
paso exacto: probar una cancelación o reembolso de una de las 2 compras de prueba ya hechas
(apoyogyr@gmail.com o apoyolaboral1231@gmail.com) y confirmar que el acceso se corta
correctamente en la app.

⏸️ CHECKPOINT (2026-10-17) — fecha límite opcional en "Tu meta" (pedido por la usuaria): al crear
o editar una meta de monto (ahorro/deuda) ahora puede elegir una fecha objetivo, opcional. La
tarjeta de progreso muestra "Te quedan N días (23 dic)" o, si ya pasó, "Tu fecha límite ya pasó
(23 dic)" — no bloquea nada, es solo informativo. No aplica a metas de hábito (se miden en racha).
Implementado:
- `supabase/migrations/20261017010000_meta_fecha_limite.sql`: columna `fecha_limite` (date,
  opcional) en `metas`. **Falta que la usuaria la ejecute** (mismo procedimiento SQL de siempre).
- `lib/app.ts`: `Meta.fechaLimite`.
- `lib/supabase/datos.ts`: `crearMetaMontoSupabase` y `actualizarDetalleMetaSupabase` ahora
  reciben la fecha límite (o `null`); `obtenerEstadoApp` la lee.
- `app/app/meta/page.tsx`: input de fecha (`type="date"`, mínimo hoy) al crear y al editar la
  meta + el texto de cuenta regresiva en la tarjeta de progreso.
Verificado: tsc ✓ build ✓. NO se pudo probar en vivo en este sandbox. Pendiente: que la usuaria
ejecute la migración y pruebe poner/editar una fecha límite en `/app/meta`.

⏸️ CHECKPOINT (2026-10-17, noche) — ADQUISICIÓN arrancada (skill `/adquisicion`, etapa 0: 0
clientes reales, 0 testimonios). Plan acordado con la usuaria: ella publica en sus redes propias
(tiene "un poco de audiencia") + se activa el Programa de Afiliados de Hotmart (riesgo cero).
Paid ads explícitamente NO se activa todavía (sin CAC/LTV reales, per regla del 34).
- **Programa de Afiliados ACTIVADO en Hotmart**: aprobación manual (no "1 clic", para filtrar
  calidad al inicio), comisión 35% recurrente en ambos planes (Mensual y Anual) — dentro del
  rango 30-40% recomendado por `40-UNIT-ECONOMICS.md` para suscripción, correo de contacto
  `lina.rios@ikigaihumano.com` (corregido un typo que había quedado como `.com.co`), descripción
  del programa ya redactada y guardada en Hotmart.
- `docs/copy/kit-afiliados.md` (NUEVO): el kit completo de materiales para afiliados — 5 ángulos
  de venta (del `FICHA-AVATAR.md`), 15 copys de Instagram/TikTok, 1 guion de Reel UGC, 5 stories,
  swipe de 4 emails, ideas de creativos visuales, FAQ de objeciones y las reglas del programa.
  **Pendiente de la usuaria**: subir este contenido al área de "Material de Divulgación" del
  Programa de Afiliados en Hotmart (o parte de él — los copys y el FAQ son lo más urgente).
Siguiente paso sugerido: reclutar 3-10 primeros afiliados del nicho a mano (no esperar a que
lleguen solos del marketplace) — ver PASO 4 de `34-ADQUISICION-Y-TRAFICO.md` cuando ella quiera
retomar este frente.
**Material de divulgación SUBIDO**: la usuaria guardó el contenido de `kit-afiliados.md` en un
Documento de Google (carpeta "Material Afiliados Respira" en su Drive, compartido como "cualquier
persona con el enlace, lector") y agregó ese link en Hotmart → Programa de Afiliados →
Configuraciones → Materiales para Afiliados. Programa de Afiliados queda 100% operativo:
activado, comisión 35% recurrente, correo de contacto correcto, descripción y material subidos.

⏸️ CHECKPOINT (2026-10-17, noche) — aviso por correo a la DUEÑA en cada venta real (pedido por
la usuaria): cuando el webhook aplica un cobro real (estado `active`, NO el inicio de la prueba
gratis), le llega un correo a `lina.rios@ikigaihumano.com` con el plan, el monto y quién compró.
- `npm install resend` (nuevo paquete).
- `lib/email.ts` (NUEVO): cliente de Resend por API directa (separado del SMTP que usa Supabase
  Auth para los enlaces mágicos — ese SMTP solo manda emails de autenticación, no sirve para
  avisos a medida) + `avisarVentaRealADuena`.
- `app/api/webhooks/hotmart/route.ts`: dispara el aviso solo cuando `resultado === 'applied'` y
  `nuevoEstado === 'active'` — nunca en `trialing` (inicio de prueba gratis) ni en duplicados.
**Falta agregar la variable de entorno `RESEND_API_KEY` en Vercel** (la misma clave API que ya
existe en la cuenta de Resend — Settings → API Keys en resend.com, la que se usó para configurar
el SMTP de Supabase) para que este aviso funcione — sin ella, el webhook sigue dando acceso bien,
solo que no manda el correo de aviso (falla en silencio, no rompe nada). Verificado: tsc ✓
build ✓. NO probado en vivo todavía (requiere una venta real o repetir la prueba de compra).
`RESEND_API_KEY` ya agregada en Vercel (clave nueva "Respira App" creada en Resend, con permiso
mínimo de "Enviando acceso", no la de acceso completo que usa Supabase) + redeploy hecho y
"Listo". **Falta confirmar en vivo**: la próxima venta/prueba de compra debe traer el correo de
aviso a `lina.rios@ikigaihumano.com` — no se ha verificado todavía con un evento real.

⏸️ CHECKPOINT (2026-10-17, noche) — 3 ajustes de copy en la landing, pedidos por la usuaria:
1. El PS final (sección 9) seguía diciendo "14 Días Sin Culpa" — quedó desactualizado en la
   corrección 14→15 de antes (se corrigió todo menos esa línea). Corregido a "15 Días Sin Culpa".
2. "Check-in diario" → "Registro diario" en las features de ambas tarjetas de plan (Oferta,
   sección 6) — revierte la excepción documentada de la Sesión 1 (el usuario la pidió de vuelta
   al estándar "registro" de toda la página).
3. Nueva aclaración bajo el precio de cada tarjeta sobre cuándo se activa el primer cobro:
   Anual → "7 días gratis — el cobro se activa el día 8: luego $4.16/mes (se cobra $49.99/año)"
   (repurpos el campo `totalAnual` ya existente, que antes solo decía "Se cobra $49.99/año").
   Mensual → "7 días gratis — el cobro se activa el día 8: luego $6.99/mes" (campo nuevo
   `notaCobro`, opcional, agregado al tipo `PlanOferta` en `components/landing/Oferta.tsx`).
`docs/copy/landing.md` actualizado para reflejar los 3 cambios. Verificado: tsc ✓ build ✓. NO se
pudo probar en vivo en este sandbox (sin navegador real) — pendiente que la usuaria revise la
landing publicada. **La usuaria revisó y aprobó los 3 cambios** ("Ya la revise esta ok") y
confirmó que las 2 compras de prueba reales de hoy cuentan como la prueba completa pedida.

⏸️ CHECKPOINT (2026-10-17, noche) — calendario de contenido de los primeros 30 días (pedido por
la usuaria tras aprobar la landing). `docs/copy/calendario-contenido-30-dias.md` (NUEVO): 30 días
organizados en 4 semanas, ~3-4 piezas/semana (mezcla Reels/TikTok + carruseles, no contenido
diario para no quemarla), usando los mismos 5 ángulos ya definidos en `kit-afiliados.md` para que
el contenido propio y el de afiliados hablen igual. Pensado para su canal propio "Miren"
(Instagram/TikTok, de FICHA-AVATAR.md §Cierre). Incluye ideas de reserva y una nota de cómo medir
qué piezas funcionan para repetir el ángulo ganador. Siguiente paso: la usuaria revisa el
calendario y empieza a publicar — no requiere más trabajo de código.

✅ CHECKPOINT (2026-10-14): Resend conectado y FUNCIONANDO de verdad en producción — probado
end-to-end. Dominio `mail.ikigaihumano.com` verificado en Resend (DNS en Hostinger: TXT
`resend._domainkey.mail`, CNAME `rsend.mail`→`rsend-sae1.forge.rmta.net`, CNAME `send.mail`→
`send.forge.rmta.net`). Supabase Auth → Configuración SMTP: Host `smtp.resend.com`, Puerto 465,
Usuario `resend`, Contraseña = clave API de Resend (nombre "Supabase" en Resend; la primera clave
que se probó, "Onboarding", dio `535 Authentication credentials invalid` — se resolvió generando
una clave nueva y pegándola de nuevo, con cuidado de no dejar que el autocompletar de contraseñas
de Chrome interfiriera), Sender email `notificaciones@mail.ikigaihumano.com`, Sender name
`Respira`. Probado real: `mi-app-olive.vercel.app/entrar` → correo real llegó desde
"Respira <notificaciones@mail.ikigaihumano.com>" (cayó en Spam la primera vez — normal en un
dominio nuevo, mejora solo con el tiempo, no bloqueante) → clic en el enlace → sesión real creada
→ aterrizó en `/app` con datos. **Supabase Auth + Resend quedan 100% cerrados.**
⚠️ Nota operativa (para no repetir el error, por si se reabren estos paneles en otra sesión): la
traducción automática de Chrome ROMPE texto que el usuario escribe en paneles como Hostinger y
Supabase — tradujo "resend" a "reenviar" una vez. Apagar la traducción automática del sitio ANTES
de escribir nombres de registros DNS o claves.
✅ CHECKPOINT (2026-10-14, tarde): las 4 pantallas de la app interna (Hoy/Semana/Meta/Cuenta) ya
quedaron migradas de `localStorage` a datos reales de Supabase.
- `lib/app.ts`: queda SOLO lógica pura (racha, semanas, reflexión del día, tipos) — se le quitó
  todo el I/O de localStorage (`leerEstadoApp`, `registrarCheckIn`, `crearMeta*`,
  `registrarAvanceMeta`, `borrarMeta` [no se usaba en ningún lado], `cerrarSesionLocal`,
  `localStorageDisponible`).
- `lib/supabase/datos.ts` (nuevo): las versiones reales async — `obtenerEstadoApp()` (lee
  perfiles+checkins+metas del usuario autenticado, y crea la fila de `perfiles` la primera vez),
  `registrarCheckInSupabase`, `crearMetaMontoSupabase`, `crearMetaHabitoSupabase`,
  `registrarAvanceMetaSupabase`, `cerrarSesionSupabase` (hace `signOut()` real + limpia las 3
  llaves de localStorage que siguen siendo preferencias de cliente, no datos de cuenta: plan
  elegido y notificaciones — esas DOS quedan fuera de esta migración a propósito, son
  configuración local del dispositivo, no datos que deban persistir en el servidor).
- `app/app/layout.tsx`: ahora es un Server Component async que exige sesión real de Supabase —
  sin sesión, redirige a `/entrar` (antes cualquiera podía entrar a `/app` sin loguearse).
- Las 4 pantallas: mismo diseño y copy exactos, solo cambia de dónde leen/escriben (ahora async,
  con manejo de error mostrando el aviso "No pudimos guardar tu registro" si falla la escritura,
  y botones deshabilitados mientras guardan para evitar doble clic).
- Verificado: tsc ✓ build ✓ (las 4 rutas de `/app` pasaron de estáticas a dinámicas `ƒ`, correcto
  porque ahora dependen de la cookie de sesión). NO se pudo probar en vivo en este sandbox (sin
  acceso de red a Supabase) — pendiente que la usuaria pruebe el flujo completo en
  `mi-app-olive.vercel.app/app` una vez publicado: marcar el Semáforo, ver la semana, crear/avanzar
  una meta, cerrar sesión, y confirmar que entrar de nuevo con el mismo correo trae los mismos datos.
Siguiente paso exacto: la usuaria prueba el flujo completo en vivo (ver arriba). Si todo pasa:
dominio propio para la app (hoy vive en `*.vercel.app`), después Hotmart.

⏸️ CHECKPOINT SESIÓN 6 (servicios externos, en curso) — GitHub ya conectado desde antes.
Paso actual: publicando en Vercel. La usuaria creó su cuenta de Vercel y conectó el repositorio
`Lirios75/MiApp` vía GitHub. Antes de que diera "Deploy" se detectó y corrigió un problema real:
todo el código de Respira vivía solo en la rama de trabajo `claude/awesome-brown-rq2dqc` — la
rama `main` (la que Vercel usa por defecto) seguía con únicamente el commit inicial vacío. Se
hizo fast-forward de `main` a la punta de esa rama (con permiso explícito de la usuaria,
2026-09-21) para que Vercel publique la app real. Verificado: `origin/main` ahora en el mismo
commit que nuestro trabajo (b4c9077).
⚠️ Nota aparte (no bloqueante): en el mismo repositorio existe una pull request sin fusionar
(#2, rama `codex/construir-aplicativo-crm-para-lirios`, y otra rama relacionada
`codex/construir-aplicacion-web-tipo-crm-para-lirios`) de un proyecto DISTINTO de la usuaria —
un CRM en HTML/CSS/JS plano para "LIRIOS Agencia de Vida", hecho con otra herramienta (ChatGPT
Codex). No tiene relación con Respira, no se tocó, y sigue sin fusionarse a `main`. Si la
usuaria confirma que también es su proyecto, recomendar moverlo a un repositorio propio para no
mezclar los dos productos — no tomar esa decisión sin que ella lo pida.
Siguiente paso exacto: esperar a que la usuaria termine el deploy en Vercel y comparta el link
público (`*.vercel.app`) para verificar que carga la app real.

✅ CHECKPOINT (2026-09-21, tarde): deploy en Vercel exitoso, la usuaria confirmó ver la landing
real. Los DOS placeholders honestos de la landing quedaron resueltos con capturas reales: el
carrusel "La app por dentro" (commit 8f2a50c) y el `visual` del Hero (mismo día), que ahora
muestra `/images/app-por-dentro/pantalla-principal.png` (racha + Semáforo + meta) dentro del
mismo marco de teléfono que ya usaba el carrusel — reutiliza el patrón `w-[250px] rounded-[30px]
border-[5px]` de `AppPorDentro.tsx` en vez de inventar medidas nuevas. Verificado: tsc ✓ build ✓ ·
captura a 375px en `docs/revisiones/vivo/landing-hero-visual.png`. Nota técnica: el linter
mecánico de diseño (`post-edit-diseno.sh`) marca esos valores como "fuera de la escala 4·8·12…"
— es un falso positivo conocido (mismo patrón que el CADUCADO del paywall): esa escala rige
espaciado, no las medidas fijas de un marco de teléfono ya establecido y reusado en el proyecto.
Faltaba pushear a ambas ramas (`claude/awesome-brown-rq2dqc` y `main`) — hecho a continuación.

⏸️ CHECKPOINT (2026-09-21, noche) — Sesión 6, conectando Supabase. Preparado TODO el código que
no depende de una cuenta (protocolo 62-PUBLICACION-SEGURA-Y-CONTINUA.md, P0-P1 + parte de P3-P4):
- `.env.example` creado (solo nombres, sin valores) + `.gitignore` ajustado para permitirlo.
- Instalado `@supabase/supabase-js` + `@supabase/ssr`.
- `lib/supabase/client.ts` (navegador), `lib/supabase/server.ts` (Server Components/Actions),
  `lib/supabase/middleware.ts` + `proxy.ts` en la raíz (Next 16 renombró "middleware.ts" a
  "proxy.ts" — usado el nombre nuevo directamente, sin deuda). `proxy.ts` no hace nada mientras
  `NEXT_PUBLIC_SUPABASE_URL` no exista, así que el sitio sigue funcionando igual hasta que se
  conecte de verdad — verificado: tsc ✓ build ✓ (sin warning de deprecación) · dev ✓ · probado en
  navegador headless que `/entrar` sigue con la simulación honesta intacta
  (`docs/revisiones/vivo/entrar-simulado-post-envio.png`).
- `app/entrar/page.tsx`: ahora intenta Supabase Auth real (enlace mágico por correo) SI está
  configurado; si no, cae a la simulación de siempre. Nunca miente sobre tener cuenta real.
- `app/auth/confirm/page.tsx`: recibe el clic del enlace del correo y crea la sesión real.
  **IMPORTANTE (corregido 2026-10-11):** NO es una ruta de servidor (`route.ts`) — las plantillas
  de correo POR DEFECTO de Supabase (sin SMTP propio) redirigen con la sesión en el fragmento de
  la URL (`#access_token=...`), que el servidor nunca ve. Por eso es una página de cliente
  (`'use client'`) que deja que el SDK de Supabase detecte la sesión al cargar (`getSession()`) y
  recién entonces redirige a `/app`. Si se customiza el SMTP (Resend) y se cambian las plantillas
  a formato `token_hash`, este archivo tendría que revisarse — por ahora funciona con las
  plantillas default.
- `supabase/migrations/20260921120000_init.sql`: esquema completo (tablas `perfiles`, `checkins`,
  `metas` — mismo modelo que `lib/app.ts`) con RLS por `(select auth.uid())` en las 3 tablas,
  igual que exige `25-BASE-DE-DATOS.md`. **YA APLICADA** en el proyecto real de la usuaria (pegada
  en el SQL Editor del dashboard, ella misma — este sandbox no tiene acceso de red a Supabase).
- **Decisiones técnicas (DECIDE-INFORMA-AVANZA, no se le preguntan a la usuaria):** método de auth
  = enlace mágico por correo (ya diseñado en la pantalla, coherente con 26-AUTH-MODERNO.md);
  modelo de datos = 3 tablas (perfiles/checkins/metas) 1:1 o 1:N con `auth.users`, sin tabla
  aparte para plan/trial más allá de `fecha_inicio_trial` en `perfiles`; arquitectura síncrona
  (no hay IA en esta app, no aplica 30-INTEGRACION-IA.md).
- Migrar las 4 pantallas de la app interna (Hoy/Semana/Meta/Cuenta) de `localStorage` a Supabase
  real sigue pendiente — es el próximo paso de código tras cerrar Resend.

✅ CHECKPOINT (2026-10-11): Supabase ya está conectado y FUNCIONANDO de verdad en producción.
Proyecto real: `Respira` (org "Lirios75's Org", project-ref `wtkxpmzkbglyjsernrwy`, región São
Paulo/sa-east-1, plan gratis). Datos públicos ya guardados en Vercel como variables de entorno
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, tipo "Config" porque no son
secretas) en los 3 ambientes, con un redeploy ya hecho. Las 3 tablas (perfiles/checkins/metas)
existen y tienen RLS activo. El login con enlace mágico se probó de principio a fin en el sitio
real (`mi-app-olive.vercel.app/entrar`) y funcionó — llegó el correo real de Supabase, el enlace
llevó a la sesión real. También se corrigió en Supabase Auth → Configuración de URL: "URL del
sitio" = `https://mi-app-olive.vercel.app` (antes decía `localhost:3000`, rompía los enlaces) +
redirect URL `https://mi-app-olive.vercel.app/**`.
⚠️ Límite esperado: el correo de prueba por defecto de Supabase tiene un límite muy bajo (~pocos
por hora) — ya se topó en pruebas (`429 over_email_send_rate_limit`, visible en Authentication →
Logs). Es exactamente la razón por la que la usuaria decidió conectar Resend AHORA (eligió la
opción 2 de "esperar 1h" vs "conectar Resend ya") en vez de esperar al orden original de la
secuencia — Resend se vuelve el paso INMEDIATO siguiente, antes de dominio/Hotmart.
Siguiente paso exacto: conectar Resend como servidor SMTP personalizado de Supabase Auth (para
quitar el límite de correos) — guiar a la usuaria a crear su cuenta de Resend, verificar/usar un
dominio, generar una API key, y pegarla en Supabase Auth → Configuración SMTP. Después: probar de
nuevo el login real sin el límite, migrar las 4 pantallas a Supabase, dominio propio, Hotmart.

## Sesiones anteriores — Sesión 5 (resumen, cerrada 2026-09-18)
Sesión 5 EN CURSO (app interna). Las 4 pantallas construidas y verificadas
(tsc ✓ · build ✓ · capturas reales a 375px con datos de ejemplo en docs/revisiones/vivo/):
Hoy (`/app`), Semana (`/app/semana`), Tu meta (`/app/meta`), Cuenta (`/app/cuenta`).
Persistencia local (localStorage vía `lib/app.ts`) — Supabase real es Sesión 6.
"Hoy" pasó 2 rondas del revisor-visual (límite puesto por la usuaria: máximo 2, sin
reintentar sola después). Ronda 1: 32/40 · 12/20. Ronda 2: 27/40 · 14/20, NO LISTA. Detalle
completo en docs/revisiones/pantalla-principal-veredicto.md. Tras ver las capturas y los 5
pendientes en simple, la usuaria eligió CORREGIRLOS (no una 3ª ronda automática) — se
corrigieron los 5: (1) aviso de guardado con texto preciso ("no se guarda de forma permanente"
en vez de prometer solo hasta cerrar pestaña), (2) tarjeta de reflexión con ícono chip como las
demás tarjetas, (3) hueco vacío reducido quitando el `flex-1` mal aplicado en la vista previa de
la meta + más contenido real (racha en la confirmación), (4) botón "Cancelar" (X) al tocar
"Cambiar" — verificado con prueba automatizada que vuelve a la confirmación sin alterar el
valor, (5) FICHA-ARTE.md actualizada para documentar la escala tipográfica realmente en uso
(19-22px título, 12-13px label) en vez de re-litigar tamaños ya consistentes en paywall/
onboarding. tsc ✓ build ✓ · capturas regeneradas. NO se relanzó el revisor una 3ª vez (respeta
el límite de la usuaria). La usuaria decidió AVANZAR A SESIÓN 6 con este resultado (sin pedir
una verificación más de "Hoy").
Antes de avanzar, pidió un ajuste visual: el menú inferior (Hoy/Semana/Meta/Cuenta) con efecto
de relieve/3D. Se mostraron 3 variantes reales (docs/revisiones/vivo/nav-variante-A/B/C.png):
A "Isla flotante" (barra despegada de los bordes, con margen y sombra propia), B "Puente
elevado" (ancho completo, esquinas superiores redondeadas, sombra hacia arriba), C "Cápsula
activa" (barra plana, solo el ítem activo se levanta). Eligió **A**. Implementada en
`components/app/ui.tsx` (`BottomNav`) como la única versión — el código de comparación
(`?nav=A|B|C`) se quitó, no queda como opción oculta. tsc ✓ build ✓ · capturas regeneradas con
el menú nuevo en las 4 pantallas.
Paso actual: Sesión 5 CERRADA. Arrancar Sesión 6 (servicios externos).
Pantallas creadas: Hoy · Semana · Tu meta · Cuenta.
Protagonista de cada pantalla: Hoy = marcar el Semáforo del día · Semana = tendencia de los
últimos días/semanas · Tu meta = avance de la meta elegida en el onboarding · Cuenta = plan y
prueba gratis.
Acción primaria: Hoy = elegir "día tranquilo/alerta" · Semana = navegar entre semanas ·
Tu meta = registrar avance (o crear la meta la primera vez) · Cuenta = cerrar sesión.
Qué NO se construyó aún: servicios externos (Supabase/auth real), notificaciones push reales
(el toggle de Cuenta es solo preferencia visual), historial de avances de la meta (solo el
número acumulado, sin log de cada registro).
Riesgos/pendientes: la continuidad entre el "compromiso" del onboarding y el primer check-in
real de Hoy es deliberadamente independiente (el onboarding no fuerza un estado de ánimo) —
ver nota en Problemas conocidos si se quiere revisar. Faltan estados de error/offline explícitos
en los formularios de Meta (validación mínima con `required`/`min`, sin mensaje de error propio).
Siguiente paso exacto: mostrarle las capturas a la usuaria y esperar su decisión (revisor-visual
en Hoy, o avanzar a Sesión 6 — servicios externos).

## Sesiones anteriores (resumen)
Sesión 4 CERRADA (2026-09-18). Paywall CERTIFICADO ✅ (37/40 · 20/20 · 19/20). Onboarding
APROBADO POR LA USUARIA EN SUSTANCIA (16ª pasada del revisor: 29/40 usabilidad · 17/20 craft —
la usuaria vio capturas reales en vivo a 375px, entendió los 5 pendientes en simple y decidió
avanzar sin seguir iterando; detalle en docs/revisiones/onboarding-veredicto.md, sección
"Decisión de la usuaria"). La familia de bugs de timer/rutas de escape (rondas 13-16) quedó
CERRADA y VERIFICADA — no volver a tocar salvo que reaparezca. Quedan 5 pendientes conocidos NO
bloqueantes en onboarding (ver Problemas conocidos). Login construido (pantalla secundaria).
NOTA METODOLÓGICA (sigue vigente): commitear SIEMPRE antes de lanzar el revisor-visual;
verificar fixes de "control y libertad" con prueba automatizada end-to-end antes de relanzar.

## Qué es esta app (3 líneas máximo)
App de hábito diario que acompaña a mujeres 25-35 LATAM a dejar de gastar por ansiedad: check-in emocional diario + seguimiento simple de 1-2 metas de ahorro/deuda, sin conectar cuenta bancaria. Freemium con suscripción mensual/anual.

## Promesa central
"Esta app ayuda a mujeres que gastan por ansiedad a sentir que controlan su dinero, sin conectar su banco ni llevar un presupuesto complicado, mediante un check-in emocional diario que las acompaña a entender por qué gastan antes de que vuelva a pasar."

## Reporte de validación (Sesión 1)
- Veredicto: Viable — trae su propio RESUMEN FINAL validado por el usuario (curso externo), se acepta como reporte de validación sin re-investigar desde cero.
- Apps de referencia: YNAB/Fintonic (queja: complejidad + conexión bancaria obligatoria) · Journals PDF de money mindset (queja: sin seguimiento, se abandona) · Habitica/apps de hábitos genéricas (queja: sin enfoque financiero real).
- Lo que los usuarios odian de la competencia (nuestra oportunidad): conexión bancaria obligatoria, complejidad de categorías, cero acompañamiento diario/emocional.
- Brecha LATAM confirmada: sí — money mindset en español activo solo en formato estático (cursos/journals), sin competidor app dedicado a este cruce dinero+emoción.
- Precio de referencia del mercado: journals digitales $8.99 (pago único) · apps de finanzas $5.99-13/mes (sin fuente propia con fecha — ver FICHA-MERCADO.md, pendiente de verificación propia).

## Dirección de Arte (Sesión 2 — CERRADA, cosa juzgada)
- FICHA-ARTE.md: APROBADA el 2026-09-17. Dirección elegida: **B "Respira en calma"**.
- ¿Hubo referencia visual del usuario?: NO — eligió que el agente proponga (opción 1 de LA PREGUNTA DE REFERENCIA).
- Brand kit: fondo `#FAF6EF` · acento primario `#5468D4` (azul-lila) + verde `#2E9E6B` (progreso) + naranja `#E08A3C` (racha/hito) · **Nunito** (una sola familia, redondeada y cálida — elegida por el usuario tras comparar con Sora y Fraunces+Instrument Sans) · radio 22/16 · dispositivo ownable: anillo de respiración.
- Modo: claro (derivado — rompe con el fintech oscuro institucional).
- Detalle completo, tabla de líderes y trazabilidad de las 2 rondas de ajuste: ver `FICHA-ARTE.md`.

## Avatar y venta (Sesión 1 — ficha creada, pendiente de completar con VoC real)
- FICHA-AVATAR.md: creada a partir del RESUMEN FINAL del usuario — estado BORRADOR (faltan ≥10 frases VoC con fuente verificable; las 5 dadas por el usuario cuentan como base pero sin fuente citable todavía).
- Resumen: Camila, 29 años, Bogotá/CDMX, ingreso $800-1800 USD/mes · dolor #1: "otra vez gasté sin darme cuenta y no sé en qué se me fue" · deseo #1: "ver mi cuenta sin que me dé ansiedad" · nivel de consciencia: consciente-del-problema, no de la solución.
- Landing: construida, PENDIENTE de certificación formal del revisor-visual (aprobada en sustancia por el usuario — ver Problemas conocidos) — las 10 secciones canónicas, copy trazado a esta ficha. Ver docs/copy/landing.md.
- Mecanismo bautizado: "el Semáforo del Gasto" (check-in de 1 toque que marca el día tranquilo/alerta antes de que el gasto se repita). Big Idea en docs/copy/landing.md.

## Estrategia de monetización (Sesión 1 — decidido, informado al usuario)
- Modelo: Freemium con suscripción (onboarding-first) — coherente con la matriz A-F del 02C para bienestar/hábitos B2C: la frecuencia diaria pide construir inversión emocional antes del paywall duro.
- Justificación: nicho de hábito diario + audiencia escéptica por intentos previos → conviene que sienta la primera victoria (primer check-in + racha) antes de pedir pago.
- Trial: 7 días (dato del usuario, coherente con benchmark del nicho — pendiente confirmar plazo real de Hotmart en FICHA-MERCADO §4).
- Pricing: $6.99/mes mensual | $49.99/año (~$4.16/mes) — dato del usuario, sin fuente propia con fecha todavía (FICHA-MERCADO §1 pendiente de verificación).

## Gamificación y retención (se documenta en Sesión 4, se construye en Sesión 5)
- Loop del hábito (Hooked) — propuesto, a confirmar en Sesión 1 técnica:
  Gatillo: notificación/hora del día → Acción: check-in emocional de 30s + registro de gasto/ahorro →
  Recompensa: reflejo del progreso (racha + barra de meta) + micro-insight del día →
  Inversión: la meta y el historial emocional crecen día a día (se pierden si abandona).
- Mecánica elegida: racha diaria + barra de progreso de 1-2 metas (sin XP/insignias elaboradas — el propio usuario descartó gamificación compleja en el MVP).
- Primera victoria (<5 min): primer check-in + primera meta con progreso visible.

## Secuencia maestra de construcción (NO saltar)
- Estado de la secuencia: Landing, Onboarding, Paywall y Login construidos y aprobados (ver Puertas de etapa). Siguiente: App interna (Sesión 5).
- Ruta aprobada: `/` → `/onboarding` → `/paywall` → `/login` → `/app`
- Landing: construida y aprobada por el usuario en sustancia, PENDIENTE de certificación formal del revisor-visual hasta la Sesión 5 — protagonista: el Semáforo del Gasto — CTA primario: "Quiero mi primer registro" → `/onboarding` (hoy es un placeholder honesto "en construcción"; la Sesión 4 la reemplaza por el flujo real)
- Onboarding: construida y APROBADA POR LA USUARIA EN SUSTANCIA (Sesión 4, cerrada 2026-09-18)
- Paywall: CERTIFICADA ✅ por el revisor-visual (Sesión 4, cerrada 2026-09-18)
- Login/Auth: construida (UI completa, magic link SIMULADO — Supabase Auth real se conecta en Sesión 6), no requiere revisor obligatorio
- App interna: 4 pantallas construidas y APROBADAS POR LA USUARIA (Hoy, Semana, Tu meta, Cuenta) — Sesión 5 cerrada 2026-09-18. Persistencia local (Supabase real en Sesión 6).
- Servicios externos: pendiente (Sesión 6, en curso)

## Puertas de etapa (aprobacion antes de avanzar)
- Landing: APROBADA POR EL USUARIO EN SUSTANCIA, PENDIENTE de certificación formal del revisor-visual — evidencia: tsc ✓ build ✓ dev ✓ · screenshot docs/revisiones/landing-375.png · veredicto actual en docs/revisiones/landing-veredicto.md = NO LISTA (usabilidad 31/40 · craft 15/20 · copy 19/20, 7ª pasada, PRE Sesión 5). El techo citado ahí ya no aplica: los DOS placeholders estructurales (carrusel "La app por dentro" y el `visual` del Hero) quedaron resueltos con capturas reales el 2026-09-21 — ver nota en Problemas conocidos. Sigue pendiente una nueva pasada del revisor-visual para confirmar el puntaje actualizado; no se ha relanzado (no bloqueante, el usuario ya aprobó avanzar así). El otro motivo (2 excepciones de identidad que el usuario decidió mantener) sigue igual — no re-abrir sin que el usuario lo pida.
- Onboarding: APROBADO POR LA USUARIA EN SUSTANCIA (2026-09-18) — evidencia: tsc ✓ build ✓ · flujo completo probado en navegador · 16 pasadas del revisor-visual (última: usabilidad 29/40, craft 17/20 — craft sí pasa, usabilidad no alcanza el gate ≥36/40) · veredicto en docs/revisiones/onboarding-veredicto.md · capturas en vivo a 375px en docs/revisiones/vivo/. La usuaria vio las capturas reales, entendió los 5 pendientes conocidos (ver Problemas conocidos) y decidió avanzar sin seguir iterando — no re-abrir sin que ella lo pida.
- Paywall: CERTIFICADA ✅ (12ª pasada del revisor-visual, 2026-09-18) — usabilidad 37/40 · craft 20/20 · copy 19/20 (gate ≥36/40, ≥16/20, ≥16/20 sin ejes ≤2, todos superados). Evidencia: tsc ✓ build ✓ · screenshot docs/revisiones/paywall-375.png (+ paywall-cargando-375.png) · veredicto en docs/revisiones/paywall-veredicto.md = LISTA. Historial: 12 rondas, empezando en 29/40 (ronda 4-ish) hasta cerrar con fixes de accesibilidad (ARIA en selector de plan, aria-label unificado, hairline consistente entre planes, escala tipográfica de 4 niveles). Quedan 4 notas de refinamiento fino no bloqueantes (ver veredicto): tamaño de ícono X levemente distinto entre fases, aria-label "Cerrar" del paywall no se propagó al "Salir" de FunnelHeader (onboarding) — no bloqueante, no re-abrir sin pedido del usuario.
- Login/Auth: construida — evidencia: tsc ✓ build ✓ · estados idle/enviando/enviado probados en navegador · screenshot docs/revisiones/entrar-375.png · sin revisor (pantalla secundaria, no es de las 4 del dinero) · magic link SIMULADO, sin backend real todavía (Sesión 6)
- App interna: APROBADA POR LA USUARIA (2026-09-18) — evidencia: tsc ✓ build ✓ · capturas reales a 375px en docs/revisiones/vivo/ (+ canónicas: pantalla-principal-375.png, semana-375.png, meta-375.png, cuenta-375.png) · flujo probado (marcar Semáforo, cancelar edición, navegar semanas, crear/registrar meta en ambos modos, cerrar sesión) · "Hoy" pasó 2 rondas del revisor-visual (32/40·12/20 → 27/40·14/20, no llegó al gate ≥36/40) y la usuaria decidió avanzar tras corregir los 5 pendientes concretos que encontró, sin pedir una 3ª ronda. Menú inferior con relieve ("isla flotante") elegido por la usuaria entre 3 variantes.
- Servicios externos: en curso (Sesión 6)

## Decisiones técnicas (NO re-discutir sin pedirlo el usuario)
- Framework: Next.js 16 App Router (React 19, Turbopack) — landing con SEO/contenido orgánico + API routes para webhook de Hotmart, y duda entre Vite/Next resuelta por la regla del stack a favor de Next. Scaffold hecho el 2026-09-17 según 51-STACK-PINEADO.md.
- `next.config.ts`: `agentRules: false` — Next 16 auto-genera un bloque de reglas dentro de AGENTS.md al correr `next dev`/`build`; como AGENTS.md de este proyecto es el archivo de reglas del SO, se desactivó esa función para que no lo modifique.
- Auth: Supabase Auth, passwordless (magic link) — sin fricción para audiencia no técnica y escéptica. (Aún no instalado — se conecta en Sesión 6.)
- Modelo de datos (borrador, a migrar a Supabase en Sesión 6): `usuarios`, `checkins_diarios` (estado tranquilo/alerta + fecha, sin nota libre — se simplificó: el "tip" es contenido del sistema, no un campo del usuario), `metas` (tipo, modo monto/hábito, objetivo, actual) — todas con RLS por `(select auth.uid())`. La racha NO es una tabla propia: se DERIVA de `checkins_diarios` contando días consecutivos hacia atrás (ver `calcularRacha` en `lib/app.ts`) — más simple y sin riesgo de desincronizarse; mantener esta decisión al diseñar el esquema real.
- Sesión 5 implementó esto en local (localStorage, `lib/app.ts`) como prototipo de UX — la migración 1:1 a Supabase queda para Sesión 6.
- Features del MVP (del usuario): (1) check-in diario emoción/dinero, (2) 1 meta activa de ahorro/deuda/hábito con registro manual, (3) racha/progreso visual, (4) tip/reflexión corta diaria. Fuera del MVP: conexión bancaria, metas múltiples simultáneas, comunidad/social, gamificación compleja.
- Idioma UI: español LATAM neutro, mono-idioma.
- Kit de landing: `plantillas-codigo/landing/` copiado a `components/landing/` sin modificar los `.tsx` — solo se tematizó `tokens.css` (Nunito, azul-lila `#5468D4`, verde `#2E9E6B`, crema `#FAF6EF`, radios 22/16). Copy marcado en `docs/copy/landing.md`.

## Nombre — CONFIRMADO
- Nombre definitivo: **Respira**. Confirmado por el usuario el 2026-09-17.
- Pendiente (acción del usuario, no bloqueante): verificar disponibilidad oficial en SIC (Colombia) / IMPI (México) antes de comprar dominio o lanzar públicamente.

## Sesiones completadas ✅
- Sesión 1 — Validación, avatar, monetización, arquitectura y nombre — cerrada 2026-09-17.
- Sesión 2 — Identidad visual (FICHA-ARTE.md aprobada, dirección B "Respira en calma") — cerrada 2026-09-17.
- Sesión 3 — Página de ventas (10 secciones) — cerrada 2026-09-17. Nota: tras el cierre, el usuario pidió 5 ajustes (registro/emojis/colores/garantía) que reabrieron 7 pasadas de revisión; el veredicto final quedó NO LISTA por un techo estructural (ver Problemas conocidos) que el usuario decidió aceptar en vez de seguir corrigiendo.
- Sesión 4 — Onboarding, paywall y login — cerrada 2026-09-18. Paywall CERTIFICADO ✅ por el revisor-visual (37/40 · 20/20 · 19/20). Onboarding APROBADO POR LA USUARIA EN SUSTANCIA tras 16 pasadas (29/40 usabilidad, techo no bloqueante — ver Problemas conocidos) — la usuaria vio capturas reales del estado actual y decidió avanzar sin seguir iterando. Login construido como pantalla secundaria.
- Sesión 5 — App interna (Hoy, Semana, Tu meta, Cuenta) — cerrada 2026-09-18. "Hoy" hizo 2 rondas del revisor-visual (límite puesto por la usuaria); tras verlas, la usuaria eligió corregir los 5 pendientes concretos en vez de una 3ª ronda automática, y luego decidió avanzar. Menú inferior con relieve ("isla flotante") elegido entre 3 variantes.

## Sesión en progreso 🔧
- Ninguna — lista para arrancar Sesión 6.

## Próximas sesiones 📋
- Sesión 6: servicios externos (GitHub ya está, falta Supabase real, IA si aplica, Vercel, Resend, dominio, Hotmart) — ahí se reemplazan los placeholders del carrusel de la landing por screenshots reales de la app.

## Problemas conocidos ⚠️
- landing: veredicto del 2026-11-25 sigue NO LISTA (32/40·15/20·18/20, gate ≥36/40 Y ≥16/20) —
  mejoró de 29/40·16/20 tras corregir 4 de 5 defectos (nav de anclas, feedback de carga del CTA,
  salida "¿Ya tienes cuenta?", capturas por sección). La usuaria pidió PARAR las rondas de
  revisor-visual aquí ("ya no continúes con más vueltas... creo que ya es suficiente") —
  ACEPTADA POR DECISIÓN EXPLÍCITA. Quedan 3 pendientes reales si se retoma en el futuro: la
  metodología de captura cortó contenido real a mitad de animación en Solución/Problema/
  CtaFinal (no es un bug del código, es de cómo se tomó la foto) y el EcoAnillo del Hero sigue
  sin notarse en mobile real. **RESUELTO (2026-11-25, mismo día): el spinner del CTA ahora SÍ
  tiene timeout (7s) + mensaje de reintento** — pedido explícito de la usuaria tras ver el
  veredicto. `CtaButton` (components/landing/ui.tsx): si a los 7s sigue en la misma pantalla
  (red lenta/caída), se apaga el spinner, vuelve a quedar tocable y aparece "Tardó más de lo
  normal — revisa tu conexión y toca de nuevo." debajo del botón. Verificado con Playwright
  interceptando la navegación a /onboarding para que nunca resuelva (simula red muerta): el
  aviso aparece exactamente a los 7s, captura en `docs/revisiones/landing-cta-tardando-375.png`.
  tsc ✓ build ✓. Detalle completo en docs/revisiones/landing-veredicto.md. No re-abrir los
  otros 2 pendientes ni relanzar el revisor sin que la usuaria lo pida.
- planeador (Planeador Semanal, 5to ícono "Plan"): SIN veredicto "LISTA" del revisor-visual —
  4 rondas (27/40·12/20 → 33/40·13/20 → 30/40·15/20 → ronda 4 con fixes de contraste/identidad
  aplicados pero sin re-puntuar, el contenedor se reinició a mitad de esa pasada). La usuaria
  pidió parar ahí ("Ya déjala así y continúa") — ACEPTADA POR DECISIÓN EXPLÍCITA, mismo patrón
  que landing/onboarding de abajo. Detalle completo de las 4 rondas en
  docs/revisiones/planeador-veredicto.md. No re-abrir ni relanzar el revisor sin que la usuaria
  lo pida.
- onboarding: APROBADO POR LA USUARIA EN SUSTANCIA (ver "Puertas de etapa") tras 16 pasadas del revisor-visual. Quedan 5 pendientes conocidos, NO bloqueantes, aceptados así por la usuaria el 2026-09-18 (detalle completo en docs/revisiones/onboarding-veredicto.md, sección "Decisión de la usuaria"):
  1. RESUELTO (2026-11-04) — el botón "Salir sin guardar" no cambiaba a "Salir" cuando ya te comprometiste. Fix: mismo patrón que el punto 5, `labelSalir={comprometido ? 'Salir' : undefined}`. El paywall no cambió (pasa su propio label explícito). Ver nota en docs/revisiones/onboarding-veredicto.md.
  2. RESUELTO (2026-11-04) — las 2 pantallas del compromiso tenían casi la mitad de la pantalla vacía arriba del título. Causa: el bloque se centraba verticalmente en toda la altura disponible; al ser contenido corto, dejaba un hueco grande arriba y abajo. Fix: se quitó el centrado vertical y se ancló el contenido cerca del encabezado con aire razonable (48px) — el anillo decorativo de fondo llena la parte baja, así no queda vacía tampoco ahí. Ver nota completa en docs/revisiones/onboarding-veredicto.md.
  3. RESUELTO (2026-11-04) — sostener el botón para comprometerse era un punto sin retorno a las preguntas anteriores, y nada lo avisaba antes de soltar el dedo. Fix: micro-copy agregado bajo el HoldButton ("No podrás volver a las preguntas anteriores después de esto"). Ver nota en docs/revisiones/onboarding-veredicto.md.
  4. RESUELTO (2026-11-04) — la barra de progreso llegaba a 100% antes de completar el gesto de sostener. Fix: `progresoDePaso()` reserva el 100% para después del gesto (92% mientras tanto). Ver nota en docs/revisiones/onboarding-veredicto.md.
  5. RESUELTO (2026-11-04) — el botón "Seguir aquí" del aviso de salida, cuando ya te comprometiste, en realidad llevaba a la pantalla de planes pero el texto no lo decía. Fix: `ConfirmSalir` ahora acepta un `labelSeguir` opcional; en este caso dice "Seguir a mi plan". El paywall (que sí te deja en la misma pantalla) no cambió — sigue diciendo "Seguir aquí". Ver nota en docs/revisiones/onboarding-veredicto.md.
  **LOS 5 DEFECTOS CONOCIDOS DE ESTA PANTALLA QUEDAN RESUELTOS (2026-11-04).** No re-abrir esta pantalla ni relanzar el revisor sobre ella sin que la usuaria lo pida.
- veredicto paywall: CERTIFICADO ✅ — ver "Puertas de etapa". Ya no es un problema pendiente.
- veredicto pantalla-principal ("Hoy", app interna): APROBADO POR LA USUARIA (2026-09-18) tras 2 rondas del revisor-visual (32/40·12/20 → 27/40·14/20 — nunca alcanzó el gate ≥36/40, ≥16/20). Detalle completo en docs/revisiones/pantalla-principal-veredicto.md. Se corrigieron los 5 defectos concretos de la ronda 2 (aviso de guardado impreciso, tarjeta de reflexión sin tratamiento visual, hueco vacío bajo la meta, sin forma de cancelar al editar el día, tipografía fuera de la escala documentada) y la usuaria decidió avanzar a Sesión 6 sin pedir una 3ª ronda — no re-abrir esta pantalla ni relanzar el revisor sobre ella sin que la usuaria lo pida.
- veredicto landing PENDIENTE de certificación formal (7ª pasada del revisor-visual: usabilidad 31/40, craft 15/20 — gate exige ≥36/40 y ≥16/20; copy 19/20 sí pasa) — DECISIÓN FINAL DEL USUARIO (2026-09-17): se le presentó la disyuntiva completa (mantener "check-in diario" en Oferta + emojis a color en "¿Te suena?" vs. revertirlos para subir la nota) y respondió "dejar todo como está". Landing queda APROBADA POR EL USUARIO EN SUSTANCIA, la certificación formal queda PENDIENTE hasta la Sesión 5. Detalle de por qué el techo es estructural (para no repetir el análisis si se vuelve a tocar esta pantalla):
  - "Check-in diario" (excepción del usuario en Oferta) le cuesta a USABILIDAD ~2 puntos (heurística de lenguaje consistente).
  - Los emojis a color de "¿Te suena?" (excepción del usuario) le costaban a CRAFT el punto exacto que separaba 15/20 de 16/20 (el umbral) — ACTUALIZACIÓN (2026-11-04): la usuaria pidió explícitamente quitarlos → reemplazados por íconos SVG de línea (`IconChip`, igual al resto del kit). Ver nota completa más abajo.
  - Los placeholders de "la app por dentro" (Hero + carrusel, sin app real — Sesión 5 no empezada) le cuestan a USABILIDAD ~2-3 puntos más — esto no depende de esta pantalla, es scope de Sesión 5.
  - Aun revirtiendo las 2 excepciones, usabilidad solo llegaría a ~33/40 (sigue sin pasar) hasta que exista la app real — por eso no tiene sentido seguir iterando esta pantalla ahora.
  - NO re-abrir esta decisión ni volver a proponer revertir "check-in"/emojis sin que el usuario lo pida — ya se le explicó el costo exacto y eligió mantenerlos.
  - ACTUALIZACIÓN (2026-10-17): la usuaria pidió explícitamente revertir la excepción de "Check-in diario" → ahora dice "Registro diario" en ambas tarjetas de Oferta (y en `docs/copy/landing.md`). La nota de "~2 puntos de usabilidad" de la línea de arriba ya NO aplica a esa excepción puntual (sigue vigente solo para los emojis a color, que la usuaria no pidió tocar). No se ha relanzado el revisor-visual tras este cambio — pendiente, no bloqueante (la usuaria ya aprobó el cambio viéndolo en producción).
  - Anillo del Hero (18% de opacidad en código, confirmado): no se logró verificar visualmente en el PNG headless de este sandbox (posible limitación del renderer con z-index negativo bajo software rendering, no del valor en sí) — pendiente de re-verificar con navegador real si se vuelve a tocar esta pantalla. No bloqueante por sí solo. ACTUALIZACIÓN (2026-11-04): vuelto a capturar con Playwright en navegador real (Chromium) a 375px — el anillo SIGUE sin distinguirse con claridad en `docs/revisiones/vivo/landing-hero-2026-11-04.png`, detrás del mockup del teléfono. Confirma que NO era limitación del renderer — sigue siendo un pendiente real. La usuaria revisó este punto el 2026-11-04 y decidió NO tocarlo por ahora (solo pidió el fix de los emojis, ver abajo).
- carrusel "La app por dentro" y visual del Hero: AMBOS RESUELTOS (2026-09-21) — los 4 placeholders del carrusel y el placeholder dashed del Hero se reemplazaron por capturas reales de la app en `public/images/app-por-dentro/` (registro-diario.png = Hoy sin marcar, metas.png = Tu meta con el anillo, pantalla-principal.png = Hoy confirmado con racha [reusada en el Hero], reporte-semanal.png = Semana). Verificado en el navegador (docs/revisiones/vivo/landing-carrusel-app.png y landing-hero-visual.png). El Hero reutiliza el mismo marco de teléfono (`w-[250px] rounded-[30px] border-[5px]`) ya establecido en `AppPorDentro.tsx` en vez de inventar medidas nuevas — el linter mecánico de diseño lo marca como "fuera de escala" pero es un falso positivo conocido (esa escala rige espaciado, no las medidas fijas de un dispositivo ya aprobado).
- FICHA-MERCADO.md tiene varios campos "NO ENCONTRADO" — los precios/plazos que dio el usuario en el RESUMEN no traen fuente+fecha propia; se usan como punto de partida pero se marcan para verificación antes de fijar precio final en Hotmart.
- Garantía (footer/reembolsos): el piso legal dice "política de reembolso de Hotmart" SIN número de días porque Hotmart aún no está configurado (Sesión 6) — no prometer un plazo exacto hasta configurarlo.
- Garantía en 14 días (prueba en 7, 14>7 cumple la regla dura de 18-VENTA-HOTMART.md) — historial completo de la ida y vuelta 14→7→14 en FICHA-MERCADO.md §4.
- Páginas legales (privacidad/términos/reembolsos): son borrador funcional, les falta el nombre/razón social del responsable y el país de operación — ver "Pendientes del usuario". El email de soporte YA quedó confirmado y actualizado en todo el proyecto (footer, legales, Cuenta, avisos de Hotmart/Resend): `lina.rios@ikigaihumano.com` — el provisional `hola@respira.app` ya no está en uso en ningún archivo (confirmado 2026-10-18). No hay ningún número de celular/WhatsApp configurado en la app ni en la landing — solo correo.

## Pendientes del usuario (acciones que el usuario debe hacer)
- [ ] (no bloqueante) Verificar "Respira" en el registro oficial de marcas (SIC/IMPI) antes de comprar dominio.

## Datos del responsable (para las páginas legales — confirmados por el usuario 2026-09-17)
- Responsable: Lina Rios · País: Colombia · Correo de soporte/legal: lina.rios@ikigaihumano.com (provisional hasta que exista un dominio propio — cuando se compre el dominio, cambiar a un correo con ese dominio en las 3 páginas legales + FooterLegal).

## Notas para la próxima sesión
- El usuario ya trae el RESUMEN FINAL validado — no se debe re-investigar mercado desde cero, solo completar los huecos de fuente+fecha en FICHA-MERCADO.md cuando se fije el precio definitivo.
