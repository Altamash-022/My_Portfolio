(() => {
  const ADMIN_PIN = "1234";
  const SESSION_KEY = "portfolio_admin_unlocked";
  const customHandlers = [];

  function registerCustomization(name, handler) {
    if (typeof handler === "function") {
      customHandlers.push({ name, handler });
    }
  }

  function isUnlocked() {
    return sessionStorage.getItem(SESSION_KEY) === "true";
  }

  function setUnlocked(value) {
    if (value) {
      sessionStorage.setItem(SESSION_KEY, "true");
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  function openExistingDrawerIfPresent() {
    const drawer = document.getElementById("customizeDrawer");
    if (drawer) {
      drawer.classList.remove("hidden");
    }
  }

  function renderAdminPanel() {
    openExistingDrawerIfPresent();

    let panel = document.getElementById("adminCustomizerPanel");
    if (panel) panel.remove();

    panel = document.createElement("aside");
    panel.id = "adminCustomizerPanel";
    panel.style.cssText = [
      "position:fixed",
      "right:20px",
      "bottom:20px",
      "z-index:10000",
      "width:320px",
      "max-width:calc(100vw - 40px)",
      "background:#141824",
      "color:#f3f4f6",
      "border:1px solid #2a3142",
      "border-radius:12px",
      "padding:16px",
      "box-shadow:0 16px 40px rgba(0,0,0,0.45)"
    ].join(";");

    const title = document.createElement("div");
    title.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;";
    title.innerHTML = "<strong>Admin Customizer</strong>";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Lock / Close";
    closeBtn.style.cssText = "background:#374151;color:#fff;border:none;border-radius:6px;padding:4px 10px;cursor:pointer;font-size:12px;";
    closeBtn.addEventListener("click", () => {
      setUnlocked(false);
      panel.remove();
    });
    title.appendChild(closeBtn);
    panel.appendChild(title);

    const body = document.createElement("div");
    body.style.cssText = "display:flex;flex-direction:column;gap:10px;";

    if (customHandlers.length === 0) {
      const emptyMsg = document.createElement("p");
      emptyMsg.textContent = "No customization actions registered yet.";
      emptyMsg.style.cssText = "font-size:13px;color:#9ca3af;margin:0;";
      body.appendChild(emptyMsg);
    } else {
      customHandlers.forEach(({ name, handler }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = name;
        btn.style.cssText = "background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:8px 12px;cursor:pointer;font-weight:600;text-align:left;";
        btn.addEventListener("click", () => handler({ panel, body }));
        body.appendChild(btn);
      });
    }

    panel.appendChild(body);
    document.body.appendChild(panel);
  }

  function promptPinWithModal() {
    return new Promise((resolve) => {
      const modal = document.getElementById("customizePinModal");
      const input = document.getElementById("customizePinInput");
      const errorEl = document.getElementById("customizePinError");
      const verifyBtn = document.getElementById("customizePinVerifyBtn");
      const cancelBtn = document.getElementById("customizePinCancelBtn");

      if (!modal || !input || !verifyBtn || !cancelBtn) {
        const entered = window.prompt("Enter secret PIN:");
        resolve(entered);
        return;
      }

      if (errorEl) errorEl.textContent = "";
      input.value = "";
      modal.classList.add("active");
      modal.setAttribute("aria-hidden", "false");
      input.focus();

      function cleanup() {
        modal.classList.remove("active");
        modal.setAttribute("aria-hidden", "true");
        verifyBtn.removeEventListener("click", onVerify);
        cancelBtn.removeEventListener("click", onCancel);
        input.removeEventListener("keydown", onKeyDown);
      }

      function onVerify(e) {
        e.preventDefault();
        const entered = input.value.trim();
        if (entered === ADMIN_PIN) {
          cleanup();
          resolve(true);
        } else if (errorEl) {
          errorEl.textContent = "Incorrect PIN. Try again.";
          input.select();
        } else {
          cleanup();
          resolve(false);
        }
      }

      function onCancel(e) {
        e.preventDefault();
        cleanup();
        resolve(false);
      }

      function onKeyDown(e) {
        if (e.key === "Enter") onVerify(e);
        if (e.key === "Escape") onCancel(e);
      }

      verifyBtn.addEventListener("click", onVerify);
      cancelBtn.addEventListener("click", onCancel);
      input.addEventListener("keydown", onKeyDown);
    });
  }

  async function handleCustomizeClick(event) {
    const btn = event.target.closest("#customizeBtn");
    if (!btn) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    if (isUnlocked()) {
      renderAdminPanel();
      return;
    }

    const ok = await promptPinWithModal();
    if (ok) {
      setUnlocked(true);
      renderAdminPanel();
    }
  }

  document.addEventListener("click", handleCustomizeClick, true);

  window.AdminCustomizer = {
    register: registerCustomization,
    openPanel: renderAdminPanel,
    lock: () => {
      setUnlocked(false);
      document.getElementById("adminCustomizerPanel")?.remove();
    }
  };
})();
