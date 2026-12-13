import { clothingDescription } from "./clothing.js";
(function () {
  const slideshow = document.getElementById("homeSlideshow");
  const grid = document.getElementById("homeFeaturedGrid");

  function convexUrl() {
    return window.DCS_CONVEX_URL || localStorage.getItem("DCS_CONVEX_URL") || "";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function money(value) {
    return `$${Number(value || 0).toFixed(2)}`;
  }

  async function convexCall(kind, path, args) {
    const base = convexUrl();
    if (!base) throw new Error("Convex URL is not configured.");
    const response = await fetch(`${base.replace(/\/$/, "")}/api/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, args, format: "json" })
    });
    if (!response.ok) throw new Error("Convex request failed.");
    const payload = await response.json();
    if (payload.status === "error") throw new Error(payload.errorMessage || "Convex request failed.");
    return payload.value;
  }

  function normalizeRows(rows) {
    return rows.map((item, index) => ({
      ...item,
      id: item._id || item.id || String(index + 1),
      price: Number(item.price || 0),
      onlinePrice: Number(item.price || 0),
      grams: Number(item.grams ?? 3.5),
      weightPrices: item.weightPrices || { eighth: Number(item.price || 0) },
      available: item.available ?? Number(item.quantity ?? 0) > 0,
      featured: item.featured ?? false,
      image: item.image || "",
      popularity: item.popularity || 0
    }));
  }

  function chooseFeatured(rows) {
    const imageRows = rows.filter(item => item.image && item.available !== false);
    const featured = imageRows.filter(item => item.featured).slice(0, 3);
    if (featured.length) return featured;
    return [...imageRows]
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 3);
  }

  function renderSlideshow(rows) {
    if (!slideshow) return;
    const slides = rows.filter(item => item.image);
    // Keep the existing inventory source, distributing it over four image positions.
    // Each position cycles through its own products without repeating an item.
    const groups = Array.from({ length: Math.min(slides.length, 4) }, () => []);
    slides.forEach((item, index) => groups[index % groups.length].push(item));
    slideshow.innerHTML = groups.map(group => `<div class="hero-product">${group.map((item, index) =>
      `<img class="${index === 0 ? "active" : ""}" src="${escapeHtml(item.image)}" alt="" ${index === 0 ? 'loading="eager"' : 'loading="lazy"'} decoding="async" />`
    ).join("")}</div>`).join("");

    if (window.DCS_startSlideshow) window.DCS_startSlideshow(slideshow);
  }

  function renderFeatured(rows) {
    if (!grid) return;
    grid.innerHTML = rows.length
      ? rows.map(item => {
          const configuredPrices = Object.values(item.weightPrices || {}).map(Number).filter(price => price > 0);
          const startingPrice = configuredPrices.length ? Math.min(...configuredPrices) : item.price;
          return `<article class="product-card">
            <span class="badge">${escapeHtml(item.strainType || "Clothing")}</span>
            <div class="product-art ${(item.strainType || "hybrid").toLowerCase()}"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)} design" loading="lazy" decoding="async" /></div>
            <h3>${escapeHtml(item.name)}</h3>
            <p>${escapeHtml(clothingDescription(item.description))}</p>
            <div class="price-row"><strong>From ${money(startingPrice)}</strong><span>Choose a size</span></div>
            <a class="btn small" href="flower.html">View Merchandise</a>
          </article>`;
        }).join("")
      : `<div class="state-card glass">No featured items are available right now.</div>`;
  }

  async function loadHomeMenu() {
    let rows = [];
    try {
      const live = await convexCall("query", "inventory:listInventory", {});
      if (Array.isArray(live) && live.length) rows = normalizeRows(live);
    } catch (error) {
      console.warn(error);
    }

    const availableRows = rows.filter(item => item.available !== false && item.image);
    renderSlideshow(availableRows);
    renderFeatured(chooseFeatured(rows));
  }

  loadHomeMenu();
})();
