import { attachCheckoutHours } from './checkout-hours.js?v=checkout-pages-2';
import { calculatePromotionDiscount } from './promotion-pricing.js';
import { cartKey, closeAttempt, continueToPayment, convex, draftKey, money, read, write } from './checkout-client.js';

const form = document.querySelector('#flowerCheckout');
const message = document.querySelector('#pickupStatus');
const hours = attachCheckoutHours(form);
const cart = read(cartKey, []);
const draft = read(draftKey, {});
const reward = JSON.parse(localStorage.getItem('dcsActivePromo') || 'null');
let promotion;
let campaignDiscount = 0;
let total = 0;

function status(text) {
  message.textContent = text;
  message.focus();
}
function syncDetails() {
  write(draftKey, Object.fromEntries(new FormData(form)));
  document.querySelector('#paymentNote').textContent = form.elements.paymentMethod.value === 'stripe'
    ? 'Enter your payment details on the next page.' : 'Payment due at pickup.';
  hours.refresh();
}
function line(label, value) {
  const row = document.createElement('div');
  row.className = 'cart-line';
  const name = document.createElement('span');
  const amount = document.createElement('strong');
  name.textContent = label;
  amount.textContent = money(value);
  row.append(name, amount);
  return row;
}
function renderSummary() {
  const rows = document.querySelector('#flowerCart');
  rows.replaceChildren(...cart.map(item => line(`${item.name} · ${item.grams}g × ${item.quantity}`, item.price * item.quantity)));
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  campaignDiscount = calculatePromotionDiscount(promotion, cart);
  const rate = { ten_percent: .1, fifty_percent: .5, hundred_percent: 1 }[reward?.prize] || 0;
  const discount = campaignDiscount || Math.round(subtotal * rate * 100) / 100;
  if (discount) rows.append(line(campaignDiscount ? promotion.headline : reward.label, -discount));
  total = Math.max(0, subtotal - discount);
  document.querySelector('#flowerTotal').textContent = money(total);
}
draft.customerName ??= [draft.firstName, draft.lastName].filter(Boolean).join(' ');
for (const [key, value] of Object.entries(draft)) {
  if (form.elements[key]) form.elements[key].value = value;
  if (key === 'pickupDate') hours.refresh();
}
if (!cart.length) {
  form.hidden = true;
  status('Your cart is empty. Return to the menu to choose an item.');
}
syncDetails();
form.addEventListener('change', syncDetails);
form.addEventListener('input', () => write(draftKey, Object.fromEntries(new FormData(form))));
renderSummary();
const pricing = convex('query', 'promotions:getLivePromotionForMenu', { supportsBundles: true })
  .then(result => { promotion = result; renderSummary(); }).catch(() => {});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!cart.length || !form.reportValidity() || !hours.canSubmit()) return;
  const data = Object.fromEntries(new FormData(form));
  const online = data.paymentMethod === 'stripe';
  hours.setSubmitting(true, online ? 'Opening payment…' : 'Placing order…');
  try {
    await pricing;
    if ((campaignDiscount && (reward || data.discountCode.trim())) || (reward && data.discountCode.trim())) {
      throw new Error('Choose one promotion or discount per order.');
    }
    const orderInput = {
      customerName: data.customerName.trim(), phone: data.phone.trim(),
      pickupDate: data.pickupDate, pickupTime: data.pickupTime, paymentMethod: data.paymentMethod, total,
      items: cart.map(({ productId, inventoryId, name, price, grams, quantity }) => ({ productId, inventoryId, name, price, grams, quantity })),
      promoSpinId: reward?.spinId, discountCode: data.discountCode.trim() || undefined
    };
    write(draftKey, data);
    if (online) {
      await continueToPayment('pickup', orderInput);
      return;
    }
    await closeAttempt('pickup');
    const order = await convex('mutation', 'orders:createOrder', orderInput);
    if (!order?.orderNumber) throw new Error('The order has not been confirmed.');
    sessionStorage.removeItem(cartKey);
    sessionStorage.removeItem(draftKey);
    localStorage.removeItem('dcsActivePromo');
    form.hidden = true;
    document.querySelector('h1').textContent = 'Pickup confirmed';
    document.querySelector('.step-back').textContent = 'Return to shop';
    document.querySelector('.step-back').href = 'flower.html';
    status(`Order ${order.orderNumber} · ${data.pickupDate} at ${data.pickupTime} Eastern · ${money(order.total)} due at pickup.`);
  } catch (error) {
    status(error.message || 'Could not start checkout. Please try again.');
    hours.setSubmitting(false);
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
