const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sb, send} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, {error:"Método não permitido."});
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, {error:"Analytics não configurado."});
  try {
    const authorization = String(req.headers.authorization || "");
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const publicKey = String(req.headers["x-supabase-apikey"] || "");
    if (!token || !publicKey) return send(res, 401, {error:"Sessão administrativa ausente."});

    const authResponse = await fetch(SUPABASE_URL.replace(/\/+$/,"") + "/auth/v1/user", {
      headers:{apikey:publicKey,Authorization:"Bearer " + token}
    });
    if (!authResponse.ok) return send(res, 401, {error:"Sua sessão expirou. Entre novamente."});
    const user = await authResponse.json();
    const profiles = await sb("/rest/v1/profiles?select=id,role&id=eq." + encodeURIComponent(user.id) + "&limit=1");
    if (!profiles || !profiles[0] || profiles[0].role !== "admin") return send(res, 403, {error:"Acesso restrito ao administrador."});

    const now = new Date();
    const since = new Date(now.getTime() - 30*24*60*60*1000).toISOString();
    const today = new Date(now.getFullYear(),now.getMonth(),now.getDate()).toISOString();
    const [events,orders] = await Promise.all([
      sb("/rest/v1/site_events?select=event_name,visitor_id,page_path,product_id,product_name,referrer,utm_source,device_type,created_at&created_at=gte." + encodeURIComponent(since) + "&order=created_at.desc&limit=10000"),
      sb("/rest/v1/orders?select=id,status,total_cents,created_at&created_at=gte." + encodeURIComponent(since) + "&order=created_at.desc&limit=5000")
    ]);
    const ev = events || [];
    const os = orders || [];
    const unique = rows => new Set(rows.map(x=>x.visitor_id).filter(Boolean)).size;
    const count = (rows,name) => rows.filter(x=>x.event_name===name).length;
    const paid = os.filter(x=>x.status==="paid");
    const sum = rows => rows.reduce((n,x)=>n+(Number(x.total_cents)||0),0);
    const group = (rows,key,limit=6) => {
      const map = new Map();
      rows.forEach(row=>{const value=row[key] || "Acesso direto";map.set(value,(map.get(value)||0)+1);});
      return [...map.entries()].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value).slice(0,limit);
    };
    const lastFive = new Date(now.getTime()-5*60*1000).toISOString();
    const recentVisitors = unique(ev.filter(x=>x.created_at>=lastFive));
    const daily = [];
    for(let i=6;i>=0;i--){
      const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-i);
      const start=d.toISOString();
      const end=new Date(d.getTime()+24*60*60*1000).toISOString();
      const dayEvents=ev.filter(x=>x.created_at>=start&&x.created_at<end);
      const dayOrders=paid.filter(x=>x.created_at>=start&&x.created_at<end);
      daily.push({day:d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}),visitors:unique(dayEvents),views:count(dayEvents,"page_view"),sales:dayOrders.length,revenue_cents:sum(dayOrders)});
    }
    const products=group(ev.filter(x=>x.event_name==="product_view"),"product_name",8);
    const pages=group(ev.filter(x=>x.event_name==="page_view"),"page_path",8);
    const sessionRows = [...new Map(ev.map(row=>[row.visitor_id,row])).values()];
    const sources=group(sessionRows.map(row=>({...row,source:row.utm_source || (row.referrer ? (()=>{try{return new URL(row.referrer).hostname;}catch{return "Origem externa";}})() : "Acesso direto")})),"source",8);
    const devices=group(sessionRows,"device_type",4);
    return send(res,200,{
      period_days:30,
      visitors_today:unique(ev.filter(x=>x.created_at>=today)),
      visitors_30d:unique(ev),
      visitors_now:recentVisitors,
      page_views_30d:count(ev,"page_view"),
      product_views_30d:count(ev,"product_view"),
      buy_clicks_30d:count(ev,"buy_click"),
      orders_30d:os.length,
      paid_orders_30d:paid.length,
      pending_orders:os.filter(x=>x.status==="pending").length,
      revenue_cents_30d:sum(paid),
      conversion_rate:unique(ev)?(paid.length/unique(ev))*100:0,
      daily,products,pages,sources,devices
    });
  } catch(error) {
    console.error("admin-analytics error",{message:error.message,status:error.status,details:error.details});
    return send(res,500,{error:"Não foi possível carregar os indicadores: "+(error.details?.message||error.message||"erro interno")});
  }
};
