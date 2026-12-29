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
      const option = Array.from(select?.options || []).find(item => item.textContent === link.dataset.service || item.value === link.dataset.service);
      if (option) select.value = option.value;
    });
  });

  const phone = document.getElementById('client-phone');
  if (phone) phone.addEventListener('input', () => {
    const digits = phone.value.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 2) phone.value = digits ? '(' + digits : '';
    else if (digits.length <= 7) phone.value = '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
    else phone.value = '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
  });
  if (!form) return;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const digits = String(data.get('phone') || '').replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      status.textContent = 'Informe um número de WhatsApp válido com DDD.';
      phone.focus();
      return;
    }
    const whatsappWindow = window.open("about:blank", "_blank");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Registrando solicitação...';
    status.textContent = 'Estamos registrando seu chamado com segurança.';
    try {
      const response = await fetch('/api/support-request', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({
          name:String(data.get('name') || '').trim(),
          phone:digits,
          service:String(data.get('service') || ''),
          device:String(data.get('device') || '').trim(),
          problem:String(data.get('problem') || '').trim(),
          weekday:String(data.get('weekday') || ''),
          time:String(data.get('time') || '')
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Não foi possível registrar sua solicitação.');
      const lines = [
        'Olá! Acabei de registrar uma solicitação de atendimento na INFRAZIA.',
        '',
        '*Protocolo:* #' + result.ticket_number,
        '*Nome:* ' + String(data.get('name') || '').trim(),
        '*Meu WhatsApp:* ' + String(data.get('phone') || '').trim(),
        '*Serviço:* ' + String(data.get('service') || ''),
        '*Equipamento/sistema:* ' + (String(data.get('device') || '').trim() || 'Não informado'),
        '*Descrição:* ' + String(data.get('problem') || '').trim(),
        '*Dia preferido:* ' + String(data.get('weekday') || ''),
        '*Faixa de horário:* ' + String(data.get('time') || ''),
        '',
        'Aguardo avaliação do escopo e orçamento. Sei que o atendimento ocorre de segunda a sexta, após 17h30, mediante confirmação.'
      ];
      status.textContent = 'Solicitação registrada com protocolo #' + result.ticket_number + '. Abrindo o WhatsApp para confirmar o contato.';
      const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
      if (whatsappWindow) whatsappWindow.location.href = url;
      else status.textContent += " Se o WhatsApp não abrir, entre em contato pelo número informado no site.";
      form.reset();
    } catch (error) {
      if (whatsappWindow) whatsappWindow.close();
      status.textContent = error.message || 'Falha ao registrar. Tente novamente.';
    } finally {
      button.disabled = false;
      button.textContent = 'Preparar solicitação no WhatsApp ↗';
    }
  });
})();
