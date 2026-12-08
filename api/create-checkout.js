const {configReady, send, sb, INFINITEPAY_API_KEY, INFINITEPAY_HANDLE} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {error:"Método não permitido."});
  if (!configReady()) return send(res, 503, {error:"Checkout ainda não configurado no servidor."});

  let stage = "validating-request";
  try {
    const {product_id, email} = req.body || {};
    const customerEmail = String(email || "").trim().toLowerCase();
    if (!product_id || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return send(res, 400, {error:"Informe um e-mail válido para receber o acesso ao produto."});
    }

    stage = "reading-product";
    const products = await sb("/rest/v1/products?select=id,name,price_cents,download_path,status&id=eq." + encodeURIComponent(product_id) + "&status=eq.published&limit=1");
    const product = products && products[0];
    if (!product) return send(res, 404, {error:"Produto não encontrado ou indisponível."});
    if (!product.download_path) return send(res, 409, {error:"Este produto ainda não possui arquivo de download cadastrado. Entre em contato com a INFRAZIA."});
    if (!Number.isInteger(product.price_cents) || product.price_cents < 100) {
      return send(res, 400, {error:"O preço do produto precisa ser de pelo menos R$ 1,00."});
    }

    const orderNsu = "inf-" + require("crypto").randomUUID();
    stage = "creating-order";
    const inserted = await sb("/rest/v1/orders", {
      method:"POST",
      headers:{Prefer:"return=representation"},
      body:JSON.stringify([{
        user_id:null,
        status:"pending",
        total_cents:product.price_cents,
        currency:"BRL",
        payment_provider:"infinitepay",
        customer_email:customerEmail,
        provider_order_nsu:orderNsu
      }])
    });
    const order = inserted && inserted[0];
    if (!order) throw new Error("Não foi possível registrar o pedido.");

    stage = "creating-order-item";
    await sb("/rest/v1/order_items", {
      method:"POST",
      body:JSON.stringify([{
        order_id:order.id,
        product_id:product.id,
        product_name:product.name,
        unit_price_cents:product.price_cents,
        quantity:1
      }])
    });

    const origin = "https://infrazia.vercel.app";
    const payload = {
      handle:INFINITEPAY_HANDLE,
      customer:{email:customerEmail},
      items:[{quantity:1, price:product.price_cents, description:product.name}],
      order_nsu:orderNsu,
      redirect_url:origin + "/compra-aprovada?order_nsu=" + encodeURIComponent(orderNsu),
      webhook_url:origin + "/api/infinitepay-webhook",
      options:{
        single_payment:true,
        payment_methods_enabled:["credit_card","pix"],
        valid_until:new Date(Date.now()+7*24*60*60*1000).toISOString()
      }
    };

    stage = "creating-infinitepay-checkout";
    const checkoutResponse = await fetch("https://api.checkout.infinitepay.io/links", {
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "X-Api-Key":INFINITEPAY_API_KEY
      },
      body:JSON.stringify(payload)
    });
    const checkoutData = await checkoutResponse.json().catch(() => ({}));
    const checkoutUrl = checkoutData.url || checkoutData.checkout_url || checkoutData.payment_url;
    if (!checkoutResponse.ok || !checkoutUrl || !/^https:\/\//i.test(checkoutUrl)) {
      await sb("/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
        method:"PATCH",
        body:JSON.stringify({status:"cancelled",updated_at:new Date().toISOString()})
      }).catch(() => {});
      console.error("InfinitePay checkout creation failed", checkoutResponse.status, checkoutData);
      return send(res, 502, {error:"A InfinitePay não conseguiu gerar o checkout. Confira se o Checkout Integrado está habilitado na conta."});
    }

    stage = "saving-checkout-url";
    await sb("/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
      method:"PATCH",
      body:JSON.stringify({checkout_url:checkoutUrl,updated_at:new Date().toISOString()})
    });
    return send(res, 200, {checkout_url:checkoutUrl});
  } catch (error) {
    console.error("create-checkout error", {stage, message:error.message, status:error.status || null, details:error.details || null});
    return send(res, 500, {error:"Não foi possível iniciar o pagamento. Tente novamente."});
  }
};
