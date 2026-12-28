/**
 * POST /api/mp-webhook
 * Receptor oficial de notificaciones servidor-a-servidor de Mercado Pago.
 */
import { getQueryParam, readJsonBody, sendJson, verifyMercadoPagoSignature } from '../lib/security.js';
import { adjustInventoryForOrder, getOrderById, updateOrder } from '../lib/store.js';
import { fetchMercadoPagoPayment, mapMercadoPagoStatus } from '../lib/mercadopago.js';
import { notifyOwnerOrderPaid } from '../lib/notify.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Payload inválido.' });
  }

  const topic = body.type || body.topic || getQueryParam(req, 'type') || getQueryParam(req, 'topic') || '';
  const dataId = getQueryParam(req, 'data.id') || body.data?.id || body.id || '';

  if (topic && topic !== 'payment') {
    return sendJson(res, 200, { received: true, ignored: topic });
  }

  if (!dataId) {
    return sendJson(res, 400, { error: 'Falta data.id del pago.' });
  }

  const webhookSecret = process.env.MP_WEBHOOK_SECRET || '';
  const isProd = process.env.VERCEL === '1';

  if (isProd && !webhookSecret) {
    console.error('[mp-webhook] Falta MP_WEBHOOK_SECRET en producción.');
    return sendJson(res, 500, { error: 'Webhook no configurado.' });
  }

  if (webhookSecret) {
    const sigCheck = verifyMercadoPagoSignature({
      xSignature: req.headers['x-signature'],
      xRequestId: req.headers['x-request-id'],
      dataId,
      secret: webhookSecret
    });

    if (!sigCheck.valid) {
      console.warn('[mp-webhook] Firma rechazada:', sigCheck.reason, 'dataId:', dataId);
      return sendJson(res, 401, { error: 'Firma de webhook inválida.' });
    }
  }

  const accessToken = process.env.MP_ACCESS_TOKEN || '';
  if (!accessToken) {
    return sendJson(res, 503, { error: 'MP_ACCESS_TOKEN no configurado.' });
  }

  try {
    const payment = await fetchMercadoPagoPayment({ paymentId: dataId, accessToken });
    const orderId = payment.external_reference;
    if (!orderId) {
      return sendJson(res, 200, { received: true, ignored: 'no_external_reference' });
    }

    const order = await getOrderById(orderId);
    if (!order) {
      console.warn('[mp-webhook] Orden no encontrada:', orderId);
      return sendJson(res, 200, { received: true, ignored: 'order_not_found' });
    }

    const paidAmount = Number(payment.transaction_amount);
    const currencyMatches = payment.currency_id === 'ARS';
    const amountMatches = Number.isFinite(paidAmount) && Math.abs(paidAmount - Number(order.total_ars)) < 0.01;

    if (!currencyMatches || !amountMatches) {
      console.error('[mp-webhook] Descalce de monto/moneda:', {
        orderId,
        expected: order.total_ars,
        paidAmount,
        currency: payment.currency_id
      });
      return sendJson(res, 200, { received: true, flagged: 'amount_or_currency_mismatch' });
    }

    const mappedStatus = mapMercadoPagoStatus(payment.status);
    const mpStatus = String(payment.status || '').toLowerCase();

    // Protección contra webhooks atrasados/fuera de orden: nunca degradar un pedido ya pago
    // salvo devolución explícita (refunded / charged_back).
    if (order.status === 'paid') {
      if (mappedStatus === 'paid') {
        return sendJson(res, 200, { received: true, idempotent: true, status: 'paid' });
      }
      if (mpStatus !== 'refunded' && mpStatus !== 'charged_back') {
        console.info('[mp-webhook] Ignorado cambio fuera de orden sobre orden paga:', {
          orderId: order.id,
          incomingMpStatus: mpStatus
        });
        return sendJson(res, 200, { received: true, idempotent: true, status: 'paid' });
      }
    }

    const shouldNotifyOwner = mappedStatus === 'paid' && !order.owner_notified_at;
    const shouldDeductStock = mappedStatus === 'paid' && !order.stock_deducted_at;
    const shouldRestoreStock =
      order.status === 'paid' &&
      Boolean(order.stock_deducted_at) &&
      (mpStatus === 'refunded' || mpStatus === 'charged_back');

    const nowIso = new Date().toISOString();
    const patch = {
      status: mappedStatus,
      mp_payment_id: String(payment.id),
      mp_payment_status: mpStatus
    };

    if (mappedStatus === 'paid' && !order.paid_at) {
      patch.paid_at = payment.date_approved || nowIso;
    }
    if (shouldNotifyOwner) {
      patch.owner_notified_at = nowIso;
    }

    let stockAdjusted = false;
    if (shouldDeductStock) {
      try {
        const resAdj = await adjustInventoryForOrder(order, -1);
        if (resAdj.adjusted) {
          stockAdjusted = true;
          patch.stock_deducted_at = nowIso;
        }
      } catch (invErr) {
        console.error('[mp-webhook] Error descontando stock (no bloquea acreditación):', invErr);
      }
    } else if (shouldRestoreStock) {
      try {
        const resAdj = await adjustInventoryForOrder(order, +1);
        if (resAdj.adjusted) {
          patch.stock_deducted_at = null;
        }
      } catch (invErr) {
        console.error('[mp-webhook] Error reponiendo stock por devolución:', invErr);
      }
    }

    let updatedOrder;
    try {
      updatedOrder = await updateOrder(order.id, patch);
    } catch (updErr) {
      // Compatibilidad si aún no se ejecutó la columna stock_deducted_at en Supabase
      if (updErr?.code === 'SCHEMA_MIGRATION_REQUIRED' && 'stock_deducted_at' in patch) {
        delete patch.stock_deducted_at;
        updatedOrder = await updateOrder(order.id, patch);
      } else {
        throw updErr;
      }
    }

    if (shouldNotifyOwner && updatedOrder) {
      await notifyOwnerOrderPaid(updatedOrder);
    }

    return sendJson(res, 200, {
      received: true,
      orderId: order.id,
      status: mappedStatus,
      stockAdjusted
    });
  } catch (err) {
    console.error('[mp-webhook] Error procesando pago:', err);
    return sendJson(res, 500, { error: 'Error interno procesando webhook.' });
  }
}
