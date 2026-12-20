(function () {
  "use strict";

  const ICONS = {
    email: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
    phone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.63 2.63a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.45-1.2a2 2 0 0 1 2.11-.45c.85.3 1.73.51 2.63.63A2 2 0 0 1 22 16.92z"/></svg>`,
    location: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`
  };

  function stripOldIconsNear(target) {
    // 1. Remove any old SVG, <i>, or <img> inside the immediate row wrapper
    const row = target.closest("div, li, a") || target.parentElement;
    if (row) {
      row.querySelectorAll("svg, i, img").forEach((el) => {
        if (!el.closest(".contact-icon-badge")) el.remove();
      });
      // Remove any leading sibling icon container (e.g. a square box beside the text)
      const prev = target.previousElementSibling;
      if (prev && !prev.classList.contains("contact-icon-badge") && (prev.textContent || "").trim().length <= 2) {
        prev.remove();
      }
      const parentPrev = target.parentElement ? target.parentElement.previousElementSibling : null;
      if (
        parentPrev &&
        !parentPrev.classList.contains("contact-icon-badge") &&
        !parentPrev.querySelector("input, textarea, select") &&
        (parentPrev.textContent || "").trim().length <= 2
      ) {
        parentPrev.remove();
      }
    }

    // 2. Strip leading emojis from the label text itself if present
    target.textContent = (target.textContent || "")
      .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu, "")
      .trim();
  }

  function injectContactIcons() {
    const contact = document.getElementById("contact");
    if (!contact) return;

    const candidates = Array.from(contact.querySelectorAll("div, p, span, dt, h3, h4, label"));

    function attach(key, pattern) {
      const target = candidates.find((el) => {
        if (el.closest("form")) return false;
        if (el.children.length > 0 && !el.querySelector(".contact-icon-badge")) return false;
        const clean = (el.textContent || "")
          .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu, "")
          .trim();
        return pattern.test(clean);
      });
      if (!target) return;

      stripOldIconsNear(target);

      let badge = target.querySelector(".contact-icon-badge");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "contact-icon-badge";
        badge.dataset.contactIcon = key;
        badge.innerHTML = ICONS[key];
        target.classList.add("contact-label-with-icon");
        target.prepend(badge);
      }
    }

    attach("email", /^email$/i);
    attach("phone", /^phone$/i);
    attach("location", /^location$/i);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectContactIcons, { once: true });
  } else {
    injectContactIcons();
  }
})();

