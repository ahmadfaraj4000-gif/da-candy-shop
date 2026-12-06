# Da Candy Shop · Move Stripe checkout onto the website

Keep the existing Stripe Checkout Sessions and Convex order records. The change is how customers enter payment details. Convex creates a Session for Stripe Elements, the storefront mounts the Payment Element on the current page, and Stripe confirms the payment. A bank may still require authentication before returning the customer to Da Candy Shop.

## 1. Identify the two hosted redirects

| Customer path | Current implementation | Change |
| --- | --- | --- |
| **Pay online** in `flower.html` | Saves an order through `orders:createOrder`, posts its ID to `/create-checkout-session`, then navigates to `session.url`. | Open a payment section beneath the order summary using that same saved order. |
| **Pay at the counter by QR** in `landing-page.html` | Posts the entered amount to `/create-in-store-payment-session`, then navigates to `payload.url`. | Mount the same payment component beneath the amount summary. Keep the separate QR payment record and receipt. |

The **Pay at pickup** branch in `flower.html` already submits directly to Convex. Leave that branch intact. The backend sources referenced below live in the local Candy Shop project's `convex/` directory.

## 2. Configure the keys

Use the shop's Stripe sandbox first. In the Stripe Dashboard's API keys area, copy the **publishable key** into storefront configuration, for example `window.DCS_STRIPE_PUBLISHABLE_KEY`. Both HTML pages can use this key. In the matching Convex deployment, set the existing `STRIPE_SECRET_KEY` to the sandbox secret key and `STRIPE_WEBHOOK_SECRET` to that endpoint's signing secret. Set `CUSTOMER_SITE_URL` to the storefront origin for that environment. The production origin is `https://dacandyshopllc.com`.

The publishable key is public. Keep the secret key and webhook signing secret in Convex. The Session's `client_secret` comes from creating each checkout and belongs only to the customer completing it. Keep it out of URLs, analytics, local storage, and logs. [Stripe API keys](https://docs.stripe.com/keys)

## 3. Update the Convex session actions

In `convex/stripe.ts`, update `createCheckoutSession` and `createInStorePaymentSession`. For a compatible rollout, add an optional presentation argument such as `presentation: "elements"` to each action. Existing tabs that omit it can finish through the current hosted flow. The JSON routes in `convex/http.ts` already forward the request body to these actions.

For the Elements branch:

1. Create the Session with `mode: "payment"`, `ui_mode: "elements"`, and the existing card payment method. Preserve the line items, currency, applicable discounts, and both Session and PaymentIntent metadata. For orders, continue reading server-priced items and promotions from the saved order and revalidating the pickup window. For QR payments, validate the entered amount and use the saved payment record's amount in cents.
2. Replace the hosted branch's `success_url` and `cancel_url` with a `return_url` pointing to the originating page, such as `${customerSiteUrl}/flower.html?session_id={CHECKOUT_SESSION_ID}`. Use `landing-page.html` for QR. Keep the literal Session placeholder for Stripe to fill.
3. Save the Session ID with the existing checkout-started mutation. Return `{ clientSecret: session.client_secret, sessionId: session.id }` to the initiating browser over HTTPS. Protect guest payment attempts with a scoped checkout credential before allowing a browser to resume a Session or retrieve an order's payment details.
4. Reuse the pending order or QR payment and its open Session on a retry. Use a stable attempt ID for the initial Convex record and Stripe idempotency keys for Session creation and any one-time coupon creation. A declined card should retry within the same checkout. If the amount or cart changes, reprice it server-side and replace or expire the previous Session before collecting the new total.

The installed Stripe SDK supports `ui_mode: "elements"`. Use the Checkout Sessions version of the Payment Element integration. [Create a Checkout Session](https://docs.stripe.com/api/checkout/sessions/create) · [Stripe Elements with Checkout Sessions](https://docs.stripe.com/payments/quickstart)

## 4. Mount payment inside both storefront pages

Replace each redirect in the table above with a call to a shared storefront payment component. Load Stripe.js directly from Stripe using the version in its current Elements guide. Pass `presentation: "elements"` when requesting the Session. The sequence in plain JavaScript is:

```js
const stripe = Stripe(window.DCS_STRIPE_PUBLISHABLE_KEY);
const checkout = stripe.initCheckoutElementsSdk({
  clientSecret: session.clientSecret,
  elementsOptions: { appearance }
});
const paymentElement = checkout.createPaymentElement();
paymentElement.mount("#payment-element");

const result = await checkout.loadActions();
if (result.type === "success") {
  const { actions } = result;
  // Call this once from the payment button, after validating the form.
  // Disable the button during confirmation and display any returned error inline.
  // await actions.confirm({ redirect: "if_required" });
}
```

Use a dedicated **Pay $[verified total]** button inside the payment step. Its handler must call `actions.confirm` instead of submitting the order form a second time. Show an inline error and enable retry if initialization or confirmation fails. Keep the cart and pickup details available until payment is verified. Handle both immediate card success and the return from bank authentication. [Stripe.js Checkout methods](https://docs.stripe.com/js/custom_checkout)

### Match the Candy Shop design

Use `styles.css` for the surrounding layout and the existing `btn primary full` class for Pay. Use Stripe's Appearance API inside the card fields. Resolve the website's CSS custom properties to actual color values before passing them into Stripe's iframe.

| Payment styling | Candy Shop token or value |
| --- | --- |
| Selected controls and focus | `--brand-green` · `#a4ed27` |
| Field surface and text | `--surface` · `#111511` and `--text` · `#f4f1e8` |
| Supporting text and errors | `--muted` · `#a8afa5` and `--danger` · `#ff8e70` |
| Typography and shape | DM Sans with Arial fallback, input height and corner radius matched to the existing checkout fields |

Use a dark Elements theme and the corresponding `colorPrimary`, `colorBackground`, `colorText`, and `colorDanger` variables. Supply DM Sans through Stripe's supported font loader if the font is needed inside the iframe. Keep a visible keyboard focus treatment, space above the Pay button, and a single column on phones. [Stripe Appearance API](https://docs.stripe.com/elements/appearance-api)

## 5. Verify the payment before showing a receipt

Keep the existing signed `POST /stripe-webhook` route. For this deployment its URL is `https://opulent-panda-156.convex.site/stripe-webhook`. Register the matching endpoint in each Stripe environment and use that endpoint's signing secret. Retain the raw request body and signature verification.

For card checkout, handle `checkout.session.completed` and require `session.payment_status === "paid"` before calling `markStripePaid` or `markInStorePaid`. Match the Session ID, record type, expected USD amount, and order or QR payment record. Preserve the existing `payment_intent.payment_failed` handling and deduplicate admin notifications on retries. If delayed methods are added later, handle their asynchronous success and failure events before enabling them.

Replace the query-string success handling in `flower.html` with a server-verified receipt or a short “Checking payment” state. Adapt `landing-page.html` to call its existing `/confirm-in-store-payment-session` endpoint for both inline completion and authentication returns. Apply the same ID and amount checks there. A refreshed return page or a replayed webhook must never mark the order paid twice or send a second Pushover notification. [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)

## 6. Roll out and verify

Deploy the compatible Convex changes first, then publish the storefront pages. In the sandbox, test a successful pickup order with a promotion, a QR payment, a decline followed by retry, bank authentication, a double-click, and a page refresh. Confirm Pay at pickup still works. Compare the amount in the storefront, Stripe, and the admin record. Verify one payment record and one success notification per payment. Check field alignment, errors, and button spacing on desktop and mobile.

Once verified, use the live publishable key, the corresponding live secret key in Convex, and the live webhook signing secret. Keep existing hosted Sessions functional while they finish or expire. [Stripe testing](https://docs.stripe.com/testing)
