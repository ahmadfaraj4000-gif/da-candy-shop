export async function mountPayment(session, verify, setBusy) {
  const panel = document.querySelector('#cardCheckout');
  const pay = panel.querySelector('[data-pay]');
  const message = panel.querySelector('[role=status]');
  if (session.complete) return verify(session.sessionId);
  panel.hidden = false;
  pay.disabled = true;
  const css = getComputedStyle(document.documentElement);
  const color = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const total = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(session.amountInCents / 100);
  panel.querySelector('[data-amount]').textContent = total;
  const checkout = Stripe(session.publishableKey).initCheckoutElementsSdk({
    clientSecret: session.clientSecret,
    elementsOptions: {
      fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap' }],
      appearance: {
        theme: 'night',
        variables: {
          colorPrimary: color('--brand-green', '#a4ed27'),
          colorBackground: color('--surface', '#111511'),
          colorText: color('--text', '#f4f1e8'),
          colorDanger: color('--danger', '#ff8e70'),
          colorTextSecondary: color('--muted', '#a8afa5'),
          focusOutline: '2px solid ' + color('--brand-green', '#a4ed27'),
          fontFamily: 'DM Sans, Arial, sans-serif',
          borderRadius: '8px',
          fontSizeBase: '16px'
        },
        rules: {
          '.AccordionItem': { borderColor: color('--checkout-field-border', '#748073') },
          '.Input': {
            padding: '12px',
            backgroundColor: color('--checkout-field', '#242b25'),
            border: '1px solid ' + color('--checkout-field-border', '#748073')
          },
          '.Input:focus': { borderColor: color('--brand-green', '#a4ed27') },
          '.Input--invalid': { borderColor: color('--danger', '#ff8e70') }
        }
      }
    }
  });
  const element = checkout.createPaymentElement();
  let timeout;
  const ready = new Promise((resolve, reject) => {
    element.on('ready', resolve);
    element.on('loaderror', event => reject(new Error(event.error?.message || 'Payment fields could not load.')));
    timeout = setTimeout(() => reject(new Error('Payment fields took too long to load. Please try again.')), 45000);
  });
  element.mount(panel.querySelector('[data-fields]'));
  let actions;
  try {
    [actions] = await Promise.all([checkout.loadActions().then(result => {
      if (result.type !== 'success') throw new Error(result.error.message);
      return result.actions;
    }), ready]);
  } finally {
    clearTimeout(timeout);
  }
  panel.inert = false;
  const email = panel.querySelector('input[type=email]');
  pay.textContent = 'Pay ' + total;
  message.textContent = '';
  pay.disabled = false;
  panel.onsubmit = async event => {
    event.preventDefault();
    if (pay.disabled || !panel.reportValidity()) return;
    pay.disabled = true;
    setBusy(true);
    message.classList.remove('card-error');
    pay.textContent = 'Processing…';
    message.textContent = 'Confirming payment…';
    let confirmed = false;
    try {
      const outcome = await actions.confirm({ email: email.value.trim(), redirect: 'if_required' });
      if (outcome.type === 'error') throw new Error(outcome.error.message);
      confirmed = true;
      await verify(session.sessionId);
    } catch (error) {
      message.textContent = error.message;
      message.classList.add('card-error');
      pay.textContent = 'Pay ' + total;
      pay.disabled = confirmed;
      setBusy(confirmed);
    }
  };

}
