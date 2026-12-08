const {configReady, send, sb, checkPayment, INFINITEPAY_HANDLE} = require("./_lib");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {error:"Método não permitido."});
  if (!configReady()) return send(res, 503, {error:"Webhook não configurado."});

  try {
    const event = req.body || {};
    const orderNsu = event.order_nsu;
    const transactionNsu = event.transaction_nsu;
    const slug = event.invoice_slug || event.slug;
    const eventType = String(event.event || event.type || "unknown").toLowerCase();

    if (!orderNsu) return send(res, 400, {error:"Pedido não informado."});
    const orders = await sb("/rest/v1/orders?select=id,total_cents,status,provider_order_nsu&provider_order_nsu=eq." + encodeURIComponent(orderNsu) + "&limit=1");
    const order = orders && orders[0];
    if (!order) return send(res, 200, {received:true});

    // InfinitePay webhooks are not signed. Never trust a "paid" event by itself.
    // Confirm every payment against InfinitePay's payment_check endpoint.
    if ((eventType === "paid" || eventType === "settled" || (!eventType || eventType === "unknown")) && transactionNsu && slug) {
      const verified = await checkPayment({order_nsu:orderNsu,transaction_nsu:transactionNsu,slug});
      if (verified.success === true && verified.paid === true && Number(verified.amount) === Number(order.total_cents)) {
        await sb("/rest/v1/orders?id=eq." + encodeURIComponent(order.id) + "&status=neq.refunded", {
          method:"PATCH",
          body:JSON.stringify({
            status:"paid",
            provider_transaction_nsu:transactionNsu,
            provider_invoice_slug:slug,
            updated_at:new Date().toISOString()
          })
        });
      }
    } else if (eventType === "canceled" || eventType === "payment_failed") {
      if (order.status === "pending") {
        await sb("/rest/v1/orders?id=eq." + encodeURIComponent(order.id) + "&status=eq.pending", {
          method:"PATCH",
          body:JSON.stringify({status:"cancelled",updated_at:new Date().toISOString()})
        });
      }
    }

    return send(res, 200, {received:true});
  } catch (error) {
    console.error("InfinitePay webhook error", error.message);
    return send(res, 400, {error:"Não foi possível processar o evento."});
  }
};
