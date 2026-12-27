const el = (id) => document.getElementById(id);
const storage = "dcs-rewards-v1";
const endpoint = "https://opulent-panda-156.convex.site/rewards";
let recovery = location.hash.match(/^#recover=([0-9a-f]{64})$/)?.[1];
if (recovery) {
  history.replaceState(null, "", location.pathname);
  el("entry").hidden = true;
  el("recovery").hidden = false;
}
el("claim").onclick = () => load(false, true);
el("cancelRecovery").onclick = () => location.replace(location.pathname);
let expires = 0;
let busy = false;
async function load(join = false, claim = false) {
  if (recovery && !claim) return;
  if (busy) return;
  busy = true;
  el("claim").disabled = el("create").disabled = el("refresh").disabled = true;
  try {
    let key = localStorage.getItem(storage);
    if (!key && !join && !claim) return;
    if (!join && el("card").hidden && el("handoff").hidden)
      el("entry").hidden = true;
    el("restore").hidden = true;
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
    if (claim) {
      body.set("action", "recover");
      body.set("secret", recovery);
    }
    const response = await fetch(endpoint, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error();
    const m = await response.json();
    el("message").textContent = m?.error || "";
    if (claim) {
      if (m?.error) return;
      recovery = undefined;
      el("recovery").hidden = true;
    }
    if (m?.inactive || !m) {
      localStorage.removeItem(storage);
      expires = 0;
      el("wallet").removeAttribute("href");
      el("retry").removeAttribute("href");
      el("handoff").hidden = el("card").hidden = true;
      el("entry").hidden = false;
      el("join").reset();
      if (m?.inactive) {
        el("message").textContent =
          "This membership was closed. You may join again for a new card.";
        return;
      }
      el("message").textContent =
        "We couldn’t find this saved card. If you’ve already joined, ask staff to look up your card.";
      el("entry").hidden = false;
      return;
    }
    if (m.error) {
      el("entry").hidden = false;
      return;
    }
    const qr = qrcode(0, "Q");
    qr.addData(m.code);
    qr.make();
    el("qr").innerHTML = qr.createSvgTag({
      cellSize: 8,
      margin: 32,
      scalable: true,
    });
    el("member").textContent = m.nickname;
    el("reminderRow").hidden = el("reminderInfo").hidden = !m.wallet;
    el("reminders").checked = !!m.reminders;
    el("code").textContent = m.code;
    el("claimed").textContent =
      (m.redeemed ?? 0) +
      (m.redeemed === 1 ? " gram claimed" : " grams claimed");
    el("ready").textContent =
      Math.floor(m.credits / 4) +
      (Math.floor(m.credits / 4) === 1
        ? " Free Gram available"
        : " Free Grams available");
    el("steps").src = el("returnSteps").src =
      "./step" + (m.credits && !(m.credits % 4) ? 4 : m.credits % 4) + ".png";
    el("progress").textContent =
      m.credits && m.credits % 4 === 0
        ? "4 of 4 complete · Show staff to redeem"
        : (m.credits % 4) + " of 4 toward your next Free Gram";
    el("entry").hidden = true;
    el("card").hidden = !el("handoff").hidden;
    el("wallet").hidden = !m.wallet || !/^[a-f0-9]{64}$/.test(m.ticket);
    if (!el("wallet").hidden) {
      expires = Date.now() + m.validFor - 15000;
      el("wallet").href = el("retry").href =
        endpoint + "/pass/" + m.ticket + ".pkpass";
    }
  } catch {
    el("restore").hidden = !!recovery;
    el("message").textContent =
      "Couldn’t update your card. Allow browser storage, check your connection and try again.";
  } finally {
    busy = false;
    el("claim").disabled =
      el("create").disabled =
      el("refresh").disabled =
        false;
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

// Leave the actual navigation to Safari. The browser must receive a direct tap.
for (const id of ["wallet", "retry"]) {
  el(id).addEventListener("click", async (event) => {
    if (!expires || Date.now() >= expires) {
      event.preventDefault();
      await load();
      if (Date.now() < expires)
        el("message").textContent =
          "Your link is ready. Tap again to open the pass.";
      return;
    }
    setTimeout(() => {
      el("card").hidden = true;
      el("handoff").hidden = false;
      el("message").textContent = "";
      window.scrollTo(0, 0);
    }, 0);
  });
}
el("restoreButton").onclick = () => load();
window.addEventListener("pageshow", (e) => {
  if (e.persisted) load();
});
el("back").onclick = () => {
  el("handoff").hidden = true;
  el("card").hidden = false;
  load();
};

el("reminders").onchange = async (e) => {
  const box = e.target,
    enabled = box.checked;
  box.disabled = true;
  el("reminderStatus").textContent = "Saving…";
  try {
    const key = localStorage.getItem(storage);
    const body = new URLSearchParams({
      key,
      action: "preferences",
      reminders: enabled ? "on" : "off",
    });
    const r = await fetch(endpoint, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok || (await r.json()).enabled !== enabled) throw Error();
    box.checked = enabled;
    el("reminderStatus").textContent = enabled
      ? "Wallet reminders on."
      : "Wallet reminders off.";
  } catch {
    box.checked = !enabled;
    el("reminderStatus").textContent =
      "Couldn’t save this change. Refresh and try again.";
  } finally {
    box.disabled = false;
  }
};
