
function setupImageLightbox(selector) {
  const dialog = document.getElementById('image-lightbox');
  const modalImage = document.getElementById('image-lightbox-image');
  const caption = document.getElementById('image-lightbox-caption');
  if (!dialog || !modalImage) return;
  const close = () => { dialog.close(); modalImage.classList.remove('is-zoomed'); };
  dialog.querySelector('.image-lightbox-close')?.addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  modalImage.addEventListener('click', () => modalImage.classList.toggle('is-zoomed'));
  document.addEventListener('click', event => {
    const trigger = event.target.closest(selector);
    if (!trigger) return;
    const image = trigger.matches('img') ? trigger : trigger.querySelector('img');
    if (!image || !image.src) return;
    modalImage.src = image.currentSrc || image.src;
    modalImage.alt = image.alt || 'Imagem do produto';
    if (caption) caption.textContent = image.alt || 'Visualização do produto';
    modalImage.classList.remove('is-zoomed');
    dialog.showModal();
  });
}

setupImageLightbox('.store-product-image-trigger');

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
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
  });
}

document.querySelectorAll('[data-message]').forEach(link => {
  link.href = `https://wa.me/5514996356322?text=${encodeURIComponent(link.dataset.message)}`;
  link.target = '_blank';
  link.rel = 'noopener';
});

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

// Catálogo público: a vitrine usa exclusivamente produtos publicados no Supabase.
(async function loadPublicProducts() {
  const container = document.querySelector('.product-stack');
  const detailCover = document.querySelector('.grafana-cover-preview img');
  const countLabel = document.getElementById('storefront-count');
  const cfg = window.INFRAZIA_SUPABASE || {};
  if ((!container && !detailCover) || !window.supabase || !cfg.url || !cfg.publishableKey) return;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
  const money = cents => new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: 'BRL'
  }).format((Number(cents) || 0) / 100);

  try {
    const client = window.supabase.createClient(cfg.url, cfg.publishableKey);
    window.__infraziaSupabaseClient = client;
    const { data, error } = await client
      .from('products')
      .select('id,name,slug,short_description,description,price_cents,category,cover_path')
      .eq('status', 'published')
      .order('updated_at', { ascending: false });
    if (error) throw error;

    if (!data || !data.length) {
      if (container) container.innerHTML = '<div class="store-empty"><span class="product-status">INFRAZIA LAB</span><h3>Novas soluções estão a caminho.</h3><p>Estamos preparando novos recursos digitais. Fale com a nossa equipe para saber mais.</p><a class="button button-ghost" href="https://wa.me/5514996356322?text=Ol%C3%A1%21%20Quero%20saber%20sobre%20os%20pr%C3%B3ximos%20lan%C3%A7amentos%20da%20INFRAZIA.">Conversar com a INFRAZIA ↗</a></div>';
      if (countLabel) countLabel.textContent = 'Novidades em breve';
      if (detailCover) {
        const preview = detailCover.closest('.product-preview');
        if (preview) preview.hidden = true;
      }
      return;
    }

    if (countLabel) countLabel.textContent = data.length + (data.length === 1 ? ' produto disponível' : ' produtos disponíveis');
    if (container) container.classList.toggle('has-single-product', data.length === 1);

    // A página individual acompanha automaticamente a capa cadastrada no painel.
    if (detailCover) {
      const grafanaProduct = data.find(product =>
        /grafana/i.test(product.name || '') || /grafana/i.test(product.slug || '')
      );
      const preview = detailCover.closest('.product-preview');
      if (grafanaProduct && grafanaProduct.cover_path) {
        const coverUrl = client.storage.from('infrazia-covers').getPublicUrl(grafanaProduct.cover_path).data.publicUrl;
        if (coverUrl) {
          detailCover.src = coverUrl;
          detailCover.alt = 'Capa de ' + (grafanaProduct.name || 'Kit Grafana');
          if (preview) preview.hidden = false;
        }
      } else if (preview) {
        preview.hidden = true;
      }
    }

    if (!container) return;
    container.innerHTML = data.map(product => {
      const imageUrl = product.cover_path
        ? client.storage.from('infrazia-covers').getPublicUrl(product.cover_path).data.publicUrl
        : '';
      const media = imageUrl
        ? '<div class="store-product-media"><button type="button" class="store-product-image-trigger" aria-label="Ampliar imagem de ' + escapeHtml(product.name) + '"><img class="store-product-image" src="' + escapeHtml(imageUrl) + '" alt="Capa de ' + escapeHtml(product.name) + '" loading="lazy" decoding="async"><span class="cover-expand-hint">Ampliar imagem ↗</span></button></div>'
        : '<div class="store-product-media store-product-placeholder"><span>INFRAZIA</span><b>LAB</b></div>';
      const description = product.short_description || product.description || 'Solução digital para profissionais de tecnologia.';
      const detailHref = '/produto?id=' + encodeURIComponent(product.id);
      const category = product.category || 'Produto digital';
      return '<article class="store-product-card">' + media +
        '<div class="store-product-copy"><span class="product-status">' + escapeHtml(category) + '</span>' +
        '<h3>' + escapeHtml(product.name) + '</h3><p>' + escapeHtml(description) + '</p>' +
        '<div class="store-product-bottom"><strong class="store-product-price">' + money(product.price_cents) + '</strong>' +
        '<a class="store-buy-button" href="' + escapeHtml(detailHref) + '">Conhecer produto <span>↗</span></a></div></div></article>';
    }).join('');
  } catch (error) {
    console.error('INFRAZIA: não foi possível carregar o catálogo público.', error);
    if (container) container.innerHTML = '<div class="store-empty"><h3>Não foi possível carregar o catálogo.</h3><p>Tente novamente em instantes.</p></div>';
  }
})();
