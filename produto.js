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
    const message="Olá! Quero comprar o produto "+(data.name||"")+" da INFRAZIA. Valor anunciado: "+money(data.price_cents)+".";
    $("product-buy").href="https://wa.me/5514996356322?text="+encodeURIComponent(message);
    if(data.cover_path){
      const url=client.storage.from("infrazia-covers").getPublicUrl(data.cover_path).data.publicUrl;
      if(url){$("product-cover").src=url;$("product-cover").alt="Capa de "+(data.name||"produto");}
      else $("product-cover-wrap").hidden=true;
    }else $("product-cover-wrap").hidden=true;
    $("product-loading").hidden=true;$("product-content").hidden=false;
  }catch(error){console.error("INFRAZIA: erro ao carregar produto.",error);showError();}
})();