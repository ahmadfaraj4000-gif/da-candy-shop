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
    if (!join && el("card").hidden) el("entry").hidden = true;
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
      dialog.close();
      el("retry").removeAttribute("href");
      el("card").hidden = true;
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
    const count = m.credits && m.credits % 4 === 0 ? 4 : m.credits % 4;
    el("steps")
      .querySelectorAll("span")
      .forEach((step, i) => {
        step.classList.toggle("earned", i < count);
        if (i < 3) step.textContent = i < count ? "✓" : String(i + 1);
      });
    el("progress").textContent =
      m.credits && m.credits % 4 === 0
        ? "4 of 4 complete · Show staff to redeem"
        : (m.credits % 4) + " of 4 toward your next Free Gram";
    el("entry").hidden = true;
    el("card").hidden = false;
    el("wallet").hidden = !m.wallet || !/^[a-f0-9]{64}$/.test(m.ticket);
    if (el("wallet").hidden) {
      dialog.close();
      expires = 0;
      el("retry").removeAttribute("href");
    } else {
      expires = Date.now() + m.validFor - 15000;
      el("retry").href = endpoint + "/pass/" + m.ticket + ".pkpass";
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
const dialog = el("handoff");
let timer;
const originalTitle = el("walletTitle").textContent;
const originalInstructions = el("instructions").innerHTML;
function showStep(step) {
  clearTimeout(timer);
  const waiting = step === "opening" || step === "loading",
    failed = step === "expired",
    check = step === "check";
  el("opening").hidden = !waiting;
  el("opening").textContent =
    step === "loading" ? "Refreshing your link…" : "Opening Apple Wallet…";
  el("walletTitle").textContent = check
    ? "Check Apple Wallet"
    : failed
      ? "Link unavailable"
      : originalTitle;
  el("instructions").innerHTML = check
    ? "Tap <strong>Add</strong> to finish saving your card. Then look for Da Candy Shop Rewards in Wallet."
    : failed
      ? "Check your connection and refresh your link to try again."
      : originalInstructions;
  el("help").hidden = !check;
  el("retry").hidden = waiting || failed;
  el("renew").hidden = !failed;
}
async function prepare() {
  if (Date.now() >= expires) {
    showStep("loading");
    await load();
  }
  if (dialog.open) showStep(Date.now() < expires ? "ready" : "expired");
}
el("wallet").onclick = () => {
  dialog.showModal();
  prepare();
};
el("renew").onclick = prepare;
el("closeWallet").onclick = () => dialog.close();
dialog.onclose = () => clearTimeout(timer);
el("back").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
// Preserve native same-tab navigation from the badge tap. No installation signal is available here.
el("retry").onclick = (event) => {
  if (Date.now() >= expires) {
    event.preventDefault();
    prepare();
    return;
  }
  timer = setTimeout(() => {
    showStep("opening");
    timer = setTimeout(() => showStep("check"), 1100);
  }, 0);
};
load();
el("restoreButton").onclick = () => load();
window.addEventListener("pageshow", (e) => {
  if (e.persisted) load();
});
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
