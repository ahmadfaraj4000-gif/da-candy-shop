(function () {
  const key = "dcs-age-verified";
  const params = new URLSearchParams(window.location.search);
  if (params.get("resetAge") === "1") {
    localStorage.removeItem(key);
  }
  if (localStorage.getItem(key) === "yes") return;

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
    window.dispatchEvent(new CustomEvent("dcs:age-verified"));
  });
  exit.addEventListener("click", () => {
    gate.querySelector(".age-gate-panel").innerHTML = `
      <h2 id="ageGateTitle" tabindex="-1">You must be 21 or older to enter.</h2>
    `;
    gate.querySelector("h2").focus();
  });
})();
