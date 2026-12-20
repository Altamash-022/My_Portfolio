(function () {
  "use strict";

  const CONSENT_KEY = "portfolio_cookie_consent_v1";

  // Lightweight analytics hook
  window.PortfolioAnalytics = window.PortfolioAnalytics || {
    events: [],
    track(name, detail) {
      const entry = { name, detail: detail || {}, ts: Date.now() };
      this.events.push(entry);
      window.dispatchEvent(new CustomEvent("portfolio:analytics", { detail: entry }));
    }
  };

  function setupContactValidation() {
    const contact = document.getElementById("contact");
    const form = contact ? contact.querySelector("form") : null;
    if (!form || form.dataset.portfolioHardened === "1") return;
    form.dataset.portfolioHardened = "1";

    // Hidden honeypot field for basic bot trapping
    if (!form.querySelector('input[name="website_url"]')) {
      const hp = document.createElement("input");
      hp.type = "text";
      hp.name = "website_url";
      hp.tabIndex = -1;
      hp.autocomplete = "off";
      hp.setAttribute("aria-hidden", "true");
      hp.style.cssText = "position:absolute;left:-9999px;opacity:0;pointer-events:none;";
      form.appendChild(hp);
    }

    let statusEl = form.querySelector(".portfolio-form-status");
    if (!statusEl) {
      statusEl = document.createElement("p");
      statusEl.className = "portfolio-form-status";
      statusEl.setAttribute("role", "status");
      statusEl.style.cssText = "margin-top:10px;font-size:0.85rem;color:#fda4af;min-height:20px;";
      form.appendChild(statusEl);
    }

    form.addEventListener("submit", (e) => {
      const hpVal = (form.querySelector('input[name="website_url"]')?.value || "").trim();
      if (hpVal) {
        e.preventDefault();
        statusEl.textContent = "Submission blocked.";
        return;
      }

      const emailInput = form.querySelector('input[type="email"], input[name*="email" i]');
      const msgInput = form.querySelector("textarea");
      const emailVal = (emailInput?.value || "").trim();
      const msgVal = (msgInput?.value || "").trim();

      if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        e.preventDefault();
        statusEl.textContent = "Please enter a valid email address.";
        emailInput?.focus();
        return;
      }

      if (msgVal.length < 10) {
        e.preventDefault();
        statusEl.textContent = "Please enter at least 10 characters in your message.";
        msgInput?.focus();
        return;
      }

      statusEl.style.color = "#86efac";
      statusEl.textContent = "Ready to send.";
      window.PortfolioAnalytics.track("contact_submit_validated", { inquiry: form.querySelector("select")?.value || "" });
    });
  }

  function setupCookieBanner() {
    if (document.getElementById("portfolioCookieBanner")) return;
    if (localStorage.getItem(CONSENT_KEY)) return;

    const banner = document.createElement("div");
    banner.id = "portfolioCookieBanner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Storage notice");
    banner.style.cssText =
      "position:fixed;left:16px;right:16px;bottom:16px;z-index:99990;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:14px;background:rgba(15,23,42,0.92);border:1px solid rgba(251,113,133,0.35);color:#f8fafc;font-size:0.84rem;box-shadow:0 16px 36px rgba(0,0,0,0.55);";

    const text = document.createElement("span");
    text.textContent = "This site uses local browser storage for preferences and admin editing.";

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;";

    const acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.textContent = "Got it";
    acceptBtn.style.cssText =
      "padding:6px 14px;border-radius:999px;border:1px solid rgba(254,205,211,0.35);background:#e11d48;color:#fff1f2;font-weight:700;cursor:pointer;";
    acceptBtn.addEventListener("click", () => {
      localStorage.setItem(CONSENT_KEY, "accepted");
      window.PortfolioAnalytics.track("cookie_consent", { status: "accepted" });
      banner.remove();
    });

    actions.appendChild(acceptBtn);
    banner.append(text, actions);
    document.body.appendChild(banner);
  }

  function auditLinksAndImages() {
    document.querySelectorAll("img").forEach((img) => {
      if (!img.hasAttribute("alt")) img.setAttribute("alt", "");
    });
    document.querySelectorAll('a[href^="http"]').forEach((a) => {
      if (!a.hasAttribute("rel")) a.setAttribute("rel", "noopener noreferrer");
    });
  }

  function init() {
    setupContactValidation();
    setupCookieBanner();
    auditLinksAndImages();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

