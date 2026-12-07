const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
if (toggle && nav) {
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  });
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }));
}
document.querySelectorAll('[data-message]').forEach(link => {
  const message = encodeURIComponent(link.dataset.message);
  link.href = `https://wa.me/5514996356322?text=${message}`;
  link.target = '_blank';
  link.rel = 'noopener';
});
document.getElementById('year').textContent = new Date().getFullYear();
