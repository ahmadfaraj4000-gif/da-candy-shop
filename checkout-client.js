const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const backend = local ? 'http://127.0.0.1:3211' : 'https://opulent-panda-156.convex.site';
export const cloud = local ? 'http://127.0.0.1:3210' : 'https://opulent-panda-156.convex.cloud';
export const money = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
export const read = (key, fallback = null) => JSON.parse(sessionStorage.getItem(key) || 'null') ?? fallback;
export const write = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
export const cartKey = 'dcs-pickup-cart';
export const draftKey = 'dcs-pickup-details';
export const attemptKey = flow => 'dcs-payment-' + flow;

export async function post(url, args) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const payload = await response.json();
  if (!response.ok || payload.status === 'error') throw new Error(payload.error || payload.errorData || payload.errorMessage || 'Unable to reach checkout.');
  return payload;
}
export async function convex(kind, path, args) {
  return (await post(cloud + '/api/' + kind, { path, args, format: 'json' })).value;
}
export async function closeAttempt(flow) {
  const attempt = read(attemptKey(flow));
  if (attempt && !attempt.received) {
    await post(backend + '/expire-checkout', { flow, checkoutToken: attempt.token });
  }
  sessionStorage.removeItem(attemptKey(flow));
}
export async function continueToPayment(flow, details) {
  const key = attemptKey(flow);
  let attempt = read(key);
  if (attempt && !attempt.received && JSON.stringify(attempt.details) !== JSON.stringify(details)) {
    await closeAttempt(flow);
    attempt = null;
  }
  if (!attempt || attempt.received) {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    write(key, { token, details });
  }
  location.assign('payment.html?flow=' + flow + '&v=checkout-total-2');
}
