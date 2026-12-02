(function () {
  if (!/flower\.html(?:$|[?#])/.test(window.location.pathname)) return;

  const promoSeenKey = "dcsNewCustomerPromoSeen";

  function hasSeenPromo() {
    return localStorage.getItem(promoSeenKey) === "1" || document.cookie.split("; ").includes(`${promoSeenKey}=1`);
  }

  function markPromoSeen() {
    localStorage.setItem(promoSeenKey, "1");
    document.cookie = `${promoSeenKey}=1; max-age=31536000; path=/; SameSite=Lax`;
  }

  function showPromo() {
    if (hasSeenPromo()) return;
    const activeDialog = document.querySelector("dialog[open]");
    if (activeDialog) {
      activeDialog.addEventListener("close", showPromo, { once: true });
      return;
    }

    markPromoSeen();
    const promo = document.createElement("dialog");
    promo.className = "flower-promo promotion-popup";
    promo.setAttribute("role", "dialog");
    promo.setAttribute("aria-modal", "true");
    promo.setAttribute("aria-labelledby", "flowerPromoTitle");
    promo.innerHTML = `
      <section class="flower-promo-panel promotion-popup-card">
        <button class="flower-promo-close promotion-popup-close" type="button" aria-label="Close promotion">×</button>
        <h2 id="flowerPromoTitle">Free gram for new customers</h2>
        <p>Ask at the counter when you pick up your first order.</p>
        <button class="btn primary full flower-promo-shop" type="button">Shop Flower</button>
      </section>
    `;
    document.body.appendChild(promo);

    promo.showModal();
    const close = () => { promo.close(); promo.remove(); };
    promo.addEventListener("cancel", event => { event.preventDefault(); close(); });
    promo.querySelector(".flower-promo-close").addEventListener("click", close);
    promo.querySelector(".flower-promo-shop").addEventListener("click", () => {
      close();
      document.querySelector(".flower-menu-shell")?.scrollIntoView({ behavior: "smooth" });
    });
    promo.addEventListener("click", event => {
      if (event.target === promo) close();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", showPromo);
  } else {
    showPromo();
  }
})();
