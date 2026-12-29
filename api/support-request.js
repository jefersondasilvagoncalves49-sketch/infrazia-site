const {SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, sb, send} = require("../lib/infinitepay");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, {error:"Método não permitido."});
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, {error:"Central de suporte temporariamente indisponível."});
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (String(body.company || "").trim()) return send(res,400,{error:"Não foi possível validar a solicitação."});
    const name = String(body.name || "").trim().slice(0,120);
    const phone = String(body.phone || "").replace(/\D/g,"").slice(0,11);
    const service = String(body.service || "").trim().slice(0,80);
    const device = String(body.device || "").trim().slice(0,160);
    const problem = String(body.problem || "").trim().slice(0,3000);
    const weekday = String(body.weekday || "").trim().slice(0,40);
    const time = String(body.time || "").trim().slice(0,40);
    const allowedServices = ["Windows e computadores","Instalação de programas","Impressoras e scanners","UniFi","Linux, Zabbix e Grafana","Outro suporte de TI"];
    const allowedDays = ["Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Tenho flexibilidade de segunda a sexta"];
    const allowedTimes = ["17h30–19h00","19h00–20h30","20h30–22h00","Flexível após 17h30"];
    if (name.length < 2 || phone.length < 10 || phone.length > 11 ||
        !allowedServices.includes(service) || problem.length < 10 ||
        !allowedDays.includes(weekday) || !allowedTimes.includes(time)) {
      return send(res,400,{error:"Confira os campos da solicitação e tente novamente."});
    }
    const rows = await sb("/rest/v1/support_requests", {
      method:"POST",
      headers:{Prefer:"return=representation"},
      body:JSON.stringify({
        customer_name:name,
        customer_phone:phone,
        service,
        device:device || null,
        problem,
        preferred_weekday:weekday,
        preferred_time:time
      })
    });
    const ticket = Array.isArray(rows) ? rows[0] : null;
    if (!ticket) return send(res,500,{error:"Não foi possível registrar a solicitação."});
    return send(res,201,{ok:true,ticket_number:ticket.ticket_number});
  } catch(error) {
    console.error("support-request error",{message:error.message,status:error.status});
    return send(res,500,{error:"Falha ao registrar sua solicitação. Tente novamente mais tarde."});
  }
};
