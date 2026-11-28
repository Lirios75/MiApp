// Conversions API de Meta — la versión "del lado del servidor" del píxel (lib/pixel.ts), para
// el único evento que NUNCA puede salir del navegador: el pago real. Hotmart procesa el cobro
// (no nuestra página), así que la única vez que nuestro servidor se entera de un pago real es
// en el webhook — y de ahí tiene que salir el aviso a Meta, no desde el navegador de la
// compradora (que nunca vuelve a nuestro sitio después de pagar).
// docs/sistema/34-ADQUISICION-Y-TRAFICO.md, "SIN PÍXEL VERIFICADO, NO SE LANZA PAID".
//
// Limitación conocida: Hotmart no nos manda la IP ni el user-agent de quien compró, así que el
// emparejamiento con la visita real se apoya SOLO en el correo (siempre hasheado, nunca en
// texto plano — Meta lo exige). Menos preciso que un Purchase con IP+user-agent, pero
// infinitamente mejor que no avisar nada (que es lo que pasaba antes de este cambio).

import crypto from 'node:crypto';
import { META_PIXEL_ID } from './pixel';

const META_API_VERSION = 'v21.0';

function sha256(valor: string): string {
  return crypto.createHash('sha256').update(valor.trim().toLowerCase()).digest('hex');
}

/** Avisa una compra real a Meta desde el servidor. Nunca lanza — un fallo aquí no debe tumbar
 * el webhook ni el acceso que la compradora ya recibió (mismo criterio que
 * `avisarVentaRealADuena`: la venta y el acceso ya quedaron bien, esto es solo el aviso extra). */
export async function avisarCompraRealAMeta(datos: {
  email: string;
  valor: number;
  moneda: string | null;
}): Promise<void> {
  const token = process.env.META_CAPI_TOKEN;
  if (!token) {
    console.error('meta capi: falta META_CAPI_TOKEN — no se pudo avisar la compra a Meta');
    return;
  }
  try {
    const payload = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          action_source: 'website',
          user_data: { em: [sha256(datos.email)] },
          custom_data: { value: datos.valor, currency: datos.moneda ?? 'USD' },
        },
      ],
    };
    const res = await fetch(
      `https://graph.facebook.com/${META_API_VERSION}/${META_PIXEL_ID}/events?access_token=${token}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
    );
    if (!res.ok) {
      console.error('meta capi: Meta rechazó el evento de compra', await res.text().catch(() => ''));
    }
  } catch (error) {
    console.error('meta capi: no se pudo avisar la compra a Meta', error);
  }
}
