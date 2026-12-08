const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sb, send} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, {error:"Método não permitido."});
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, {error:"Analytics não configurado."});
  try {
    const authorization = String(req.headers.authorization || "");
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const publicKey = String(req.headers["x-supabase-apikey"] || "");
    if (!token || !publicKey) return send(res, 401, {error:"Sessão administrativa ausente."});

    const authResponse = await fetch(SUPABASE_URL.replace(/\/+$/, "") + "/auth/v1/user", {
      headers:{apikey:publicKey,Authorization:"Bearer " + token}
    });
    if (!authResponse.ok) return send(res, 401, {error:"Sua sessão expirou. Entre novamente."});
    const user = await authResponse.json();
    const profiles = await sb("/rest/v1/profiles?select=id,role&id=eq." + encodeURIComponent(user.id) + "&limit=1");
    if (!profiles || !profiles[0] || profiles[0].role !== "admin") return send(res, 403, {error:"Acesso restrito ao administrador."});

    const now = new Date();
    const since = new Date(now.getTime() - 30*24*60*60*1000).toISOString();
    const today = new Date(now.getFullYear(),now.getMonth(),now.getDate()).toISOString();
    const lastFive = new Date(now.getTime()-5*60*1000).toISOString();
    const data = await sb("/rest/v1/rpc/admin_site_analytics", {
      method:"POST",
      body:JSON.stringify({
        p_since:since,
        p_today:today,
        p_last5:lastFive,
        p_timezone:"America/Sao_Paulo"
      })
    });
    return send(res,200,data || {});
  } catch(error) {
    console.error("admin-analytics error",{message:error.message,status:error.status,details:error.details});
    return send(res,500,{error:"Não foi possível carregar os indicadores: "+(error.details?.message||error.message||"erro interno")});
  }
};
