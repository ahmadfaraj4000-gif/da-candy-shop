import { sizeLabel } from "./clothing.js";
import { attachCheckoutHours } from './checkout-hours.js?v=time-picker-1';
import { calculatePromotionDiscount } from './promotion-pricing.js';
import { cartKey, closeAttempt, continueToPayment, convex, draftKey, money, read, write } from './checkout-client.js?v=checkout-total-2';

const form = document.querySelector('#flowerCheckout');
const message = document.querySelector('#pickupStatus');
const picker = document.querySelector('#timePicker');
const trigger = picker.querySelector('summary');
const choices = picker.querySelector('fieldset');
const timeValue = document.querySelector('#timeValue');
const timeInput = form.elements.pickupTime;
let slotList;

function updateTimePicker(slots, selected) {
  const list = slots.map(slot => slot.value).join(',');
  if (slotList !== list) {
    choices.replaceChildren(...slots.map(slot => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'weight-option time-option';
      button.dataset.time = slot.value;
      button.textContent = slot.label;
      return button;
    }));
    slotList = list;
  }
  timeValue.textContent = slots.find(slot => slot.value === selected)?.label || 'No times available';
  for (const option of choices.children) {
    option.setAttribute('aria-pressed', String(option.dataset.time === selected));
    option.tabIndex = option.dataset.time === selected ? 0 : -1;
  }
}
const hours = attachCheckoutHours(form, updateTimePicker);
picker.addEventListener('toggle', () => {
  if (picker.open && !choices.contains(document.activeElement)) {
    const current = choices.querySelector('[aria-pressed=true]');
    if (current) {
      choices.scrollTop = current.offsetTop - choices.clientHeight / 2;
      current.focus({ preventScroll: true });
    }
  }
});
choices.addEventListener('click', event => {
  const option = event.target.closest('button[data-time]');
  if (!option) return;
  timeInput.value = option.dataset.time;
  timeInput.dispatchEvent(new Event('change', { bubbles: true }));
  picker.open = false;
  trigger.focus({ preventScroll: true });
});
picker.addEventListener('keydown', event => {
  if (!picker.open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    picker.open = false;
    trigger.focus();
    return;
  }
  const option = event.target.closest('button[data-time]') || choices.querySelector('[aria-pressed=true]');
  if (!option) return;
  const next = { ArrowDown: option.nextElementSibling, ArrowUp: option.previousElementSibling,
    Home: choices.firstElementChild, End: choices.lastElementChild }[event.key];
  if (next) { event.preventDefault(); next.focus(); }
});
document.addEventListener('pointerdown', event => {
  if (picker.open && !picker.contains(event.target)) picker.open = false;
});
picker.addEventListener('focusout', event => {
  if (event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
});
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
  rows.replaceChildren(...cart.map(item => line(`${item.name} · ${sizeLabel(item.grams)} × ${item.quantity}`, item.price * item.quantity)));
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
function showPaymentTransition(visible) {
  const main = form.closest('main');
  main.classList.toggle('payment-step', visible);
  main.classList.toggle('pickup-step', !visible);
  main.querySelector('h1').textContent = visible ? 'Payment' : 'Pickup checkout';
  main.setAttribute('aria-busy', String(visible));
  document.querySelector('#pickupPaymentSkeleton').hidden = !visible;
  form.hidden = visible;
  if (visible) {
    message.textContent = '';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!cart.length || !form.reportValidity() || !hours.canSubmit()) return;
  const data = Object.fromEntries(new FormData(form));
  const online = data.paymentMethod === 'stripe';
  hours.setSubmitting(true, online ? 'Continue to payment' : 'Placing order…');
  if (online) showPaymentTransition(true);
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
    if (online) showPaymentTransition(false);
    status(error.message || 'Could not start checkout. Please try again.');
    hours.setSubmitting(false);
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
