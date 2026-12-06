(function () {
  const page = window.location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".site-nav a").forEach(link => {
    if (link.getAttribute("href") === page) link.setAttribute("aria-current", "page");
  });

  const mobile = window.matchMedia("(max-width: 920px)");
  const header = document.querySelector(".site-header");
  const button = header.querySelector(".nav-toggle");
  const dialog = document.createElement("dialog");
  // Row-top coordinates in CSS pixels, measured from the visible viewport.
  const rowPositions = [[667, 60], [750, 99], [812, 140], [844, 163], [932, 230]];
  function alignFirstMenuRow() {
    if (!dialog.open) return;
    const area = dialog.querySelector('.menu-scroll');
    const height = dialog.getBoundingClientRect().height;
    let top = rowPositions[0][1];
    for (let i = 1; i < rowPositions.length; i++) {
      const [low, start] = rowPositions[i - 1];
      const [high, end] = rowPositions[i];
      const fraction = Math.max(0, Math.min(1, (height - low) / (high - low)));
      top += fraction * (end - start);
    }
    const space = Math.max(0, top - area.getBoundingClientRect().top);
    area.style.setProperty('--menu-leading-space', space + 'px');
  }
  const rowObserver = new ResizeObserver(alignFirstMenuRow);
  rowObserver.observe(dialog);
  dialog.id = "mobile-menu";
  dialog.setAttribute("aria-label", "Site menu");
  dialog.innerHTML = '<div class="menu-bar"><button type="button" class="menu-close" aria-label="Close menu"></button></div><div class="menu-scroll"></div>';
  const bar = dialog.querySelector(".menu-bar");
  const closeButton = bar.querySelector("button");
  bar.prepend(header.querySelector(".brand").cloneNode(true));
  const links = header.querySelector(".site-nav").cloneNode(true);
  links.removeAttribute("id");
  links.className = "menu-links";
  dialog.querySelector(".menu-scroll").append(links);
  dialog.insertAdjacentHTML('beforeend', '<p class="menu-credit"><span>POWERED BY</span> <a href="https://reimagebs.com" target="_blank" rel="noopener noreferrer">REIMAGE</a></p>');
  document.body.append(dialog);
  button.setAttribute("aria-controls", dialog.id);
  let scrollPosition;
  function closeMenu() {
    if (!dialog.open) return;
    dialog.close();
    document.documentElement.classList.remove("menu-locked");
    button.setAttribute("aria-expanded", "false");
    window.scrollTo(scrollPosition);
    button.focus({ preventScroll: true });
  }
  function alignMenu() {
    const rect = button.getBoundingClientRect();
    const logo = header.querySelector(".brand-logo").getBoundingClientRect();
    dialog.style.setProperty("--close-y", rect.top + rect.height / 2 + "px");
    dialog.style.setProperty("--close-x", rect.left + rect.width / 2 + "px");
    dialog.style.setProperty("--logo-y", logo.top + "px");
    dialog.style.setProperty("--logo-x", logo.left + "px");
    dialog.style.setProperty("--logo-width", logo.width + "px");
    dialog.style.setProperty("--bar-height", header.getBoundingClientRect().bottom + "px");
  }
  button.addEventListener("click", event => {
    alignMenu();
    scrollPosition = { left: scrollX, top: scrollY, behavior: "instant" };
    dialog.classList.toggle("pointer-open", event.detail > 0);
    document.documentElement.classList.add("menu-locked");
    button.setAttribute("aria-expanded", "true");
    dialog.showModal();
    alignFirstMenuRow();
    rowObserver.observe(dialog.querySelector('.menu-scroll'), {box: 'border-box'});
    dialog.querySelector('.menu-scroll').scrollTop = 0;
    closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener("click", closeMenu);
  dialog.addEventListener("cancel", event => { event.preventDefault(); closeMenu(); });
  dialog.addEventListener("click", event => { if (event.target.closest("a")) closeMenu(); });
  dialog.addEventListener("keydown", event => {
    dialog.classList.remove("pointer-open");
    if (event.key !== "Tab") return;
    const items = dialog.querySelectorAll("a[href], button");
    const current = Array.from(items).indexOf(document.activeElement);
    const next = (current + (event.shiftKey ? -1 : 1) + items.length) % items.length;
    event.preventDefault();
    items[next].focus();
  });
  window.addEventListener("resize", () => {
    if (!mobile.matches) closeMenu();
    else if (dialog.open) alignMenu();
  });
  window.addEventListener("pagehide", closeMenu);

  const cartButton = document.getElementById("headerCart");
  const floatingAction = document.createElement(cartButton ? "button" : "a");
  floatingAction.className = "floating-action";
  if (cartButton) {
    floatingAction.type = "button";
    floatingAction.id = "floatingCartButton";
    floatingAction.setAttribute("aria-haspopup", "dialog");
    floatingAction.innerHTML = '<span class="header-cart-icon" aria-hidden="true"></span><span>View Cart</span><span id="floatingCartCount" class="floating-cart-count">0</span>';
    floatingAction.addEventListener("click", () => cartButton.click());
  } else {
    floatingAction.href = "flower.html";
    floatingAction.textContent = "Order Online";
  }
  const menuAction = document.createElement(cartButton ? "button" : "a");
  menuAction.className = "menu-primary";
  if (cartButton) {
    menuAction.type = "button";
    menuAction.textContent = "View Cart";
    menuAction.addEventListener("click", () => { closeMenu(); cartButton.click(); });
  } else {
    menuAction.href = floatingAction.href;
    menuAction.textContent = floatingAction.textContent;
  }
  links.append(menuAction);
  document.body.classList.add("has-floating-action");
  document.body.appendChild(floatingAction);

  // Banner height changes can move scrollY through browser scroll anchoring.
  // Measure relative to its height so that resizing is not mistaken for a gesture.
  const bannerHeight = () => document.getElementById("livePromotionBanner")?.getBoundingClientRect().height || 0;
  let scrollAnchor = Math.max(0, window.scrollY) - bannerHeight();
  let framePending = false;

  function setCompact(compact) {
    document.body.classList.toggle("scroll-controls-compact", compact);
    floatingAction.classList.toggle("is-compact", mobile.matches && compact);
  }

  function updateBarSize() {
    framePending = false;
    // Clamp elastic scrolling so a bounce at either edge cannot flip the bar.
    const limit = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const position = Math.min(limit, Math.max(0, window.scrollY));
    const contentPosition = position - bannerHeight();
    if (position < 32) {
      setCompact(false);
      scrollAnchor = contentPosition;
      return;
    }
    const distance = contentPosition - scrollAnchor;
    if (Math.abs(distance) < 12) return;
    // Leave room for the banner to collapse without pulling the page back to the top.
    if (distance > 0 && position < 96 && !document.body.classList.contains("scroll-controls-compact")) return;
    setCompact(distance > 0);
    scrollAnchor = contentPosition;
  }

  window.addEventListener("scroll", () => {
    if (framePending) return;
    framePending = true;
    window.requestAnimationFrame(updateBarSize);
  }, { passive: true });
  mobile.addEventListener("change", () => {
    floatingAction.classList.toggle("is-compact", mobile.matches && document.body.classList.contains("scroll-controls-compact"));
  });
  window.addEventListener("pageshow", () => {
    const position = Math.max(0, window.scrollY);
    scrollAnchor = position - bannerHeight();
    setCompact(position > 64);
  });
})();
