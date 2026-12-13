(function () {
  const key = "dcs-age-verified";
  const params = new URLSearchParams(window.location.search);
  if (params.get("resetAge") === "1") {
    localStorage.removeItem(key);
  }
  // Confirm each new cart checkout, then reuse the answer on pickup and payment.
  if (document.currentScript.hasAttribute("data-cart-checkout")) {
    window.DCS_confirmCheckoutAge = showAgeGate;
    return;
  }
  if (localStorage.getItem(key) === "yes") return;

  // Mixed catalog and counter pages start checkout only on submit or payment link click.
  const actions = document.querySelectorAll("[data-age-check]");
  if (!actions.length) showAgeGate();
  for (const action of actions) {
    const isForm = action instanceof HTMLFormElement;
    action.addEventListener(isForm ? "submit" : "click", event => {
      if (localStorage.getItem(key) === "yes") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showAgeGate(() => {
        if (isForm) action.requestSubmit(event.submitter || undefined);
        else action.click();
      });
    }, true);
  }

  function showAgeGate(resume) {
    const gate = document.createElement("dialog");
    gate.className = "age-gate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-labelledby", "ageGateTitle");
    gate.innerHTML = `
      <div class="age-gate-panel">
        <h2 id="ageGateTitle" tabindex="-1" autofocus>Are you 21 or older?</h2>
        <div class="age-gate-actions">
          <button id="ageGateEnter" class="btn primary full" type="button">I&rsquo;m 21 or older</button>
          <button id="ageGateExit" class="btn ghost full" type="button">I&rsquo;m under 21</button>
        </div>
      </div>
    `;
    document.body.appendChild(gate);

    const enter = gate.querySelector("#ageGateEnter");
    const exit = gate.querySelector("#ageGateExit");
    gate.addEventListener("cancel", event => event.preventDefault());
    gate.showModal();
    enter.addEventListener("click", () => {
      localStorage.setItem(key, "yes");
      gate.close();
      gate.remove();
      resume?.();
    });
    exit.addEventListener("click", () => {
      gate.querySelector(".age-gate-panel").innerHTML = `
        <h2 id="ageGateTitle" tabindex="-1">You must be 21 or older to check out.</h2>
        <a class="btn ghost full" href="flower.html">Back to merchandise</a>
      `;
      gate.querySelector("h2").focus();
    });
  }
})();
