(() => {
  function findProfileCard() {
    const candidates = Array.from(document.querySelectorAll("div, section, article"));
    return candidates
      .filter((el) => {
        const t = el.textContent || "";
        return t.includes("Local Time (IST)") && t.includes("Projects") && t.includes("Certifications");
      })
      .sort((a, b) => a.innerHTML.length - b.innerHTML.length)[0] || null;
  }

  function applyLiquidGlass() {
    const card = findProfileCard();
    if (!card) return;

    if (!card.classList.contains("liquid-glass-card")) {
      card.classList.add("liquid-glass-card");
    }

    card.querySelectorAll("div, span, a").forEach((el) => {
      if (el.classList.contains("glass-subcard") || el.classList.contains("glass-pill")) return;
      const text = (el.textContent || "").trim();
      const style = getComputedStyle(el);
      const hasBg = style.backgroundColor && style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent";
      const hasRadius = parseFloat(style.borderRadius) >= 8;

      if (text.includes("Internships") && text.length < 25 && hasRadius) {
        el.classList.add("glass-pill");
        return;
      }

      if (
        el.tagName === "DIV" &&
        hasBg &&
        hasRadius &&
        el.clientWidth > 60 &&
        el.clientHeight > 30 &&
        el.clientHeight < 140
      ) {
        el.classList.add("glass-subcard");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyLiquidGlass);
  } else {
    applyLiquidGlass();
  }

  window.addEventListener("load", applyLiquidGlass);
  window.LiquidGlass = { refresh: applyLiquidGlass };
})();
