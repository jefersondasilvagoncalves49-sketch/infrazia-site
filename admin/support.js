(() => {
  "use strict";
  const cfg = window.INFRAZIA_SUPABASE || {};
  if (!window.supabase || !cfg.url || !cfg.publishableKey) return;
  const client = window.supabase.createClient(cfg.url,cfg.publishableKey);
  const section = document.getElementById("support-section");
  const nav = document.querySelector('[data-section="support"]');
  if (!section || !nav) return;
  const el = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const statuses = {new:"Novo",contacted:"Em contato",quoted:"Orçamento enviado",scheduled:"Agendado",in_progress:"Em atendimento",waiting_customer:"Aguardando cliente",completed:"Concluído",cancelled:"Cancelado"};
  let rows = [];
  let active = null;
  function message(value,good=false){el("support-message").textContent=value;el("support-message").style.color=good?"#8fe0bb":"#f0b6a9";}
  function money(cents){return cents==null?"—":new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);}
  async function adminSession(){
    const {data:{session}}=await client.auth.getSession();
    if(!session)return false;
    const {data,error}=await client.from("profiles").select("role").eq("id",session.user.id).maybeSingle();
    return !error && data?.role==="admin";
  }
  function render(){
    const filtered=el("support-filter").value;
    const list=filtered==="all"?rows:rows.filter(r=>r.status===filtered);
    el("support-count").textContent=rows.length;
    el("support-body").innerHTML=list.length?list.map(r=>'<tr><td><strong>#'+esc(r.ticket_number)+'</strong><span class="product-sub">'+new Date(r.created_at).toLocaleString("pt-BR")+'</span></td><td>'+esc(r.customer_name)+'<span class="product-sub">'+esc(r.customer_phone)+'</span></td><td>'+esc(r.service)+'</td><td><span class="status-pill status-'+esc(r.status)+'">'+esc(statuses[r.status]||r.status)+'</span></td><td><button type="button" data-open-ticket="'+esc(r.id)+'">Abrir</button></td></tr>').join(""):'<tr><td colspan="5" class="empty-cell">Nenhuma solicitação nesta visualização.</td></tr>';
  }
  async function load(){
    message("Carregando solicitações...",true);
    const {data,error}=await client.from("support_requests").select("*").order("created_at",{ascending:false}).limit(200);
    if(error)throw error;
    rows=data||[];render();message("Solicitações atualizadas.",true);
  }
  function openTicket(id){
    active=rows.find(r=>r.id===id);if(!active)return;
    el("ticket-title").textContent="Solicitação #"+active.ticket_number;
    el("ticket-customer").textContent=active.customer_name+" · "+active.customer_phone;
    el("ticket-service").textContent=active.service+" · "+(active.device||"Equipamento não informado");
    el("ticket-problem").textContent=active.problem;
    el("ticket-preference").textContent=active.preferred_weekday+" · "+active.preferred_time;
    el("ticket-status").value=active.status;
    el("ticket-quote").value=active.quote_cents==null?"":(active.quote_cents/100).toFixed(2);
    el("ticket-notes").value=active.admin_notes||"";
    el("ticket-dialog").showModal();
  }
  async function save(){
    if(!active)return;
    const raw=el("ticket-quote").value.trim();
    const quote=raw===""?null:Math.round(Number(raw)*100);
    if(quote!==null&&(!Number.isFinite(quote)||quote<0)){message("Informe um orçamento válido.");return;}
    const button=el("ticket-save");button.disabled=true;
    try{
      const {error}=await client.from("support_requests").update({
        status:el("ticket-status").value,
        quote_cents:quote,
        admin_notes:el("ticket-notes").value.trim()||null,
        updated_at:new Date().toISOString()
      }).eq("id",active.id);
      if(error)throw error;
      el("ticket-dialog").close();await load();message("Chamado atualizado.",true);
    }catch(error){message("Não foi possível salvar: "+error.message);}
    finally{button.disabled=false;}
  }
  nav.addEventListener("click",()=>{section.hidden=false;document.querySelectorAll(".admin-section").forEach(s=>{if(s!==section)s.hidden=true;});document.querySelectorAll(".side-link[data-section]").forEach(b=>b.classList.toggle("active",b===nav));load().catch(e=>message("Falha ao carregar: "+e.message));});
  el("support-filter").addEventListener("change",render);
  el("support-refresh").addEventListener("click",()=>load().catch(e=>message(e.message)));
  el("support-body").addEventListener("click",e=>{const b=e.target.closest("[data-open-ticket]");if(b)openTicket(b.dataset.openTicket);});
  el("ticket-save").addEventListener("click",save);
  el("ticket-close").addEventListener("click",()=>el("ticket-dialog").close());
  el("ticket-close-footer").addEventListener("click",()=>el("ticket-dialog").close());
  client.auth.onAuthStateChange((_event,session)=>{
    setTimeout(async()=>{
      if(!session){nav.hidden=true;section.hidden=true;return;}
      try{
        const {data,error}=await client.from("profiles").select("role").eq("id",session.user.id).maybeSingle();
        nav.hidden=!!error || data?.role!=="admin";
      }catch{nav.hidden=true;}
    },0);
  });
  adminSession().then(ok=>{nav.hidden=!ok;}).catch(()=>{nav.hidden=true;});
})();
