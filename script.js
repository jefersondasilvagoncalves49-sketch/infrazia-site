const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');

function closeMenu() {
  if (!toggle || !nav) return;
  nav.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Abrir menu');
}

if (toggle && nav) {
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  });

  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });

  document.addEventListener('click', event => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
  });
}

document.querySelectorAll('[data-message]').forEach(link => {
  const message = encodeURIComponent(link.dataset.message);
  link.href = `https://wa.me/5514996356322?text=${message}`;
  link.target = '_blank';
  link.rel = 'noopener';
});

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();


// Catálogo público e capa da página do produto usam a mesma origem: Supabase.
(async function loadPublicProducts() {
  const container = document.querySelector(".product-stack");
  const detailCover = document.querySelector(".grafana-cover-preview img");
  const cfg = window.INFRAZIA_SUPABASE || {};
  if ((!container && !detailCover) || !window.supabase || !cfg.url || !cfg.publishableKey) return;

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = cents => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents || 0) / 100);
  try {
    const client = window.supabase.createClient(cfg.url, cfg.publishableKey);
    const { data, error } = await client
      .from("products")
      .select("id,name,slug,short_description,description,price_cents,category,cover_path")
      .eq("status", "published")
      .order("updated_at", { ascending: false });
    if (error) throw error;
    if (!data || !data.length) {
      if (container) container.innerHTML = '<article class="product-card"><div class="product-card-icon">⌁</div><div><span class="product-status">CATÁLOGO INFRAZIA</span><h3>Novos produtos em breve.</h3><p>Estamos preparando novidades para você.</p></div></article>';
      if (detailCover) {
        const preview = detailCover.closest(".product-preview");
        if (preview) preview.hidden = true;
      }
      return;
    }

    // A página do Kit Grafana acompanha automaticamente a capa cadastrada no painel.
    if (detailCover) {
      const grafanaProduct = data.find(product =>
        /grafana/i.test(product.name || "") || /grafana/i.test(product.slug || "")
      );
      const preview = detailCover.closest(".product-preview");
      if (grafanaProduct && grafanaProduct.cover_path) {
        const coverUrl = client.storage.from("infrazia-covers").getPublicUrl(grafanaProduct.cover_path).data.publicUrl;
        if (coverUrl) {
          detailCover.src = coverUrl;
          detailCover.alt = "Capa de " + (grafanaProduct.name || "Kit Grafana");
          if (preview) preview.hidden = false;
        }
      } else if (preview) {
        preview.hidden = true;
      }
    }

    if (!container) return;
    container.innerHTML = data.map(product => {
      const imageUrl = product.cover_path
        ? client.storage.from("infrazia-covers").getPublicUrl(product.cover_path).data.publicUrl
        : "";
      const image = imageUrl
        ? '<img class="store-product-image" src="' + escapeHtml(imageUrl) + '" alt="Capa de ' + escapeHtml(product.name) + '" loading="lazy">'
        : '<div class="product-card-icon" aria-hidden="true">▥</div>';
      const description = product.short_description || product.description || "Produto digital INFRAZIA.";
      const grafanaText = [product.name, product.slug, product.category, product.short_description, product.description].filter(Boolean).join(" ");
      const isGrafana = /grafana|zabbix|template|dashboard|monitoramento|observabilidade/i.test(grafanaText);
      const detailHref = isGrafana ? "/grafana-infraestrutura-kit" : "https://wa.me/5514996356322?text=" + encodeURIComponent("Olá! Tenho interesse no produto " + product.name + " da INFRAZIA.");
      const actionLabel = isGrafana ? "Comprar" : "Consultar produto";
      return '<article class="product-card store-product-card" data-category="' + escapeHtml(product.category || "Produto digital") + '">' + image +
        '<div class="store-product-copy"><span class="product-status">' + escapeHtml(product.category || "PRODUTO DIGITAL") + '</span>' +
        '<h3>' + escapeHtml(product.name) + '</h3><p>' + escapeHtml(description) + '</p><strong class="store-product-price">' + money(product.price_cents) + '</strong><a class="' + (isGrafana ? 'button button-primary store-buy-button' : 'text-link') + '" href="' + escapeHtml(detailHref) + '"' + (isGrafana ? '' : ' target="_blank" rel="noopener"') + '>' + actionLabel + ' <span>↗</span></a></div>' +
        '<span class="product-arrow" aria-hidden="true">↗</span></article>';
    }).join("");
  } catch (error) {
    console.error("INFRAZIA: não foi possível carregar o catálogo público.", error);
  }
})();
