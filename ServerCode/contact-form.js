(() => {
  'use strict';
  const form = document.getElementById('contact-form');
  const submit = form.querySelector('button[type=submit]');
  const status = form.querySelector('[role=status]');
  let pending = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending) return;
    if (!['https://www.brewersbasketball.it','https://brewersbasketball.it'].includes(location.origin)) {
      status.textContent = 'In questa anteprima il modulo non invia messaggi. Puoi scriverci via email.';
      return;
    }
    pending = true;
    submit.disabled = true;
    status.textContent = 'Invio in corso…';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(form)),
        headers: {Accept: 'application/json'},
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(15000)
      });
      if (response.status === 402) {
        status.textContent = 'Il modulo ha raggiunto il limite mensile. Scrivici via email.';
      } else if (response.status === 429) {
        status.textContent = 'Troppi invii in poco tempo. Attendi prima di riprovare o scrivici via email.';
      } else if (response.status === 413 || response.status === 422) {
        status.textContent = 'Il modulo non ha accettato questi dati. Controlla i campi o scrivici via email.';
      } else if (response.ok && (await response.json()).ok === true) {
        form.reset();
        status.textContent = 'Messaggio ricevuto. Grazie per averci scritto.';
      } else {
        status.textContent = 'Il modulo al momento non è disponibile. Scrivici via email.';
      }
    } catch {
      status.textContent = 'Non abbiamo potuto confermare l’invio. Scrivici via email se non ricevi risposta.';
    } finally {
      pending = false;
      submit.disabled = false;
    }
  });
})();
