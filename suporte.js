(() => {
  'use strict';

  const WHATSAPP_NUMBER = '5514996356322';
  const form = document.getElementById('support-form');
  const status = document.getElementById('form-status');
  const year = document.getElementById('current-year');

  if (year) year.textContent = String(new Date().getFullYear());

  document.querySelectorAll('[data-service]').forEach(link => {
    link.addEventListener('click', () => {
      const select = document.getElementById('service-type');
      if (select) {
        const requested = link.dataset.service;
        const option = Array.from(select.options).find(item => item.textContent === requested || item.value === requested);
        if (option) select.value = option.value;
      }
    });
  });

  const phone = document.getElementById('client-phone');
  if (phone) {
    phone.addEventListener('input', () => {
      const digits = phone.value.replace(/\D/g, '').slice(0, 11);
      if (digits.length <= 2) phone.value = digits ? '(' + digits : '';
      else if (digits.length <= 7) phone.value = '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
      else phone.value = '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
    });
  }

  if (!form) return;

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const digits = String(data.get('phone') || '').replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      status.textContent = 'Informe um número de WhatsApp válido com DDD.';
      phone.focus();
      return;
    }

    const lines = [
      'Olá! Quero solicitar um atendimento da INFRAZIA.',
      '',
      '*Nome:* ' + String(data.get('name') || '').trim(),
      '*Meu WhatsApp:* ' + String(data.get('phone') || '').trim(),
      '*Serviço:* ' + String(data.get('service') || ''),
      '*Equipamento/sistema:* ' + (String(data.get('device') || '').trim() || 'Não informado'),
      '*Descrição:* ' + String(data.get('problem') || '').trim(),
      '*Dia preferido:* ' + String(data.get('weekday') || ''),
      '*Faixa de horário:* ' + String(data.get('time') || ''),
      '',
      'Estou ciente de que o atendimento é de segunda a sexta, após 17h30, mediante confirmação de disponibilidade.',
      'Aguardo avaliação do escopo e orçamento antes do início.'
    ];

    const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
    status.textContent = 'Abrindo o WhatsApp com sua solicitação. Revise a mensagem e toque em enviar.';
    window.open(url, '_blank', 'noopener,noreferrer');
  });
})();
