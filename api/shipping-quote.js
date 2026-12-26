/**
 * POST /api/shipping-quote
 * Calcula el anillo y costo oficial de envío desde el servidor para una
 * coordenada (lat, lng), cantidad de docenas y tipo de pedido.
 */
import { evaluateShipping } from '../lib/shipping.js';
import { readJsonBody, sendJson } from '../lib/security.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'JSON inválido.' });
  }

  const quote = evaluateShipping({
    lat: body?.lat,
    lng: body?.lng,
    totalDozens: Number(body?.totalDozens || 0),
    orderType: body?.orderType === 'wholesale' ? 'wholesale' : 'retail',
    deliveryMode: body?.deliveryMode === 'retiro' ? 'retiro' : 'envio'
  });

  if (!quote.ok) {
    return sendJson(res, 200, quote);
  }

  return sendJson(res, 200, quote);
}
