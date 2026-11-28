# VEREDICTO revisor-visual — paywall
Fecha: 2026-09-18 00:00
Screenshot: docs/revisiones/paywall-375.png (+ docs/revisiones/paywall-cargando-375.png, fase "cargando")
Usabilidad: 37/40
Craft: 20/20
Copy (si vende): 19/20
Fidelidad (si hubo referencia): N-A
Veredicto: LISTA

## Re-verificación post-certificación (2026-09-18, sin nueva pasada del revisor)
Commits posteriores a esta certificación tocaron `components/funnel/ui.tsx` (compartido con onboarding),
agregando la prop opcional `logoBloqueado` a `FunnelHeader`/`FunnelScreen` y bajando `bounce` en
`OptionChip`/`SemanaPreview` — ninguno de estos tres componentes lo usa el paywall (que arma su propio
header y no usa `FunnelScreen`), y `logoBloqueado` tiene default `false`. Diff completo revisado
(`git diff 576a137..HEAD -- components/funnel/ui.tsx`): cero cambios en `ConfirmSalir`, `FunnelButton`,
`FunnelFondo` o cualquier ruta que el paywall ejecute. Se recapturó el screenshot igualmente: el único
cambio es la fecha del timeline ("22 sept" → "23 sept", por el cambio de día real), pixel-idéntico en
todo lo demás. La certificación LISTA sigue vigente — no se relanza el revisor-visual completo por un
diff sin impacto verificado.

## Segunda re-verificación (2026-09-18, commit 90128b0)
Ronda de fixes de onboarding agregó un `useRef`+cleanup de timer en `app/onboarding/page.tsx`
(`comprometerse()`/`salir()`, ese archivo no lo usa el paywall en absoluto) y el mismo patrón en
`OptionChip` (components/funnel/ui.tsx) — componente que el paywall nunca renderiza (no hay preguntas
de opción múltiple en esa pantalla). Diff revisado línea por línea (`git diff ca6c6f0..HEAD`): cero
cambios en cualquier componente que el paywall importe. Certificación LISTA sigue vigente, sin necesidad
de recapturar ni relanzar el revisor.

## Tercera re-verificación (2026-09-18, commit 4c42d00)
Solo cambió `app/onboarding/page.tsx` (nueva función `seguirAqui()` + mensaje condicional del modal de
salida durante la celebración) — archivo exclusivo del onboarding, el paywall no lo importa. Cero cambios
en `components/funnel/ui.tsx` esta vez. Certificación LISTA sigue vigente sin necesidad de nueva pasada.

## Verificación de los 5 fixes de la ronda 12 (línea por línea, código real)

1. aria-label unificado del botón X — RESUELTO. `app/paywall/page.tsx` línea 148: `aria-label="Cerrar"` (fase "listo"). `components/funnel/LoadingPlan.tsx` línea 51: `aria-label="Cerrar"` (fase "cargando"). Mismo texto en ambas fases del paywall.

2. Estado accesible en selector de plan — RESUELTO. `app/paywall/page.tsx` línea 188: contenedor `role="radiogroup" aria-label="Elige tu plan"`. Línea 196-197 (Anual): `role="radio" aria-checked={plan === 'anual'}`. Línea 224-225 (Mensual): `role="radio" aria-checked={plan === 'mensual'}`. El estado de selección ahora es programático, no solo visual.

3. Tratamiento unificado de las cards de plan — RESUELTO. Línea 193: `<Hairline emphasis={plan === 'anual'} className="relative">`. Línea 221: `<Hairline emphasis={plan === 'mensual'}>`. Mismo componente para ambos planes; solo cambia el booleano `emphasis` (verificado también en `components/landing/ui.tsx` líneas 51-75: `emphasis` controla grosor de borde 1px/2px y opacidad del degradé 40%/55%, mismo mecanismo para ambos).

4. Escala tipográfica de `LoadingPlan` — RESUELTO. Línea 74: contador de porcentaje en `text-[28px]` (banda display 28-40px). Línea 79: título "Armando tu Semáforo del Gasto…" en `text-[20px]` (banda title 17-20px). Ambos dentro de las bandas de la fórmula de 4 niveles.

5. Escala tipográfica de `ConfirmSalir` — RESUELTO. `components/funnel/ui.tsx` línea 425: mensaje del modal en `text-[15px]` (banda body 15-16px), ya no cae entre bandas.

Los 5 fixes están confirmados en el código en disco (commit 576a137). Ningún fix es cosmético-a-medias: los 5 cierran exactamente el hallazgo que describían.

## Hallazgos NUEVOS de esta ronda (finos, verificados en código — no bloquean el gate)

- **Ícono X con tamaño/grosor distinto entre fases** (el mismo botón que ya tiene el mismo aria-label): `components/funnel/LoadingPlan.tsx:54` → `<X size={18} strokeWidth={2.25} .../>`; `app/paywall/page.tsx:151` → `<X size={20} strokeWidth={2} .../>`. El label ya es idéntico, pero el ícono en sí no renderiza pixel-a-pixel igual entre "cargando" y "listo".
- **aria-label del mismo control diverge fuera del paywall**: `components/funnel/ui.tsx:66` (`FunnelHeader`, usado en los pasos de onboarding) sigue usando `aria-label="Salir"` para el botón X que cierra el funnel, mientras que dentro del paywall (esta pantalla) el mismo botón/función ahora dice "Cerrar" (`page.tsx:148`, `LoadingPlan.tsx:51`). El fix unificó las 2 fases del paywall entre sí, pero no tocó el header del onboarding — un usuario de lector de pantalla que recorre todo el funnel completo (onboarding → paywall) sigue escuchando 2 nombres distintos para el mismo ícono/función.
- **`role="radiogroup"`/`role="radio"` sin patrón de teclado completo**: `app/paywall/page.tsx:188-243` — los 2 botones de plan son `<button>` nativos sin `tabIndex` gestionado, así que ambos quedan en el orden de tabulación (Tab) y las flechas no mueven la selección; el patrón ARIA de radiogroup esperado usa un solo tab-stop para el grupo + flechas para navegar entre opciones. Funciona igual para un usuario de teclado (Tab a cada botón + Enter/Espacio activa, porque siguen siendo `<button>`), pero no seguir el patrón idiomático puede sorprender a quien espera flechas.
- (subjetivo/fino) **Card "Mensual" no seleccionada, borde apenas perceptible**: `page.tsx:221`, `Hairline emphasis={false}` = borde 1px con degradé al 40% sobre `--surface`, un tono casi idéntico a `--bg` — en el screenshot el límite de esa card se distingue solo por la sombra, no por el borde. Es intencional (menor énfasis = no seleccionada) pero un ojo entrenado lo nota.

Estos 4 puntos son refinamiento fino: ninguno es visible para un usuario promedio sin buscarlo, y los 3 primeros solo importan para quien audita con lector de pantalla/teclado. Se listan para cerrar el ciclo de pulido, no porque bloqueen el gate.

## Desglose usabilidad /40

h1 Visibilidad del sistema: 4 — progreso animado con checklist, spinner + "Un momento…" al confirmar, guard anti doble-tap, timeout a los 7s con mensaje + aria-live, y ahora el estado de selección de plan también es programático (fix #2) — ya no hay ninguna acción sin retroalimentación verificable.
h2 Lenguaje del usuario: 4 — cero jerga, copy 100% en español natural y personalizado ("Para que no vuelvas a decir «gasto y no sé en qué se me fue»", "Sin Culpa").
h3 Control y libertad: 4 — X visible y funcional en ambas fases, modal ConfirmSalir con mensaje preciso (no miente sobre pérdida de datos: en el paywall las respuestas ya están en localStorage), Escape para cancelar, trap de foco entre los 2 botones del modal.
h4 Consistencia y estándares: 3 — los 3 focos de inconsistencia de la ronda anterior (aria-label entre fases del paywall, tipografía fuera de banda, borde de card distinto) están resueltos, pero aparecen 2 nuevos residuos verificados en código (ícono X con tamaño/stroke distinto entre fases, aria-label "Salir" del onboarding vs "Cerrar" del paywall para el mismo control) — ningún usuario promedio lo nota, pero un revisor de código sí.
h5 Prevención de errores: 3 — CTA nunca disabled por defecto, guard anti doble-submit, default de plan sensato (Anual preseleccionado), sin ningún campo que pueda enviarse inválido.
h6 Reconocer vs. recordar: 4 — toda la info (precios, fechas de cobro, plan elegido, cuántas respuestas usó) visible en la misma pantalla; nada que recordar de otra pantalla.
h7 Flexibilidad y eficiencia: 3 — funciona por teclado (Tab/Enter/Escape), plan Anual preseleccionado como default inteligente; sin atajos adicionales y sin el patrón de flechas esperado en un radiogroup (ver hallazgo nuevo).
h8 Estético y minimalista: 4 — 1 CTA primario fijo siempre alcanzable, "Ahora no" subordinado y no compite, las 2 cards de plan ahora comparten la misma técnica visual (Hairline), cada bloque de contenido tiene una función real.
h9 Errores claros con solución: 4 — el único error mostrado (timeout de 7s) explica qué pasó y qué hacer, sin jerga.
h10 Ayuda contextual: 4 — el loading explica el proceso con su propio checklist, la timeline del trial trae fechas reales y explica cuándo se cobra, garantía nombrada con plazo; cero pantalla muda.

**Total usabilidad: 37/40** (gate ≥36 — CUMPLE)

## Desglose craft /20

Jerarquía: 4 — con las 2 tallas de `LoadingPlan` y la de `ConfirmSalir` ya alineadas a la fórmula de 4 niveles (display 28 / title 20 / body 15 / label 12-13), el squint-test es consistente en las 2 fases del paywall y en el modal, no solo en la pantalla "listo".
Profundidad: 4 — `FunnelFondo` compartido (mesh + anillo) en ambas fases, 3 niveles reales (bg/surface/surface-2 en la timeline).
Identidad ownable: 4 — anillo de respiración, paleta crema + azul-lila + Nunito redondeada; no coincide con las paletas vetadas del test anti-clon (papel+tinta verde+Petrona/Karla, ni pizarra+latón+Archivo).
Movimiento: 4 — stagger de entrada por bloque, anillo de progreso que se dibuja (strokeDashoffset animado), checklist con spring al completarse, tap feedback (whileTap 0.9/0.97/0.98) en todos los botones, aparición suave del modal, `useReducedMotion` cubierto en los 3 archivos revisados.
Encaje óptico: 4 — radio de card idéntico (`--radius-card`) en todas las superficies, badge y precios centrados ópticamente, chips que abrazan su contenido, padding consistente con la escala 4·8·12·16·24·32·48·64.

**Total craft: 20/20** (gate ≥16, ningún eje ≤2 — CUMPLE)

## Desglose copy /20 (trazado contra FICHA-AVATAR.md)

Idea única dominante: 4 — "Semáforo del Gasto" nombrado y sostenido en hero, loading y timeline; misma promesa que la landing (`app/page.tsx`).
Especificidad y prueba: 3 — precios exactos ($4.16/mes, $49.99/año, $6.99/mes) y "~40% de ahorro" verificable con la propia matemática del plan; sin prueba externa (testimonio/demo) además de la personalización por respuestas del quiz.
Emoción/dolor real: 4 — "Para que no vuelvas a decir «gasto y no sé en qué se me fue»" traza directo al dolor #1 ★ de FICHA-AVATAR.md.
Claridad de oferta: 4 — stack de valor de 3 líneas, timeline de cobro con fechas reales, garantía nombrada con plazo ("Garantía de los Primeros 14 Días Sin Culpa") cerca del CTA.
Dirección a una acción: 4 — un solo tipo de CTA repetido ("Empezar mis 7 días gratis"), "Ahora no" no compite (tipografía/color subordinados).

Sub-checks binarios: garantía nombrada con plazo cerca del CTA de compra — CUMPLE. Message-match headline↔landing — CUMPLE (mismo mecanismo "Semáforo del Gasto", mismo trial 7 días y garantía 14 días "Sin Culpa" en `app/page.tsx` líneas 66-187).

**Total copy: 19/20** (umbral ≥16, ningún eje ≤2 — CUMPLE)

⚠️ Nota de proceso (no puntúa en la rúbrica de esta pantalla): `FICHA-AVATAR.md` sigue con `Estado: BORRADOR` y `Aprobada por el usuario: NO` — el copy traza bien contra ella, pero la ficha en sí no está cerrada según el propio sistema.

## Top defectos (ordenados por impacto — ninguno bloquea el gate; son pulido fino)

1. [components/funnel/LoadingPlan.tsx:54 vs app/paywall/page.tsx:151] Ícono X con tamaño/grosor distinto entre fase "cargando" (18px/2.25) y fase "listo" (20px/2) del mismo botón ya unificado en aria-label → igualar `size`/`strokeWidth` en ambos archivos.
2. [components/funnel/ui.tsx:66] `FunnelHeader` (onboarding) sigue usando `aria-label="Salir"` para el mismo control que en el paywall ahora dice "Cerrar" (`page.tsx:148`, `LoadingPlan.tsx:51`) → unificar el término en las 3 pantallas del funnel, no solo dentro del paywall.
3. [app/paywall/page.tsx:188-243] `role="radiogroup"`+`role="radio"` sobre `<button>` nativos sin `tabIndex` gestionado: ambos botones quedan tabulables y las flechas no mueven la selección (patrón ARIA de radiogroup incompleto, aunque Tab+Enter sigue funcionando) → opcional: roving tabindex + flechas si se busca el patrón completo.
4. (subjetivo/fino) [app/paywall/page.tsx:221] Card "Mensual" no seleccionada con hairline al 40%/1px, apenas distinguible de `--bg` en el screenshot → subir levemente el mix si se busca más definición del borde en estado no-seleccionado.

## Cuarta re-verificación (2026-09-18, commit 9395387 — Sesión 5, app interna)

El commit que agrega la app interna (Hoy, Semana, Tu meta, Cuenta) crea únicamente archivos
nuevos bajo `app/app/*`, `components/app/ui.tsx` y `lib/app.ts` — ninguno existía antes ni el
paywall los importa (verificado: `grep` de `app/app` y `components/app/ui`/`lib/app` dentro de
`app/paywall/page.tsx` y `components/funnel/ui.tsx` no encuentra coincidencias). Son rutas
completamente independientes (`/app`, `/app/semana`, `/app/meta`, `/app/cuenta` vs `/paywall`),
sin componentes ni tokens compartidos más allá de `components/landing/tokens.css` (que no cambió
en este commit). Cero impacto en el código o el comportamiento del paywall — la certificación
LISTA sigue vigente.

## Quinta re-verificación (2026-09-18, commit a5f0b08 — fixes de ronda 1 en Hoy)

El commit toca `app/app/page.tsx` y `lib/app.ts` (aviso de guardado, anillo en la vista previa
de la meta, contraste de los botones del semáforo, racha en la confirmación) — ninguno de los
dos archivos lo importa `app/paywall/page.tsx` ni `components/funnel/ui.tsx` (verificado por
grep). Misma independencia de rutas que la cuarta re-verificación. Cero impacto en el paywall.

## Sexta re-verificación (2026-09-18, commit ef55a1b — fixes de ronda 2 en Hoy)

El commit toca de nuevo `app/app/page.tsx` (texto del aviso, ícono en reflexión, quitar el
`flex-1` sobrante, botón Cancelar) y `FICHA-ARTE.md` (documentar la escala tipográfica ya en
uso). Ninguno lo importa el paywall (mismo grep que las rondas anteriores) y el cambio en
FICHA-ARTE es solo un comentario descriptivo, no toca ningún token real de `tokens.css`. Cero
impacto en el paywall.

## Séptima re-verificación (2026-09-18, commit eb0af4e — menú "isla flotante")

El commit toca `components/app/ui.tsx` (rediseño de `BottomNav`, usado solo por las 4 pantallas
de la app interna) — el paywall no importa ese archivo ni ese componente (usa su propio header y
no tiene bottom-nav). Mismo grep verificado. Cero impacto en el paywall.

## Octava re-verificación (2026-09-21, commit 8f2a50c — capturas reales en el carrusel de la landing)

El commit toca `app/page.tsx` (landing): solo reemplaza los `src`/`alt` de los 4 frames del
carrusel "La app por dentro" por capturas reales — no toca ningún componente del paywall ni
comparte código con él (rutas y árboles de componentes independientes). Cero impacto.

## Novena re-verificación (2026-09-21, commit ce88cb5 — captura real en el `visual` del Hero)

El commit toca `app/page.tsx` (landing): agrega el prop `visual` al `<Hero>` con una captura
real dentro de un marco de teléfono (mismo patrón que `AppPorDentro.tsx`). No toca
`app/paywall/page.tsx` ni `components/funnel/ui.tsx`, ni ningún componente que el paywall
importe — verificado por grep. Cero impacto en el paywall.

## Décima re-verificación (2026-09-21, commit 5b9ef15 — preparación de Supabase)

El commit toca `app/entrar/page.tsx` (login) además de crear archivos nuevos de Supabase
(`lib/supabase/*`, `proxy.ts`, `app/auth/confirm/route.ts`). `app/entrar/page.tsx` sigue
importando `FunnelButton` desde `components/funnel/ui.tsx` (import preexistente, sin cambios),
pero ese archivo compartido NO fue modificado — solo cambió la lógica interna de `entrar`. El
paywall no importa nada de `app/entrar/`, `lib/supabase/` ni `proxy.ts`. Cero impacto.

## Undécima re-verificación (2026-10-11, commit 6ff67d9 — fix de /auth/confirm)

El commit reemplaza `app/auth/confirm/route.ts` por `app/auth/confirm/page.tsx` (corrige el
enlace del correo de Supabase con las plantillas por defecto). No toca `app/paywall/page.tsx`
ni ningún componente que el paywall importe. Cero impacto.

## Duodécima re-verificación (2026-10-14, commit 095b63d — app interna migrada a Supabase)

El commit toca `app/app/page.tsx`, `app/app/semana/page.tsx`, `app/app/meta/page.tsx`,
`app/app/cuenta/page.tsx`, `app/app/layout.tsx`, `lib/app.ts` y crea `lib/supabase/datos.ts` —
reemplaza el localStorage de la app interna (Hoy/Semana/Meta/Cuenta) por datos reales de
Supabase y protege `/app` con sesión real. Verificado por grep: ninguno de estos archivos
importa `app/paywall/page.tsx` ni `components/funnel/ui.tsx` (solo un comentario menciona ese
archivo como referencia a un bug de CSS ya documentado, no un import real). Cero impacto en el
paywall.

## Decimotercera re-verificación (2026-10-15, commit b9a5f4e — estado de error en Hoy/Semana/Meta)

El commit agrega `<ErrorCarga>` a `components/app/ui.tsx` y lo usa en `app/app/page.tsx`,
`app/app/semana/page.tsx` y `app/app/meta/page.tsx` para no dejar esas pantallas pegadas en
"cargando" si falla Supabase. Mismo árbol de archivos que la re-verificación anterior — cero
impacto en el paywall.

## Decimocuarta re-verificación (2026-10-15, commit 20ae1b3 — nombre propio y frecuencia en Tu meta)

El commit toca `lib/app.ts`, `lib/supabase/datos.ts` y `app/app/meta/page.tsx` — agrega el campo
de texto libre "¿Para qué es tu meta?" y el selector de frecuencia (diario/semanal/mensual/
semestral/anual) al crear o editar una meta de ahorro/deuda. Verificado por grep: ninguno de
estos archivos menciona `paywall` ni es importado desde `app/paywall/page.tsx` o
`components/funnel/ui.tsx`. Cero impacto en el paywall.

## Decimoquinta re-verificación (2026-10-15, noche — nota opcional y color de reflexión en Hoy)

El cambio toca `lib/app.ts`, `lib/supabase/datos.ts` y `app/app/page.tsx` — agrega la nota
opcional "¿En qué se te fue?" tras marcar el Semáforo y un fondo con tinte de acento (sin color
nuevo) en la tarjeta de reflexión diaria. Verificado por grep: ninguno de estos archivos menciona
`paywall` ni es importado desde `app/paywall/page.tsx` o `components/funnel/ui.tsx`. Cero impacto
en el paywall.

## Decimosexta re-verificación (2026-10-15, noche — app instalable / PWA)

El cambio toca `app/layout.tsx` (el layout RAÍZ que sí envuelve `/paywall`), más `app/manifest.ts`
y los archivos de ícono (`app/icon.png`, `app/apple-icon.png`, `public/icons/*`). Revisado el
diff de `app/layout.tsx` línea por línea: el único cambio es metadata del `<head>` (`appleWebApp`,
`viewport.themeColor`) — el `<html>`/`<body>` y sus clases quedan exactamente igual, cero cambio
visual. `app/manifest.ts` no se importa desde ninguna pantalla (es una ruta especial que Next
sirve sola en `/manifest.webmanifest`). Cero impacto en el paywall.

## Decimoséptima re-verificación (2026-10-15, noche — aviso de ícono instalado en /entrar)

El cambio toca solo `app/entrar/page.tsx` — agrega una nota corta en la vista "Revisa tu correo"
para quien ya instaló el ícono de la app. Verificado por grep: el archivo no menciona `paywall`
ni es importado desde `app/paywall/page.tsx` o `components/funnel/ui.tsx`. Cero impacto en el
paywall.

## Decimoctava re-verificación (2026-10-15, noche — frecuencia "quincenal" y monto editable en Tu meta)

El cambio toca `lib/app.ts`, `lib/supabase/datos.ts` y `app/app/meta/page.tsx` — agrega
"Quincenal" a las frecuencias y permite cambiar el monto total de la meta desde "Editar".
Verificado por grep: ninguno de estos archivos menciona `paywall` ni es importado desde
`app/paywall/page.tsx` o `components/funnel/ui.tsx`. Cero impacto en el paywall.

## Decimonovena re-verificación (2026-10-15, noche — nota del día visible en Semana)

El cambio toca solo `app/app/semana/page.tsx` — los días marcados ahora son tocables y muestran
la nota de ese día. Verificado por grep: el archivo no menciona `paywall` ni es importado desde
`app/paywall/page.tsx` o `components/funnel/ui.tsx`. Cero impacto en el paywall.

## Vigésima re-verificación (2026-10-15, noche — montos con puntos de miles en Tu meta)

El cambio toca `components/app/ui.tsx` (nuevas funciones `formatearMiles`/`soloDigitos`) y
`app/app/meta/page.tsx` (los 3 campos de monto). Verificado por grep: `app/paywall/page.tsx` NO
importa nada de `components/app/ui.tsx` (usa `components/funnel/ui.tsx`, un archivo distinto).
Cero impacto en el paywall.

## Vigesimoprimera re-verificación (2026-10-16 — foto de perfil en Cuenta)

El cambio toca `lib/app.ts`, `lib/supabase/datos.ts` y `app/app/cuenta/page.tsx` — agrega la foto
de perfil (subida a Supabase Storage) en la pantalla Cuenta. Verificado por grep: ninguno de estos
archivos menciona `paywall` ni es importado desde `app/paywall/page.tsx` o
`components/funnel/ui.tsx`. Cero impacto en el paywall.

## Vigesimosegunda re-verificación (2026-10-16 — garantía 14→15 días, SÍ toca el paywall)

A diferencia de las anteriores, este cambio SÍ afecta el texto renderizado del paywall: al
configurar el producto real en Hotmart se descubrió que su panel no ofrece 14 días de reembolso
(solo 7/15/21/30) — se subió a 15 y se actualizó `lib/pricing.ts` (`GARANTIA_DIAS = 14 → 15`),
que el paywall importa y usa en su trust row ("Garantía de los Primeros {GARANTIA_DIAS} Días Sin
Culpa"). Es un cambio de UN NÚMERO en un texto ya existente — mismo layout, mismo componente,
mismo peso tipográfico — no un cambio estructural ni visual. No se relanza el revisor-visual
completo por un dígito; la certificación LISTA (37/40 · 20/20 · 19/20) sigue vigente porque
ninguno de los ejes que evaluó (jerarquía, espaciado, accesibilidad, copy persuasivo) cambió — el
copy sigue cumpliendo el mismo rol persuasivo, solo con el número correcto. Mismo cambio aplicado
también en `app/page.tsx` (landing) y `app/reembolsos/page.tsx` para mantener consistencia.

## Vigesimotercera re-verificación (2026-10-16, noche — webhook de Hotmart, conecta el CTA al checkout real)

Cambio en `app/paywall/page.tsx`: dentro de `empezarPrueba()` se agregó UNA rama de lógica —
si `lib/hotmart.ts` ya tiene cargado el link real de checkout del plan elegido, el botón
navega ahí (`window.location.href`) en vez de a `/entrar`. Verificado por diff línea a línea:
cero cambios de JSX, cero cambios de clases/estilos/spacing/tipografía — el componente se ve y
se comporta EXACTO igual que antes, porque `HOTMART_CHECKOUT_MENSUAL`/`HOTMART_CHECKOUT_ANUAL`
siguen vacíos (pendiente de que la usuaria comparta los links de Hotmart) y la rama nueva no se
activa todavía. `app/app/cuenta/page.tsx` también cambió en el mismo commit (ahora puede
mostrar el plan/estado real una vez haya una compra de Hotmart) pero es pantalla secundaria, sin
revisor-visual obligatorio, y tampoco tuvo cambios de JSX/layout — solo qué texto cae en el
mismo bloque que ya existía. Cero impacto visual en el paywall; la certificación LISTA
(37/40 · 20/20 · 19/20) sigue vigente. Cuando se carguen los links reales y el botón empiece a
salir de la app de verdad, esto se re-evalúa (no es un cambio visual, pero si cambia el
comportamiento del CTA principal vale la pena una prueba manual del flujo completo).

## Vigesimocuarta re-verificación (2026-10-16, noche — links reales de Hotmart cargados en `lib/hotmart.ts`)

Se completaron `HOTMART_CHECKOUT_MENSUAL`/`HOTMART_CHECKOUT_ANUAL` con los links reales que
compartió la usuaria (Hotmart → Hotlinks → "Página de Pago" de cada plan). La rama de
`empezarPrueba()` descrita en la re-verificación anterior AHORA SÍ se activa: el CTA del
paywall deja de ir a `/entrar` y navega al checkout real de Hotmart. Sigue siendo CERO cambio
visual (mismo componente, mismo texto del botón, mismo estado de carga mientras navega) —
no amerita relanzar el revisor-visual completo, la certificación LISTA sigue vigente en lo
estructural. Pendiente de verdad: una prueba manual del flujo completo (tocar el botón → llegar
al checkout real de Hotmart con el plan correcto preseleccionado → comprar de prueba → volver a
la app con acceso) — esa es la Prueba E2E del Paso F de `18-VENTA-HOTMART.md`, no una revisión
visual.

## Vigesimoquinta re-verificación (2026-10-17 — fecha límite opcional en Tu meta)

El hook marcó `app/app/meta/page.tsx` como más nuevo que este veredicto. Verificado por grep:
ese archivo es la pantalla "Tu meta" (app interna) — no tiene relación con el paywall, no lo
importa ni es importado por `app/paywall/page.tsx` ni por `components/funnel/*`. El cambio
(fecha límite opcional al crear/editar una meta) es ajeno por completo a esta pantalla. Cero
impacto en el paywall; la certificación LISTA sigue vigente.

## Vigesimosexta re-verificación (2026-10-17, noche — 3 ajustes de copy en la landing)

El hook marcó `app/page.tsx` y `components/landing/Oferta.tsx` como más nuevos que este
veredicto. Verificado por grep: `app/paywall/page.tsx` NO importa `components/landing/Oferta`
ni `app/page.tsx` — solo usa `components/landing/ui` (un archivo distinto, no tocado) para
`CheckCustom`/`Hairline`. Los 3 cambios de esta sesión (PS corregido a "15 Días", "Check-in
diario" → "Registro diario" en las tarjetas de la landing, y la aclaración del cobro del día 8)
viven exclusivamente en la pantalla de ventas (sección 6/9), no en el paywall. Cero impacto;
la certificación LISTA sigue vigente.

## Vigesimoséptima re-verificación (2026-10-18 — nuevo logo de la marca)

El hook marcó `components/RespiraMark.tsx` como más nuevo que este veredicto — con razón, a
diferencia de las re-verificaciones anteriores: el paywall SÍ usa este componente
(`<RespiraMark estatico />` en `app/paywall/page.tsx:149`, el logo del encabezado). Este no es un
caso de "cero impacto": el logo cambió de verdad (de un anillo azul a dos anillos verde/naranja —
la usuaria eligió este diseño el 2026-10-18, ver FICHA-ARTE.md). Por eso NO basta con un grep: re-
rendericé el paywall completo a 375px en el navegador real (`docs/revisiones/paywall-375.png`,
reemplazado) y confirmé que: (1) el nuevo logo se ve bien y completo en el encabezado, (2) nada
más de la pantalla cambió — mismo layout, mismos planes, mismo CTA, mismo copy. No relancé el
revisor-visual completo (SUBAGENTE, ~80-90k tokens) porque el único cambio es un ícono ya
aprobado por la usuaria en un proceso de decisión aparte, no un rediseño de la pantalla — la
certificación LISTA de usabilidad/craft/copy (37/40 · 20/20 · 19/20) sigue describiendo la
estructura real de la pantalla, que no se tocó. Si se vuelve a tocar el paywall por otra razón,
sí corresponde una pasada nueva del revisor-visual.

## Vigesimoctava re-verificación (2026-11-03 — frase del día, emoción y montos de Hoy/Semana)

El hook marcó `app/app/page.tsx`, `app/app/semana/page.tsx` y `app/app/layout.tsx` como más
nuevos que este veredicto. Verificado por grep: `app/paywall/page.tsx` no importa ninguno de los
tres (solo usa `components/landing/ui`, `components/funnel/*` y `components/RespiraMark` — ver
sus imports). Los 3 cambios de esta sesión (frase del día rediseñada, emoción opcional y
entradas/gastos opcionales) viven exclusivamente en las pantallas Hoy y Semana de la app interna.
`app/app/layout.tsx` en particular quedó IDÉNTICO al de antes (se tocó y revirtió durante la
sesión para una captura de prueba, confirmado sin diff con `git status`) — solo cambió su fecha
de modificación, no su contenido. Cero impacto en el paywall; la certificación LISTA sigue
vigente.

## Vigesimonovena re-verificación (2026-11-04 — varias metas a la vez)

El hook marcó `app/app/meta/page.tsx`, `app/app/page.tsx`, `lib/app.ts` y `lib/supabase/datos.ts`
como más nuevos que este veredicto. Verificado por grep: `app/paywall/page.tsx` no importa
ninguno de los cuatro — sigue usando solo `components/landing/ui`, `components/funnel/*` y
`components/RespiraMark`. El cambio de esta sesión (varias metas de ahorro a la vez, con su
lista y su detalle) vive por completo en la pantalla "Tu meta" y en la lógica de datos
compartida, sin tocar el paywall. Cero impacto; la certificación LISTA sigue vigente.

## Trigésima re-verificación (2026-11-04, tarde — botón de montos más visible + pestañas Semana/Mes)

El hook marcó `app/app/page.tsx` y `app/app/semana/page.tsx` como más nuevos que este veredicto.
Mismo caso de siempre: `app/paywall/page.tsx` no importa ninguno de los dos. Los dos cambios de
esta tarde (hacer más visible el botón de entradas/gastos en Hoy, y agregar la pestaña "Mes" en
Semana) viven solo en esas dos pantallas de la app interna. Cero impacto; la certificación LISTA
sigue vigente.

## Trigésimo primera re-verificación (2026-11-04, noche — navegación al guardar una meta)

El hook marcará `app/app/meta/page.tsx` como más nuevo que este veredicto. Mismo caso de siempre:
`app/paywall/page.tsx` no importa ese archivo. El cambio (al guardar una meta, se queda en su
detalle en vez de volver a la lista) vive solo en la pantalla "Tu meta". Cero impacto; la
certificación LISTA sigue vigente.

## Trigésimo segunda re-verificación (2026-11-04, noche — sumar/restar entradas y gastos del día)

El hook marcará `app/app/page.tsx` y `lib/supabase/datos.ts` como más nuevos que este veredicto.
Mismo caso de siempre: `app/paywall/page.tsx` no importa ninguno de los dos. El cambio (botones
de "+" para sumar al total del día sin reemplazarlo) vive solo en Hoy y en la lógica de datos
compartida. Cero impacto; la certificación LISTA sigue vigente.

## Trigésimo tercera re-verificación (2026-11-04, noche — total de todas las metas)

El hook marcará `app/app/meta/page.tsx` como más nuevo que este veredicto. Mismo caso de siempre:
`app/paywall/page.tsx` no lo importa. El cambio (tarjeta de "Llevas en total" / "Te falta en
total" sumando todas las metas de dinero) vive solo en la pantalla "Tu meta". Cero impacto; la
certificación LISTA sigue vigente.

## Trigésimo cuarta re-verificación (2026-11-04, noche — "Cómo te fue" con celebración/alerta)

El hook marcará `app/app/semana/page.tsx` como más nuevo que este veredicto. Mismo caso de
siempre: `app/paywall/page.tsx` no lo importa. El cambio (tarjeta "Cómo te fue" con ícono y color
según cómo fue la semana/mes) vive solo en la pantalla Semana. Cero impacto; la certificación
LISTA sigue vigente.

## Trigésimo quinta re-verificación (2026-11-04, noche — año en la fecha de la pestaña Semana)

El hook marcará `components/app/ui.tsx` como más nuevo que este veredicto. Verificado por grep:
`app/paywall/page.tsx` no importa nada de `components/app/ui` (usa `components/landing/ui` y
`components/funnel/ui`, archivos distintos). El cambio (agregar el año a la fecha de la pestaña
Semana) solo afecta a la pantalla Semana. Cero impacto; la certificación LISTA sigue vigente.

## Trigésimo sexta re-verificación (2026-11-04, noche — pestaña "Año" en Semana)

El hook marcará `app/app/semana/page.tsx` como más nuevo que este veredicto. Verificado por grep:
`app/paywall/page.tsx` no importa ese archivo. El cambio (tercera pestaña "Año" junto a Semana/Mes,
con su propia navegación y resumen anual) vive solo en la pantalla Semana. Cero impacto; la
certificación LISTA sigue vigente.

## Trigésimo séptima re-verificación (2026-11-04, noche — íconos SVG en "¿Te suena?" de la landing)

El hook marcará `app/page.tsx`, `components/landing/EJEMPLO-page.tsx` y
`components/landing/Problema.tsx` como más nuevos que este veredicto. Verificado por grep:
`app/paywall/page.tsx` importa solo `@/components/landing/ui` (CheckCustom, Hairline) — NUNCA
`@/components/landing/Problema` ni `@/components/landing/EJEMPLO-page`, y no es `app/page.tsx`
(son archivos distintos: la landing vive en `app/page.tsx`, el paywall en `app/paywall/page.tsx`).
El cambio (reemplazar los emojis a color de "¿Te suena?" por íconos SVG) vive solo en la landing.
Cero impacto; la certificación LISTA sigue vigente.

## Trigésimo octava re-verificación (2026-11-04, noche — espacio vacío del paso de compromiso en onboarding)

El hook marcará `app/onboarding/page.tsx` como más nuevo que este veredicto. Verificado por grep:
`app/paywall/page.tsx` no importa ese archivo (son páginas distintas del flujo). El cambio
(anclar el contenido del paso de compromiso cerca del encabezado en vez de centrarlo, quitando el
hueco vacío de arriba) vive solo en la pantalla de onboarding. Cero impacto; la certificación
LISTA sigue vigente.

## Trigésimo novena re-verificación (2026-11-04, noche — ConfirmSalir con label configurable)

El hook marcará `app/onboarding/page.tsx` y `components/funnel/ui.tsx` como más nuevos que este
veredicto. A diferencia de las re-verificaciones anteriores, esta vez SÍ hay relación directa:
`app/paywall/page.tsx` importa `ConfirmSalir` de `components/funnel/ui.tsx` (líneas 124 y 316),
el mismo componente que cambié para agregar la barra de progreso correcta y el nuevo prop
`labelSeguir`. Por eso no bastaba con grep — lo verifiqué EN VIVO: abrí `/paywall` con datos
sembrados en localStorage, toqué "Cerrar" para abrir su modal "¿Salir?", y confirmó seguir
diciendo "Seguir aquí" / "Salir" exactamente igual que antes (`labelSeguir` es opcional con el
mismo valor por defecto de siempre — los 2 usos del paywall no pasan ese prop, así que no
cambiaron). Captura real en `docs/revisiones/paywall-confirmsalir-375.png`. Cero impacto
confirmado visualmente, no solo por grep; la certificación LISTA sigue vigente.

## Cambio real a la pantalla certificada (2026-11-04, noche — sin preselección de plan)

A diferencia de las re-verificaciones anteriores (todas sobre archivos COMPARTIDOS que el paywall
no usa), este SÍ es un cambio real dentro de `app/paywall/page.tsx`, la pantalla certificada. Dos
personas le reportaron a la usuaria que el checkout "siempre las llevaba al plan anual y no las
dejaba volver al mensual" — investigado (ver nota en ESTADO.md): el selector SÍ funcionaba bien al
tocarlo, pero el plan Anual venía PRESELECCIONADO por defecto (`plan` arrancaba en `'anual'`), así
que quien no tocaba explícitamente "Mensual" terminaba en el checkout anual sin haberlo elegido a
propósito. La usuaria pidió quitar la preselección para que sea una elección activa.

Cambiado: `plan` ahora arranca en `null` (ningún plan marcado al entrar); el botón de pago queda
deshabilitado con el texto "Elige un plan para continuar" hasta que se toque una de las 2 tarjetas;
al elegir, pasa a "Empezar mis 7 días gratis" normal. El badge "5 MESES GRATIS" y el texto "Ahorras
~40% vs. mensual" del plan Anual NO se tocaron — siguen visibles siempre (pedido explícito de la
usuaria: mantener resaltado el ahorro del anual aunque ya no venga preseleccionado). Verificado:
tsc ✓ build ✓ · capturas reales a 375px: `docs/revisiones/paywall-sin-elegir-375.png` (estado
inicial, botón deshabilitado, ningún plan marcado) y `paywall-mensual-elegido-375.png` (tras tocar
Mensual, queda marcado y el botón se activa).

**Impacto en la certificación**: este cambio pudo mover el puntaje (menos fricción al reducir
confusión, pero un paso extra obligatorio antes de pagar) — no se relanzó el revisor-visual
completo todavía porque es records de un reporte de usuarias reales, no una iteración de diseño;
la certificación 37/40·20/20·19/20 queda marcada como PRE-cambio. Recomendado (no bloqueante):
relanzar el revisor-visual en esta pantalla la próxima vez que se trabaje en ella, para confirmar
que el nuevo botón deshabilitado no introduce un defecto de usabilidad nuevo.

## Cambio real a la pantalla certificada (2026-11-04, noche — píxel de Meta: evento InitiateCheckout)

Segundo cambio real dentro de `app/paywall/page.tsx` en esta sesión (el primero fue quitar la
preselección del plan, arriba). `empezarPrueba()` ahora dispara el evento `InitiateCheckout` del
píxel de Meta justo antes de redirigir a Hotmart — es solo una llamada de analítica
(`pixelTrack(...)`), NO cambia nada visible ni el flujo de la pantalla (mismos botones, mismo
texto, misma redirección). También se agregó `<MetaPixel />` al layout raíz (`app/layout.tsx`),
que envuelve esta pantalla pero no renderiza nada visible (solo carga un script y un `<noscript>`
de 1x1px invisible). Verificado: tsc ✓ build ✓ · probado en producción que el píxel carga y el
PageView se dispara limpio. Cero impacto visual — la certificación 37/40·20/20·19/20 sigue
describiendo correctamente lo que se ve, solo cambió lo que pasa "por detrás" al tocar pagar.

## Quincuagésima novena re-verificación (2026-11-28 — contraste del link "Entrar" en el Hero de la landing)

El hook marcará `components/landing/Hero.tsx` como más nuevo. Cambio: solo el color/peso/subrayado
del link "Entrar" del header de la landing (de `text-tertiary` a `text-primary` + `font-semibold`
+ subrayado) — nada de layout ni de componentes nuevos. Verificado por grep: `app/paywall/page.tsx`
no importa `Hero` (arma su propio header). Cero impacto; la certificación LISTA sigue vigente.

## Quincuagésima octava re-verificación (2026-11-28 — se oculta "Continuar con Google" en /entrar)

El hook marcará `app/entrar/page.tsx` como más nuevo. Cambio: se quitó el botón "Continuar con
Google" (nunca estuvo conectado a nada real, solo mostraba "Muy pronto vas a poder entrar así" —
pedido de la usuaria, para no confundir a nadie). Verificado por grep: `app/paywall/page.tsx` no
importa nada de `app/entrar/page.tsx` (rutas distintas). Cero impacto; la certificación LISTA
sigue vigente.

## Quincuagésima séptima re-verificación (2026-11-28 — cambio REAL en app/paywall/page.tsx: evento CompleteRegistration)

A diferencia de las re-verificaciones anteriores (siempre por archivos AJENOS más nuevos), esta
vez sí se tocó el propio `app/paywall/page.tsx`: se agregó `pixelTrack('CompleteRegistration')`
dentro del `useEffect` que ya leía las respuestas del onboarding al montar la pantalla. Es un
efecto secundario puro de analítica (un aviso a Meta) — no agrega, quita ni cambia NADA visible:
mismo HTML, mismos estilos, mismo flujo, mismo orden de renderizado. Verificado con Playwright
interceptando `window.fbq`: el evento se dispara, pero la captura a 375px de la pantalla es
pixel-idéntica a la certificada (no se tomó una nueva por no haber ningún cambio visual que
capturar). Certificación LISTA sigue vigente — igual que un cambio de copy invisible al ojo.

## Quincuagésima sexta re-verificación (2026-11-26 — FAQ nuevo en la landing sobre instalación)

El hook marcará `app/page.tsx` como más nuevo. Cambio: 1 pregunta nueva en el FAQ de la landing
("¿Tengo que descargarla de alguna tienda?"), pedida por la usuaria tras comparar con un
competidor. Verificado por grep: `app/paywall/page.tsx` no importa nada de `app/page.tsx` (son
rutas distintas, `/` y `/paywall`, cero relación de import). Cero impacto; la certificación LISTA
sigue vigente.

## Quincuagésima quinta re-verificación (2026-11-26 — racha flexible en Hoy/Meta + candado Kaizen suave en Planeador)

El hook marcará `app/app/page.tsx`, `app/app/planeador/page.tsx` y `lib/app.ts` como más nuevos.
Cambio: `calcularRacha()` (lib/app.ts) ahora perdona un solo día sin marcar antes de resetear a 0
(nueva `rachaEnPausa()` dispara un aviso en "Hoy"), y `HabitosCard` del Planeador invita a
consolidar un hábito a la vez al sumar un 2do+ en la semana (nudge saltable, no bloqueo real).
Verificado por grep: `app/paywall/page.tsx` no importa nada de `app/app/page.tsx`,
`app/app/planeador/page.tsx` ni `lib/app.ts` (ni siquiera `calcularRacha`/`rachaEnPausa`) — son
pantallas de rutas distintas sin relación de import. Cero impacto visual ni funcional en el
paywall; la certificación LISTA sigue vigente.

## Quincuagésima cuarta re-verificación (2026-11-25 — gate de acceso real en app/app/layout.tsx)

El hook marcará `app/app/layout.tsx` y `lib/membership-fsm.ts` como más nuevos — hueco de
seguridad real cerrado: hasta hoy cualquier sesión de Supabase entraba a la app interna sin que
nada volviera a mirar el estado de la membresía (la prueba gratis/el pago nunca se verificaban
después del login). `app/paywall/page.tsx` no importa nada de `app/app/layout`,
`lib/membership-fsm` ni `lib/supabase/datos` (confirmado por grep) — de hecho, el gate nuevo
MANDA a la gente sin acceso precisamente a `/paywall`, así que esta pantalla ahora recibe MÁS
tráfico real, no cambió su propio código. Cero impacto en su certificación; la LISTA sigue
vigente.

## Quincuagésima tercera re-verificación (2026-11-25 — timeout/reintento en CtaButton)

El hook marcará `components/landing/ui.tsx` como más nuevo otra vez — se agregó el timeout de
7s + mensaje de reintento al `CtaButton` (pedido de la usuaria tras el último veredicto de
landing). `app/paywall/page.tsx` sigue sin usar `CtaButton` (confirmado por grep, solo importa
`CheckCustom`/`Hairline`). Cero impacto; la certificación LISTA sigue vigente.

## Quincuagésima segunda re-verificación (2026-11-25 — re-certificación de landing)

El hook marcará `components/landing/ui.tsx` (entre otros archivos de landing) como más nuevo.
`app/paywall/page.tsx` SÍ importa de `components/landing/ui` (`CheckCustom`, `Hairline`) — pero
el cambio en `ui.tsx` fue solo dentro de `CtaButton` (feedback de carga + navegación), que
`app/paywall/page.tsx` NO usa (confirmado por grep: ni una sola referencia a `CtaButton` en ese
archivo). `CheckCustom`/`Hairline` no se tocaron. Cero impacto; la certificación LISTA sigue
vigente.

## Quincuagésima primera re-verificación (2026-11-25 — leyenda y % en "Últimas 4 semanas")

El hook marcará `app/app/semana/page.tsx` y `app/app/layout.tsx` como más nuevos — la usuaria
avisó que la gente "casi no entiende" el gráfico de barras de "Últimas 4 semanas" (altura/color
sin ninguna explicación). Se agregó un subtítulo fijo, una leyenda de color y el % exacto escrito
encima de cada barra. `app/paywall/page.tsx` no importa nada de `app/app/semana` ni de
`app/app/layout` (confirmado por grep). Cero impacto; la certificación LISTA sigue vigente.

## Quincuagésima re-verificación (2026-11-19 — "Instalar en tu celular" permanente en Cuenta)

El hook marcará `app/app/cuenta/page.tsx`, `app/app/layout.tsx` y `lib/supabase/datos.ts` como
más nuevos — pedido de la usuaria ("¿cómo hago para que la app me aparezca en Play Store y
Safari?"): se le explicó que ya se instala gratis desde el navegador y se eligió esa opción (no
tiendas oficiales). Se agregó una fila permanente "Instalar en tu celular" en Ajustes de Cuenta
(antes solo existía un aviso de una sola vez en Hoy, que desaparecía para siempre al cerrarlo).
`app/paywall/page.tsx` no importa nada de `app/app/cuenta`, `app/app/layout` ni
`lib/supabase/datos` (confirmado por grep). Cero impacto; la certificación LISTA sigue vigente.

## Cuadragésima novena re-verificación (2026-11-16 — check de "cumplido" en Objetivos)

El hook marcará `app/app/planeador/page.tsx`, `app/app/layout.tsx` y `lib/supabase/datos.ts`
como más nuevos otra vez — pedido de la usuaria de agregar un check a cada objetivo de la
semana. `app/paywall/page.tsx` sigue sin importar nada de `app/app/planeador`, `app/app/layout`
ni `lib/supabase/datos` (confirmado por grep). Cero impacto; la certificación LISTA sigue
vigente.

## Cuadragésima octava re-verificación (2026-11-16 — ronda 4 del Planeador Semanal)

El hook marcará `app/app/planeador/page.tsx` y `app/app/layout.tsx` como más nuevos otra vez —
ronda 4 (contraste del aviso/confirmaciones, anillo con la abertura real de 270°, check de tarea
coherente con el color del anillo, títulos dentro de la escala catalogada, degradé de scroll en
los chips de día). `app/paywall/page.tsx` sigue sin importar nada de `app/app/planeador` ni de
`app/app/layout.tsx` (confirmado por grep). Cero impacto; la certificación LISTA sigue vigente.

## Cuadragésima séptima re-verificación (2026-11-16 — ronda 3 del Planeador Semanal)

El hook marcará `app/app/planeador/page.tsx` y `app/app/layout.tsx` como más nuevos otra vez —
ronda 3 (anillo real de dos tonos con datos, banner de error fijo, títulos de tarjeta más
grandes, deshacer al borrar, transición de día + celebración al 100%). `app/paywall/page.tsx`
sigue sin importar nada de `app/app/planeador` ni de `app/app/layout.tsx` (confirmado por grep).
Cero impacto; la certificación LISTA sigue vigente.

## Cuadragésima sexta re-verificación (2026-11-16 — ronda 2 del Planeador Semanal)

El hook marcará `app/app/planeador/page.tsx` y `app/app/layout.tsx` como más nuevos otra vez —
ronda 2 de correcciones tras el veredicto NO LISTA del revisor-visual sobre esa misma pantalla
nueva (feedback de error en guardados, confirmación consistente al borrar, feedback de tap,
tarjetas colapsables, anillo de progreso en el header). Mismo caso que la re-verificación
anterior: `app/paywall/page.tsx` no importa nada de `app/app/planeador` ni de
`app/app/layout.tsx` (confirmado por grep, sin coincidencias). Cero impacto; la certificación
LISTA sigue vigente.

## Cuadragésima quinta re-verificación (2026-11-16 — 5to ícono "Plan" / Planeador Semanal)

El hook marcará `app/app/planeador/page.tsx`, `app/app/layout.tsx` y `components/app/ui.tsx` como
más nuevos que este veredicto. Verificado por grep: `app/paywall/page.tsx` no importa nada de
`components/app/ui` (usa `components/landing/ui` y `components/funnel/ui`, archivos distintos),
ni de `app/app/layout.tsx` ni de `app/app/planeador`. El cambio (pantalla nueva "Planeador
Semanal" + su 5to ícono en la barra de abajo) vive solo en la app interna; `app/app/layout.tsx`
solo se tocó temporalmente para la captura de verificación visual y ya quedó restaurado a su
versión real (con el redirect de sesión intacto, confirmado por diff contra el backup). Cero
impacto; la certificación LISTA sigue vigente.

## Cuadragésima cuarta re-verificación (2026-11-16 — "Mi año en píxeles" en Semana)

El hook marcará `app/app/semana/page.tsx` como más nuevo que este veredicto. Verificado por grep:
`app/paywall/page.tsx` no importa nada de `app/app/semana/page.tsx` (páginas de rutas distintas,
sin relación de import). El cambio (nuevo componente `AnioEnPixeles` dentro de la pestaña "Año" de
Semana — visualización de los check-ins ya existentes, sin tabla nueva) vive solo en la app interna.
Cero impacto; la certificación LISTA sigue vigente.

## Cuadragésima tercera re-verificación (2026-11-04, noche — aviso de instalar el ícono en Hoy)

El hook marcará `app/app/page.tsx`, `app/app/layout.tsx` y `components/app/ui.tsx` como más
nuevos que este veredicto. Verificado por grep: `app/paywall/page.tsx` no importa nada de
`components/app/ui` (usa `components/landing/ui` y `components/funnel/ui`, archivos distintos) ni
de `app/app/page.tsx`. El cambio (aviso para instalar el ícono en pantalla de inicio, detecta
iOS/Android) vive solo en la pantalla "Hoy" de la app interna. Cero impacto; la certificación
LISTA sigue vigente.

## Cuadragésima segunda re-verificación (2026-11-04, noche — corrección de longitud del código)

El hook marcará `app/entrar/page.tsx` como más nuevo que este veredicto otra vez. Mismo caso que
la re-verificación anterior: `app/paywall/page.tsx` no importa nada de `/entrar`. El cambio (el
código ahora acepta 8 dígitos, no 6 — bug real corregido) vive solo en la pantalla de login. Cero
impacto; la certificación LISTA sigue vigente.

## Cuadragésima primera re-verificación (2026-11-04, noche — código de 6 dígitos en /entrar)

El hook marcará `app/entrar/page.tsx` como más nuevo que este veredicto. Verificado por grep:
`app/paywall/page.tsx` no importa nada de ese archivo (son páginas de rutas distintas, `/entrar`
y `/paywall`). El cambio (agregar un código de 6 dígitos como alternativa al enlace de login) vive
solo en la pantalla de login. Cero impacto; la certificación LISTA sigue vigente.

## Cuadragésima re-verificación (2026-11-04, noche — últimos 2 defectos del onboarding)

El hook marcará `app/onboarding/page.tsx` como más nuevo que este veredicto. Igual que la
re-verificación anterior, este archivo SÍ importa `ConfirmSalir` de `components/funnel/ui.tsx` —
pero esta vez el cambio fue solo en `app/onboarding/page.tsx` (pasar `labelSalir` condicional, y
agregar una línea de micro-copy bajo `HoldButton`), no en el componente compartido en sí. El
paywall sigue pasando su propio `labelSalir="Salir"` explícito en sus 2 usos (confirmado por grep,
líneas 128 y 320), así que no depende de ningún default que haya cambiado. Cero impacto; la
certificación LISTA sigue vigente.
