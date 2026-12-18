(function () {
  "use strict";

  const SESSION_KEY = "portfolio_admin_unlocked";
  const LOCK_COOLDOWN_MS = 350;
  let lockUntil = 0;

  function clearStorageFlags() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function forceLockDom() {
    window.isAdminUnlocked = false;
    window.__ADMIN_UNLOCKED__ = false;
    clearStorageFlags();

    document.body.classList.remove("admin-unlocked", "admin-mode");
    document.body.dataset.adminUnlocked = "false";

    document.querySelectorAll("#customizeDrawer, #adminPanel").forEach((el) => {
      el.classList.remove("open", "is-open", "active");
      el.setAttribute("data-admin-unlocked", "false");
      el.setAttribute("aria-hidden", "true");
    });

    document
      .querySelectorAll(".admin-edit-proj-btn, .admin-delete-proj-btn")
      .forEach((btn) => btn.remove());

    const bar = document.getElementById("adminProjectToolbar");
    if (bar) bar.style.display = "none";

    ["adminProjectEditorModal", "adminFallbackAddModal"].forEach((id) => {
      const modal = document.getElementById(id);
      if (modal) modal.style.display = "none";
    });

    const nativeModal = document.getElementById("addProjectModal");
    if (nativeModal) {
      nativeModal.classList.add("hidden");
      nativeModal.style.display = "none";
    }
  }

  function lockAdminNow() {
    lockUntil = Date.now() + LOCK_COOLDOWN_MS;
    forceLockDom();
    window.dispatchEvent(new CustomEvent("portfolio:admin-state", { detail: { unlocked: false } }));

    // Re-check across microtask, RAF, and short settle window so late handlers cannot re-open UI
    queueMicrotask(forceLockDom);
    requestAnimationFrame(() => {
      forceLockDom();
      setTimeout(() => {
        if (Date.now() < lockUntil) {
          forceLockDom();
        }
      }, 120);
    });
  }

  window.portfolioAdminLock = {
    lock: lockAdminNow,
    isLockedWindow: () => Date.now() < lockUntil
  };

  // Guard sessionStorage writes briefly right after a lock click
  try {
    const origSetItem = sessionStorage.setItem.bind(sessionStorage);
    sessionStorage.setItem = function (key, value) {
      if (key === SESSION_KEY && value === "true" && Date.now() < lockUntil) {
        return;
      }
      return origSetItem(key, value);
    };
  } catch (_) {}

  document.addEventListener(
    "click",
    (e) => {
      const target = e.target.closest("button, a, [role='button']");
      if (!target) return;
      const meta = `${target.id || ""} ${target.className || ""} ${target.getAttribute("aria-label") || ""} ${target.textContent || ""}`.toLowerCase();
      const isLockControl =
        /\block\b/.test(meta) ||
        meta.includes("customize-lock") ||
        meta.includes("admin-lock");

      if (isLockControl && !meta.includes("unlock")) {
        lockAdminNow();
      }
    },
    true
  );

  window.addEventListener("portfolio:admin-state", (e) => {
    const unlocked = e && e.detail && typeof e.detail.unlocked === "boolean"
      ? e.detail.unlocked
      : window.isAdminUnlocked === true || window.__ADMIN_UNLOCKED__ === true;

    if (!unlocked || Date.now() < lockUntil) {
      forceLockDom();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const editorModal = document.getElementById("adminProjectEditorModal");
      const fallbackModal = document.getElementById("adminFallbackAddModal");
      if (editorModal && editorModal.style.display !== "none") editorModal.style.display = "none";
      if (fallbackModal && fallbackModal.style.display !== "none") fallbackModal.style.display = "none";
    }
  });
})();
