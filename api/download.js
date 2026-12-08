const {configReady, send, sb, checkPayment} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {error:"Método não permitido."});
  if (!configReady()) return send(res, 503, {error:"Entrega digital ainda não configurada."});

  try {
    const {order_nsu, transaction_nsu, slug} = req.body || {};
    if (!order_nsu || !transaction_nsu || !slug) {
      return send(res, 400, {error:"Dados de confirmação incompletos. Aguarde o retorno do pagamento."});
    }

    const orders = await sb("/rest/v1/orders?select=id,total_cents,status,provider_order_nsu,provider_transaction_nsu&provider_order_nsu=eq." + encodeURIComponent(order_nsu) + "&limit=1");
    const order = orders && orders[0];
    if (!order) return send(res, 404, {error:"Pedido não encontrado."});

    const verified = await checkPayment({order_nsu,transaction_nsu,slug});
    if (verified.success !== true || verified.paid !== true || Number(verified.amount) !== Number(order.total_cents)) {
      return send(res, 402, {error:"Pagamento ainda não confirmado. Se você acabou de pagar, aguarde alguns instantes e tente novamente."});
    }

    const items = await sb("/rest/v1/order_items?select=product_id&order_id=eq." + encodeURIComponent(order.id) + "&limit=1");
    let productId = items && items[0] && items[0].product_id;
    // Older checkout records can be matched by their purchased product through the order's item row.
    if (!productId) return send(res, 409, {error:"O pedido não possui item associado. Entre em contato com o suporte INFRAZIA."});
    const products = await sb("/rest/v1/products?select=download_path&id=eq." + encodeURIComponent(productId) + "&limit=1");
    const filePath = products && products[0] && products[0].download_path;
    if (!filePath) return send(res, 404, {error:"Arquivo digital não encontrado. Entre em contato com a INFRAZIA."});

    const signed = await sb("/storage/v1/object/sign/infrazia-products/" + filePath.split("/").map(encodeURIComponent).join("/"), {
      method:"POST",
      body:JSON.stringify({expiresIn:300})
    });
    const signedPath = signed && (signed.signedURL || signed.signedUrl);
    if (!signedPath) throw new Error("Could not create signed download URL");
    const downloadUrl = signedPath.startsWith("http") ? signedPath : process.env.SUPABASE_URL.replace(/\/$/,"") + "/storage/v1" + signedPath;
    await sb("/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
      method:"PATCH",
      body:JSON.stringify({
        status:"paid",
        provider_transaction_nsu:transaction_nsu,
        provider_invoice_slug:slug,
        updated_at:new Date().toISOString()
      })
    });
    return send(res, 200, {download_url:downloadUrl});
  } catch (error) {
    console.error("download verification error", error.message);
    return send(res, 500, {error:"Não foi possível liberar o arquivo. Tente novamente ou fale com a INFRAZIA."});
  }
};
