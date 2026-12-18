(function () {
  "use strict";

  const grid = document.getElementById("projectsGrid");
  if (!grid) return;

  let rafId = 0;
  let activeCard = null;
  let nextX = "50%";
  let nextY = "0%";

  function commitSheen() {
    rafId = 0;
    if (activeCard) {
      activeCard.style.setProperty("--lg-sheen-x", nextX);
      activeCard.style.setProperty("--lg-sheen-y", nextY);
    }
  }

  grid.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const card = e.target.closest("#projectsGrid > *");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      activeCard = card;
      nextX = `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`;
      nextY = `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`;
      if (!rafId) rafId = requestAnimationFrame(commitSheen);
    },
    { passive: true }
  );

  grid.addEventListener(
    "pointerleave",
    () => {
      if (activeCard) {
        activeCard.style.setProperty("--lg-sheen-x", "50%");
        activeCard.style.setProperty("--lg-sheen-y", "0%");
        activeCard = null;
      }
    },
    { passive: true }
  );
})();
