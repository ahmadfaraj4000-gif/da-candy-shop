const el = (id) => document.getElementById(id);
const storage = "dcs-rewards-v1";
let busy = false;
async function load(join = false) {
  if (busy) return;
  busy = true;
  el("create").disabled = el("refresh").disabled = true;
  try {
    let key = localStorage.getItem(storage);
    if (!key && !join) return;
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem(storage, key);
    }
    el("message").textContent = join
      ? "Creating your card…"
      : "Checking balance…";
    const body = join
      ? new URLSearchParams(new FormData(el("join")))
      : new URLSearchParams();
    body.set("action", join ? "join" : "read");
    body.set("key", key);
    const response = await fetch(el("wallet").getAttribute("action"), {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error();
    const m = await response.json();
    el("message").textContent = m?.error || "";
    if (!m || m.error) return;
    const qr = qrcode(0, "Q");
    qr.addData(m.code);
    qr.make();
    el("qr").innerHTML = qr.createSvgTag({
      cellSize: 8,
      margin: 32,
      scalable: true,
    });
    el("member").textContent = m.nickname;
    el("code").textContent = m.code;
    el("ready").textContent =
      Math.floor(m.credits / 4) +
      (Math.floor(m.credits / 4) === 1
        ? " Free Gram available"
        : " Free Grams available");
    el("steps").src = el("returnSteps").src =
      "./step" + (m.credits && !(m.credits % 4) ? 4 : m.credits % 4) + ".png";
    el("progress").textContent =
      (m.credits % 4) + " of 4 toward your next Free Gram";
    el("entry").hidden = true;
    el("card").hidden = !el("handoff").hidden;
    el("wallet").hidden = !m.wallet;
    el("wallet").elements.namedItem("key").value = key;
  } catch {
    el("message").textContent =
      "Couldn’t update your card. Allow browser storage, check your connection and try again.";
  } finally {
    busy = false;
    el("create").disabled = el("refresh").disabled = false;
  }
}
el("join").addEventListener("submit", (e) => {
  e.preventDefault();
  load(true);
});
el("refresh").onclick = () => load();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) load();
});
load();

el("wallet").onsubmit = () => {
  el("card").hidden = true;
  el("handoff").hidden = false;
  window.scrollTo(0, 0);
};
el("retry").onclick = () => el("wallet").requestSubmit();
el("back").onclick = () => {
  el("handoff").hidden = true;
  el("card").hidden = false;
  load();
};
