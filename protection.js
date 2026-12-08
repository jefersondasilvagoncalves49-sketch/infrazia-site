(() => {
  "use strict";

  // Proteção dissuasiva: não substitui controles de segurança no servidor.
  const style = document.createElement("style");
  style.id = "infrazia-copy-protection";
  style.textContent = `
    body, body * {
      -webkit-user-select: none !important;
      user-select: none !important;
      -webkit-touch-callout: none;
    }
    input, textarea, select, option, [contenteditable="true"],
    [contenteditable=""], .allow-copy {
      -webkit-user-select: text !important;
      user-select: text !important;
      -webkit-touch-callout: default;
    }
    img { -webkit-user-drag: none !important; }
  `;
  document.head.appendChild(style);

  const isEditable = (node) => {
    if (!node || !node.closest) return false;
    return Boolean(node.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .allow-copy'));
  };

  document.addEventListener("contextmenu", (event) => {
    if (!isEditable(event.target)) event.preventDefault();
  }, true);

  document.addEventListener("dragstart", (event) => {
    if (event.target && event.target.closest && event.target.closest("img")) {
      event.preventDefault();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    if (isEditable(event.target)) return;

    const key = String(event.key || "").toLowerCase();
    const command = event.ctrlKey || event.metaKey;

    // Atalhos comuns de copiar, salvar, imprimir e abrir o código-fonte.
    if (command && ["c", "x", "s", "u", "p"].includes(key)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    // Atalhos comuns para abrir ferramentas de desenvolvedor.
    if (event.key === "F12" ||
        (command && event.shiftKey && ["i", "j", "c"].includes(key))) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  document.addEventListener("copy", (event) => {
    if (!isEditable(document.activeElement)) event.preventDefault();
  }, true);
  document.addEventListener("cut", (event) => {
    if (!isEditable(document.activeElement)) event.preventDefault();
  }, true);
})();
