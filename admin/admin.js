(() => {
  const cfg = window.INFRAZIA_SUPABASE || {};
  const hasConfig = cfg.url && cfg.publishableKey && !cfg.publishableKey.includes("COLE_AQUI");
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");
  const loginForm = document.getElementById("login-form");
  const loginMessage = document.getElementById("login-message");
  const dashboardMessage = document.getElementById("dashboard-message");
  const dialog = document.getElementById("product-dialog");
  const productForm = document.getElementById("product-form");
  let client = null;
  let currentProducts = [];

  // Evita o flash da tela de login enquanto a sessão persistida é recuperada.
  loginView.hidden = true;

  const el = id => document.getElementById(id);
  const money = cents => new Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"}).format((cents || 0)/100);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");

  function showLogin(message = "") {
    const loading = el("auth-loading");
    if (loading) loading.hidden = true;
    loginView.hidden = false;
    dashboardView.hidden = true;
    loginMessage.textContent = message;
  }
  function showDashboard(email) {
    const loading = el("auth-loading");
    if (loading) loading.hidden = true;
    loginView.hidden = true;
    dashboardView.hidden = false;
    el("account-email").textContent = email || "Administrador";
  }
  function setMessage(node, message, good = false) {
    node.textContent = message;
    node.style.color = good ? "#8fe0bb" : "#f0b6a9";
  }
  async function requireAdmin(session) {
    const {data, error} = await client
      .from("profiles")
      .select("id, role")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) {
      console.error("INFRAZIA: erro ao consultar perfil", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
        userId: session.user.id,
        email: session.user.email
      });
      throw new Error("Não foi possível consultar seu perfil no Supabase: " + error.message + (error.code ? " (código " + error.code + ")" : ""));
    }

    if (!data) {
      throw new Error("Login realizado, mas não foi encontrado um perfil para este usuário. ID autenticado: " + session.user.id);
    }

    if (data.role !== "admin") {
      throw new Error("O perfil foi encontrado, mas a função retornada é '" + (data.role || "vazia") + "'. ID: " + data.id);
    }

    return true;
  }
  async function loadProducts() {
    setMessage(dashboardMessage, "Atualizando catálogo...", true);
    const {data, error} = await client.from("products").select("*").order("updated_at", {ascending:false});
    if (error) throw error;
    currentProducts = data || [];
    el("stat-total").textContent = currentProducts.length;
    el("stat-published").textContent = currentProducts.filter(p=>p.status==="published").length;
    el("stat-drafts").textContent = currentProducts.filter(p=>p.status==="draft").length;
    const tbody = el("products-body");
    if (!currentProducts.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Nenhum produto cadastrado. Toque em “Novo produto” para começar.</td></tr>';
    } else {
      tbody.innerHTML = currentProducts.map(p => {
        const status = p.status === "published" ? "Publicado" : p.status === "archived" ? "Arquivado" : "Rascunho";
        const date = new Date(p.updated_at).toLocaleDateString("pt-BR");
        return '<tr><td><span class="product-name-cell">'+escapeHtml(p.name)+'</span><span class="product-sub">'+escapeHtml(p.category || "Sem categoria")+'</span></td><td>'+money(p.price_cents)+'</td><td><span class="status-pill status-'+escapeHtml(p.status)+'">'+status+'</span></td><td>'+date+'</td><td><div class="row-actions"><button type="button" data-edit="'+p.id+'">Editar</button><button type="button" data-delete="'+p.id+'">Excluir</button></div></td></tr>';
      }).join("");
    }
    setMessage(dashboardMessage, "Catálogo atualizado.", true);
  }
  async function uploadIfSelected(inputId, bucket, folder, maxMb) {
    const file = el(inputId).files[0];
    if (!file) return null;
    if (file.size > maxMb * 1024 * 1024) {
      throw new Error("O arquivo excede o limite de " + maxMb + " MB.");
    }
    if (bucket === "infrazia-covers" && !["image/jpeg","image/png","image/webp"].includes(file.type)) {
      throw new Error("A capa deve estar em JPG, PNG ou WebP.");
    }
    const safeName = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9._-]/g,"-");
    const path = folder + "/" + crypto.randomUUID() + "-" + safeName;
    const {error} = await client.storage.from(bucket).upload(path, file, {upsert:false,contentType:file.type || "application/octet-stream"});
    if (error) throw error;
    return path;
  }
  function resetForm() {
    productForm.reset();
    el("product-id").value = "";
    el("product-price").value = "0";
    el("dialog-title").textContent = "Novo produto";
    el("current-cover-preview").removeAttribute("src");
    el("current-cover-preview").hidden = true;
    el("remove-cover-button").hidden = true;
    setMessage(el("form-message"), "");
  }
  function openNewProduct() {
    resetForm();
    dialog.showModal();
  }
  function openEditProduct(id) {
    const p = currentProducts.find(item=>item.id===id);
    if (!p) return;
    resetForm();
    el("dialog-title").textContent = "Editar produto";
    el("product-id").value = p.id;
    el("product-name").value = p.name;
    el("product-slug").value = p.slug;
    el("product-short").value = p.short_description || "";
    el("product-description").value = p.description || "";
    el("product-price").value = (p.price_cents/100).toFixed(2);
    el("product-category").value = p.category || "";
    el("product-status").value = p.status;
    const coverPreview = el("current-cover-preview");
    const removeCoverButton = el("remove-cover-button");
    if (p.cover_path) {
      coverPreview.src = client.storage.from("infrazia-covers").getPublicUrl(p.cover_path).data.publicUrl;
      coverPreview.hidden = false;
      removeCoverButton.hidden = false;
    } else {
      coverPreview.removeAttribute("src");
      coverPreview.hidden = true;
      removeCoverButton.hidden = true;
    }
    dialog.showModal();
  }
  async function removeProductCover() {
    const id = el("product-id").value;
    const product = currentProducts.find(p => p.id === id);
    if (!product || !product.cover_path) return;
    if (!confirm('Remover a capa atual de "' + product.name + '"? A imagem será removida do Storage e do cadastro deste produto.')) return;
    const button = el("remove-cover-button");
    button.disabled = true;
    try {
      const oldPath = product.cover_path;
      const {error: updateError} = await client.from("products").update({cover_path:null,updated_at:new Date().toISOString()}).eq("id",id);
      if (updateError) throw updateError;
      const {error: storageError} = await client.storage.from("infrazia-covers").remove([oldPath]);
      await loadProducts();
      dialog.close();
      if (storageError) setMessage(dashboardMessage,"Capa removida do cadastro no banco, mas não foi possível apagar o arquivo do Storage: " + storageError.message);
      else setMessage(dashboardMessage,"Capa removida do banco e do armazenamento.",true);
    } catch (error) {
      setMessage(el("form-message"),"Não foi possível remover a capa: " + (error.message || "erro desconhecido"));
    } finally {
      button.disabled = false;
    }
  }
  async function saveProduct(event) {
    event.preventDefault();
    const button = el("save-product");
    button.disabled = true;
    button.textContent = "Salvando...";
    try {
      const id = el("product-id").value || null;
      const existing = currentProducts.find(p=>p.id===id);
      const coverPath = await uploadIfSelected("cover-file","infrazia-covers","covers",5);
      const downloadPath = await uploadIfSelected("download-file","infrazia-products","downloads",25);
      const price = Number(el("product-price").value);
      if (!Number.isFinite(price) || price < 0) throw new Error("Informe um preço válido.");
      const payload = {
        name:el("product-name").value.trim(),
        slug:slugify(el("product-slug").value || el("product-name").value),
        short_description:el("product-short").value.trim() || null,
        description:el("product-description").value.trim() || null,
        price_cents:Math.round(price*100),
        category:el("product-category").value.trim() || null,
        status:el("product-status").value,
        cover_path:coverPath || existing?.cover_path || null,
        download_path:downloadPath || existing?.download_path || null,
        updated_at:new Date().toISOString()
      };
      if (!payload.name || !payload.slug) throw new Error("Nome e endereço do produto são obrigatórios.");
      const result = id
        ? await client.from("products").update(payload).eq("id",id)
        : await client.from("products").insert(payload);
      if (result.error) throw result.error;

      // Ao substituir arquivos, limpa as versões antigas somente depois de confirmar o salvamento no banco.
      const cleanupErrors = [];
      if (id && coverPath && existing?.cover_path && existing.cover_path !== coverPath) {
        const {error} = await client.storage.from("infrazia-covers").remove([existing.cover_path]);
        if (error) cleanupErrors.push("capa antiga: " + error.message);
      }
      if (id && downloadPath && existing?.download_path && existing.download_path !== downloadPath) {
        const {error} = await client.storage.from("infrazia-products").remove([existing.download_path]);
        if (error) cleanupErrors.push("arquivo antigo: " + error.message);
      }
      dialog.close();
      resetForm();
      await loadProducts();
      setMessage(dashboardMessage,cleanupErrors.length
        ? "Produto salvo, mas houve falha ao limpar " + cleanupErrors.join("; ") + "."
        : "Produto salvo com sucesso. A loja usa os dados atualizados do banco.",!cleanupErrors.length);
    } catch(error) {
      setMessage(el("form-message"),error.message || "Não foi possível salvar o produto.");
    } finally {
      button.disabled = false;
      button.textContent = "Salvar produto";
    }
  }
  async function deleteProduct(id) {
    const p = currentProducts.find(item=>item.id===id);
    if (!p || !confirm('Excluir definitivamente "'+p.name+'"? O cadastro será removido do banco e os arquivos de capa e download serão apagados do armazenamento. Esta ação não pode ser desfeita.')) return;
    try {
      setMessage(dashboardMessage,"Excluindo produto e arquivos...",true);
      // Primeiro remove o registro: o produto desaparece imediatamente do banco e do catálogo.
      const {error: dbError} = await client.from("products").delete().eq("id",id);
      if (dbError) throw dbError;

      // Depois limpa os objetos vinculados. Histórico de pedidos é preservado pela relação ON DELETE SET NULL.
      const cleanupErrors = [];
      if (p.cover_path) {
        const {error} = await client.storage.from("infrazia-covers").remove([p.cover_path]);
        if (error) cleanupErrors.push("capa: " + error.message);
      }
      if (p.download_path) {
        const {error} = await client.storage.from("infrazia-products").remove([p.download_path]);
        if (error) cleanupErrors.push("arquivo digital: " + error.message);
      }
      await loadProducts();
      if (cleanupErrors.length) {
        setMessage(dashboardMessage,"Produto excluído do banco. Atenção: não foi possível apagar " + cleanupErrors.join("; ") + ".",false);
      } else {
        setMessage(dashboardMessage,"Produto excluído do banco e arquivos removidos do armazenamento.",true);
      }
    } catch(error) {
      setMessage(dashboardMessage,"Não foi possível excluir o produto: " + (error.message || "erro desconhecido"));
    }
  }

  function showSection(section) {
    const analytics = section === "analytics";
    el("analytics-section").hidden = !analytics;
    el("products-section").hidden = analytics;
    document.querySelectorAll(".side-link[data-section]").forEach(button => {
      button.classList.toggle("active",button.dataset.section===section);
    });
  }
  const fmtNumber = value => new Intl.NumberFormat("pt-BR").format(Number(value)||0);
  function renderRankList(id,rows,empty) {
    const node=el(id);
    if(!rows||!rows.length){node.innerHTML='<p class="empty-cell">'+empty+'</p>';return;}
    node.innerHTML=rows.map(row=>'<div class="rank-row"><span class="rank-name" title="'+escapeHtml(row.name)+'">'+escapeHtml(row.name)+'</span><strong class="rank-value">'+fmtNumber(row.value)+'</strong></div>').join("");
  }
  function renderAnalyticsData(data) {
    el("an-visitors-today").textContent=fmtNumber(data.visitors_today);
    el("an-visitors-30d").textContent=fmtNumber(data.visitors_30d);
    el("an-bot-visitors").textContent=fmtNumber(data.bot_visitors_30d);
    el("an-bot-events").textContent=fmtNumber(data.bot_events_30d);
    el("an-visitors-now").textContent=fmtNumber(data.visitors_now);
    el("an-page-views").textContent=fmtNumber(data.page_views_30d);
    el("an-product-views").textContent=fmtNumber(data.product_views_30d);
    el("an-paid-orders").textContent=fmtNumber(data.paid_orders_30d);
    el("an-pending-orders").textContent=fmtNumber(data.pending_orders);
    el("an-revenue").textContent=money(data.revenue_cents_30d);
    el("an-conversion").textContent="Conversão estimada: "+(Number(data.conversion_rate)||0).toLocaleString("pt-BR",{maximumFractionDigits:2})+"%";
    const days=data.daily||[];
    const max=Math.max(1,...days.map(x=>Number(x.visitors)||0));
    el("analytics-daily").innerHTML=days.map(day=>{
      const value=Number(day.visitors)||0;
      const height=Math.max(3,Math.round(value/max*100));
      return '<div class="daily-column"><span class="daily-value">'+fmtNumber(value)+'</span><div class="daily-bar-wrap"><div class="daily-bar" style="height:'+height+'%"></div></div><span class="daily-label">'+escapeHtml(day.day)+'</span></div>';
    }).join("");
    renderRankList("analytics-products",data.products,"Nenhuma visualização de produto registrada.");
    renderRankList("analytics-sources",data.sources,"Nenhuma campanha identificada por UTM.");
    renderRankList("analytics-pages",data.pages,"Nenhuma página registrada.");
    renderRankList("analytics-devices",data.devices,"Ainda não há dados de dispositivos.");
    const countryNames = {BR:"Brasil",US:"Estados Unidos",PT:"Portugal",AR:"Argentina",CL:"Chile",MX:"México",ES:"Espanha",DE:"Alemanha",FR:"França",GB:"Reino Unido",CA:"Canadá",IT:"Itália",JP:"Japão"};
    const countryRows = rows => (rows || []).map(row => ({...row,name:countryNames[row.name] || row.name}));
    const stateNames = {CA:"Califórnia",SP:"São Paulo",NY:"Nova York",TX:"Texas",FL:"Flórida",WA:"Washington",ON:"Ontário",BC:"Colúmbia Britânica"};
    const stateRows = rows => (rows || []).map(row => ({...row,name:stateNames[row.name] || row.name}));
    renderRankList("analytics-countries",countryRows(data.countries),"Localização ainda não disponível.");
    renderRankList("analytics-states",stateRows(data.states),"Localização ainda não disponível.");
    renderRankList("analytics-cities",data.cities,"Localização ainda não disponível.");
    renderRankList("analytics-bots",data.bots,"Nenhum bot identificado neste período.");

  }

  function restoreAnalyticsCache() {
    try {
      const raw = localStorage.getItem("infrazia_admin_analytics_cache");
      if (!raw) return false;
      const cached = JSON.parse(raw);
      if (!cached || !cached.data || Date.now() - Number(cached.savedAt || 0) > 7*24*60*60*1000) return false;
      renderAnalyticsData(cached.data);
      setMessage(el("analytics-message"),"Exibindo os últimos indicadores salvos enquanto atualizamos os dados.",true);
      return true;
    } catch (error) {
      console.warn("INFRAZIA: não foi possível restaurar o cache de Analytics.",error);
      return false;
    }
  }

  async function loadAnalytics() {
    const message=el("analytics-message");
    setMessage(message,"Atualizando indicadores...",true);
    const {data:{session}}=await client.auth.getSession();
    if(!session) throw new Error("Sua sessão expirou. Entre novamente.");
    const response=await fetch("/api/admin-analytics",{
      headers:{Authorization:"Bearer "+session.access_token,"x-supabase-apikey":cfg.publishableKey},
      signal: AbortSignal.timeout(20000)
    });
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||"Falha ao consultar analytics.");
    renderAnalyticsData(data);
    try {
      localStorage.setItem("infrazia_admin_analytics_cache",JSON.stringify({savedAt:Date.now(),data}));
    } catch (error) {
      console.warn("INFRAZIA: não foi possível salvar o cache de Analytics.",error);
    }
    setMessage(message,"Dados atualizados. Período: últimos 30 dias.",true);
  }

  if (!window.supabase || !hasConfig) {
    showLogin("A configuração pública do Supabase ainda não foi concluída. O painel está preparado, mas falta inserir a chave publishable do projeto.");
    loginForm.addEventListener("submit", e=>e.preventDefault());
    return;
  }
  client = window.supabase.createClient(cfg.url,cfg.publishableKey);
  restoreAnalyticsCache();

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = loginForm.querySelector("button[type=submit]");
    button.disabled = true;
    setMessage(loginMessage,"Validando acesso...",true);
    try {
      const {data,error} = await client.auth.signInWithPassword({email:el("email").value.trim(),password:el("password").value});
      if (error) throw error;
      await requireAdmin(data.session);
      showDashboard(data.session.user.email);
      showSection("analytics");
      await loadProducts();
      loadAnalytics().catch(error=>setMessage(el("analytics-message"),error.message));
    } catch(error) {
      showLogin(error.message || "Não foi possível entrar.");
    } finally {
      button.disabled = false;
    }
  });
  el("logout-button").addEventListener("click",async()=>{await client.auth.signOut();showLogin("Você saiu do painel.");});
  document.querySelectorAll(".side-link[data-section]").forEach(button=>button.addEventListener("click",()=>showSection(button.dataset.section)));
  el("analytics-refresh").addEventListener("click", async () => {
    const button = el("analytics-refresh");
    if (button.disabled) return;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "↻ Atualizando...";
    setMessage(el("analytics-message"), "Solicitando atualização dos indicadores...", true);
    try {
      await loadAnalytics();
    } catch (error) {
      console.error("INFRAZIA: falha ao atualizar Analytics", error);
      setMessage(el("analytics-message"), error.message || "Não foi possível atualizar os indicadores.");
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });
  el("new-product-button").addEventListener("click",openNewProduct);
  el("close-dialog").addEventListener("click",()=>dialog.close());
  el("cancel-product").addEventListener("click",()=>dialog.close());
  el("refresh-button").addEventListener("click",()=>loadProducts().catch(e=>setMessage(dashboardMessage,e.message)));
  el("product-name").addEventListener("input",()=>{if(!el("product-id").value)el("product-slug").value=slugify(el("product-name").value);});
  el("products-body").addEventListener("click",event=>{
    const edit=event.target.closest("[data-edit]");
    const del=event.target.closest("[data-delete]");
    if(edit)openEditProduct(edit.dataset.edit);
    if(del)deleteProduct(del.dataset.delete);
  });
  productForm.addEventListener("submit",saveProduct);
  el("remove-cover-button").addEventListener("click",removeProductCover);

  client.auth.getSession().then(async({data,error})=>{
    if(error || !data.session) return showLogin();
    try { await requireAdmin(data.session); showDashboard(data.session.user.email); showSection("analytics"); await loadProducts(); loadAnalytics().catch(error=>setMessage(el("analytics-message"),error.message)); }
    catch(e){showLogin(e.message);}
  });
})();