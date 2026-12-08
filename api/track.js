const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sb, send} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {error:"Método não permitido."});
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, {error:"Analytics não configurado."});
  try {
    const body = req.body || {};
    const allowed = new Set(["page_view","product_view","buy_click","session_ping"]);
    const eventName = String(body.event_name || "");
    if (!allowed.has(eventName)) return send(res, 400, {error:"Evento inválido."});
    const visitorId = String(body.visitor_id || "");
    if (!/^[a-f0-9-]{16,64}$/i.test(visitorId)) return send(res, 400, {error:"Identificador de sessão inválido."});
    const pagePath = String(body.page_path || "/").slice(0,250);
    const productId = /^[0-9a-f-]{36}$/i.test(String(body.product_id || "")) ? body.product_id : null;
    let referrer = null;
    try { if (body.referrer) referrer = new URL(String(body.referrer)).origin.slice(0,200); } catch {}
    // Geolocalização aproximada fornecida pela Vercel; nenhum IP é persistido.
    const header = name => String(req.headers[name] || "").trim();
    const safeGeo = (value, max = 100) => {
      if (!value) return null;
      try { value = decodeURIComponent(value); } catch {}
      value = value.replace(/[\x00-\x1f\x7f]/g, "").trim();
      return value ? value.slice(0, max) : null;
    };
    const countryCode = safeGeo(header("x-vercel-ip-country"), 2)?.toUpperCase() || null;
    const regionCode = safeGeo(header("x-vercel-ip-country-region"), 16)?.toUpperCase() || null;
    const city = safeGeo(header("x-vercel-ip-city"), 100);

    // Classificação conservadora por User-Agent recebido no servidor.
    // Não persiste o User-Agent completo nem qualquer endereço IP.
    const userAgent = String(req.headers["user-agent"] || "").slice(0,500);
    const botRules = [
      ["Googlebot", /Googlebot|Google-InspectionTool/i],
      ["Bingbot", /bingbot|BingPreview/i],
      ["Yahoo Slurp", /Slurp/i],
      ["DuckDuckBot", /DuckDuckBot/i],
      ["Applebot", /Applebot/i],
      ["GPTBot", /GPTBot|ChatGPT-User|OAI-SearchBot/i],
      ["ClaudeBot", /ClaudeBot|Claude-Web/i],
      ["Meta crawler", /facebookexternalhit|Facebot|meta-externalagent/i],
      ["Twitterbot", /Twitterbot/i],
      ["Pinterestbot", /Pinterestbot/i],
      ["Bytespider", /Bytespider/i],
      ["AhrefsBot", /AhrefsBot/i],
      ["SemrushBot", /SemrushBot/i],
      ["Headless browser", /HeadlessChrome|PhantomJS|Playwright|Puppeteer/i],
      ["Crawler genérico", /\b(bot|crawler|spider|slurp)\b/i]
    ];
    const detectedBot = botRules.find(([, pattern]) => pattern.test(userAgent));
    const isBot = Boolean(detectedBot);

    const row = {
      event_name:eventName,
      is_bot:isBot,
      bot_name:detectedBot ? detectedBot[0] : null,
      visitor_id:visitorId,
      page_path:pagePath.startsWith("/") ? pagePath : "/",
      product_id:productId,
      product_name:body.product_name ? String(body.product_name).slice(0,140) : null,
      referrer,
      utm_source:body.utm_source ? String(body.utm_source).slice(0,100) : null,
      device_type:["mobile","desktop","tablet"].includes(body.device_type) ? body.device_type : "unknown",
      country_code:countryCode,
      region_code:regionCode,
      city
    };
    await sb("/rest/v1/site_events", {
      method:"POST",
      headers:{Prefer:"return=minimal"},
      body:JSON.stringify([row])
    });
    return send(res, 202, {ok:true});
  } catch (error) {
    console.error("analytics track error", {message:error.message,status:error.status,details:error.details});
    return send(res, 500, {error:"Não foi possível registrar o acesso."});
  }
};
