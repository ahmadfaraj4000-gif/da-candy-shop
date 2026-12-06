import { attemptKey, backend, cartKey, closeAttempt, convex, draftKey, money, post, read, write } from './checkout-client.js';
import { mountPayment } from './storefront-payment.js?v=checkout-skeleton-1';

const params = new URLSearchParams(location.search);
const flow = params.get('flow') === 'counter' ? 'counter' : 'pickup';
const pickup = flow === 'pickup';
const key = attemptKey(flow);
const attempt = read(key);
const back = document.querySelector('#stepBack');
const message = document.querySelector('#paymentStatus');
const done = document.querySelector('#receiptDone');
const retry = document.querySelector('#retryCheckout');
const previousPage = pickup ? 'pickup.html' : 'landing-page.html';
back.href = previousPage;
back.textContent = pickup ? 'Back to pickup' : 'Back to amount';
const stack = document.querySelector('.payment-stack');
function finishLoading() {
  stack.setAttribute('aria-busy', 'false');
  document.querySelector('#checkoutSkeleton').hidden = true;
}
let busy = false;
function setBusy(value) {
  busy = value;
  back.setAttribute('aria-disabled', String(value));
}
back.addEventListener('click', async event => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  try {
    await closeAttempt(flow);
    location.assign(previousPage);
  } catch (error) {
    showError(error);
    setBusy(false);
  }
});
retry.onclick = () => location.reload();
function showError(error) {
  if (stack.getAttribute('aria-busy') === 'true') document.querySelector('#cardCheckout').hidden = true;
  finishLoading();
  message.textContent = error.message || 'Unable to load checkout.';
  message.classList.add('card-error');
  retry.hidden = false;
  message.focus();
}
async function verify(sessionId) {
  finishLoading();
  const orderId = params.get('orderId') || attempt?.orderId;
  const checkoutToken = attempt?.token;
  const url = new URL(location.href);
  url.search = new URLSearchParams({ flow, session_id: sessionId, ...(orderId ? { orderId } : {}) });
  history.replaceState(null, '', url);
  setBusy(true);
  document.querySelector('#cardCheckout').hidden = true;
  message.textContent = 'Checking payment…';
  for (let i = 0; i < 8; i++) {
    const record = pickup
      ? await convex('query', 'orders:getOrderConfirmation', { id: orderId, sessionId, checkoutToken })
      : await post(backend + '/confirm-in-store-payment-session', { sessionId, checkoutToken });
    if (pickup ? record?.sessionMatches && record.paymentStatus === 'paid' && record.paymentMethod === 'stripe' : record?.ok) {
      document.querySelector('#stepTitle').textContent = 'Payment received';
      message.textContent = pickup
        ? `Order ${record.orderNumber} · ${money(record.total)} paid. Pickup on ${record.pickupDate} at ${record.pickupTime} Eastern.`
        : `${money(record.amount)} paid. Show this receipt at the counter.`;
      if (attempt?.sessionId === sessionId && !attempt.received) {
        write(key, { token: checkoutToken, sessionId, orderId, received: true });
        if (pickup) {
          sessionStorage.removeItem(cartKey);
          sessionStorage.removeItem(draftKey);
          localStorage.removeItem('dcsActivePromo');
        } else {
          sessionStorage.removeItem('dcs-counter-details');
        }
      }
      back.hidden = true;
      done.href = pickup ? 'flower.html' : 'landing-page.html';
      done.textContent = pickup ? 'Return to shop' : 'Start another payment';
      done.hidden = false;
      message.focus();
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
  throw new Error('Payment has not been verified yet. Check again to update your receipt.');
}
async function start() {
  if (params.has('session_id')) return verify(params.get('session_id'));
  if (attempt?.received) return verify(attempt.sessionId);
  if (!attempt?.details) {
    finishLoading();
    message.textContent = pickup ? 'Choose your cart and pickup details to start checkout.' : 'Enter an amount to start your payment.';
    return;
  }
  const checkoutToken = attempt.token;
  const details = attempt.details;
  if (pickup && !attempt.orderId) {
    const saved = await convex('mutation', 'orders:createOrder', { ...details, checkoutToken });
    attempt.orderId = saved.orderId;
    write(key, attempt);
  }
  const endpoint = pickup ? '/create-checkout-session' : '/create-in-store-payment-session';
  const session = await post(backend + endpoint, { ...(pickup ? { orderId: attempt.orderId } : details), checkoutToken, presentation: 'elements' });
  if (!session.complete) {
    document.querySelector('[data-pending-total]').textContent = money(session.amountInCents / 100);
  }
  attempt.sessionId = session.sessionId;
  write(key, attempt);
  await mountPayment(session, id => verify(id).catch(showError), setBusy);
  finishLoading();
  if (!session.complete) message.textContent = '';
}
start().catch(showError);
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
