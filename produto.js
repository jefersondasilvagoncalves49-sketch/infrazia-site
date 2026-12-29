(function setupProductImageLightbox(){
  const dialog=document.getElementById("image-lightbox");
  const modalImage=document.getElementById("image-lightbox-image");
  const caption=document.getElementById("image-lightbox-caption");
  const trigger=document.getElementById("product-cover-trigger");
  if(dialog&&modalImage&&trigger){
    const close=()=>{dialog.close();modalImage.classList.remove("is-zoomed");};
    dialog.querySelector(".image-lightbox-close")?.addEventListener("click",close);
    dialog.addEventListener("click",event=>{if(event.target===dialog)close();});
    modalImage.addEventListener("click",()=>modalImage.classList.toggle("is-zoomed"));
    trigger.addEventListener("click",()=>{
      const image=document.getElementById("product-cover");
      if(!image?.src)return;
      modalImage.src=image.currentSrc||image.src;modalImage.alt=image.alt||"Imagem do produto";
      if(caption)caption.textContent=image.alt||"Visualização do produto";
      modalImage.classList.remove("is-zoomed");dialog.showModal();
    });
  }
})();

(async function(){
  const $=id=>document.getElementById(id);
  const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money=cents=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((Number(cents)||0)/100);
  const year=$("year"); if(year) year.textContent=new Date().getFullYear();
  const showError=()=>{$("product-loading").hidden=true;$("product-error").hidden=false;};
  try{
    const cfg=window.INFRAZIA_SUPABASE||{};
    if(!window.supabase||!cfg.url||!cfg.publishableKey) throw new Error("Configuração indisponível");
    const id=new URLSearchParams(window.location.search).get("id");
    if(!id) throw new Error("Produto não informado");
    const client=window.supabase.createClient(cfg.url,cfg.publishableKey);
    const {data,error}=await client.from("products").select("id,name,slug,short_description,description,price_cents,category,cover_path,status").eq("id",id).eq("status","published").maybeSingle();
    if(error||!data) throw error||new Error("Produto não encontrado");
    const description=data.description||data.short_description||"Produto digital INFRAZIA.";
    $("product-breadcrumb-name").textContent=data.name||"Produto";
    $("product-category").textContent=data.category||"PRODUTO DIGITAL";
    $("product-name").textContent=data.name||"Produto";
    $("product-description").textContent=description;
    $("product-price").textContent=money(data.price_cents);
    document.title=(data.name||"Produto")+" | INFRAZIA Technologies";
    if(window.INFRAZIA_ANALYTICS) window.INFRAZIA_ANALYTICS.productView(data);
    const buyButton=$("product-buy");
    buyButton.addEventListener("click", async event=>{
      event.preventDefault();
      const email=$("buyer-email").value.trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
        $("buy-message").textContent="Informe um e-mail válido para receber o acesso ao produto.";
        $("buyer-email").focus();
        return;
      }
      if(window.INFRAZIA_ANALYTICS) window.INFRAZIA_ANALYTICS.buyClick(data);
      buyButton.disabled=true;
      buyButton.textContent="Preparando pagamento...";
      $("buy-message").textContent="Conectando à InfinitePay com segurança.";
      try{
        const response=await fetch("/api/create-checkout",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({product_id:data.id,email})
        });
        const result=await response.json();
        if(!response.ok||!result.checkout_url) throw new Error(result.error||"Não foi possível iniciar o pagamento.");
        window.location.href=result.checkout_url;
      }catch(error){
        $("buy-message").textContent=error.message||"Falha ao iniciar o pagamento. Tente novamente.";
        buyButton.disabled=false;
        buyButton.innerHTML="Comprar agora <span>↗</span>";
      }
    });
    if(data.cover_path){
      const url=client.storage.from("infrazia-covers").getPublicUrl(data.cover_path).data.publicUrl;
      if(url){$("product-cover").src=url;$("product-cover").alt="Capa de "+(data.name||"produto");}
      else $("product-cover-wrap").hidden=true;
    }else $("product-cover-wrap").hidden=true;
    $("product-loading").hidden=true;$("product-content").hidden=false;
  }catch(error){console.error("INFRAZIA: erro ao carregar produto.",error);showError();}
})();