(() => {
  const PIN = "1234";
  const KEY = "portfolio_admin_unlocked";
  const DB_NAME = "PortfolioResumeDB";
  const STORE = "resume";
  const DOC_KEY = "active_resume";
  const MAX_BYTES = 15 * 1024 * 1024;
  const hooks = new Set();
  window.__USE_ADMIN_CUSTOMIZER__ = true;

  const unlocked = () => sessionStorage.getItem(KEY) === "true";
  const setUnlocked = (v) => {
    if (v) {
      sessionStorage.setItem(KEY, "true");
    } else {
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem("isAdminUnlocked");
      localStorage.removeItem(KEY);
    }
  };

  const formatSize = (bytes = 0) =>
    bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const openResumeDb = () =>
    new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        const db = req.result;
        if (db.objectStoreNames.contains(STORE)) return res(db);
        const nextVer = db.version + 1;
        db.close();
        const up = indexedDB.open(DB_NAME, nextVer);
        up.onupgradeneeded = () => {
          if (!up.result.objectStoreNames.contains(STORE)) up.result.createObjectStore(STORE);
        };
        up.onsuccess = () => res(up.result);
        up.onerror = () => rej(up.error || new Error("Store upgrade failed"));
      };
      req.onerror = () => rej(req.error || new Error("IndexedDB unavailable"));
    });

  const resumeDbOp = async (mode, fn) => {
    const db = await openResumeDb();
    try {
      return await new Promise((res, rej) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error || new Error("Store request failed"));
        tx.onabort = () => rej(tx.error || new Error("Transaction aborted"));
        tx.onerror = () => rej(tx.error || new Error("Transaction error"));
      });
    } finally {
      db.close();
    }
  };

  const emitResumeUpdate = (meta) => {
    window.dispatchEvent(new CustomEvent("portfolio:resume-updated", { detail: meta }));
    window.ResumeManager?.refresh?.();
  };

  const setDrawer = (open) => {
    const d = document.getElementById("customizeDrawer");
    if (!d) return;
    d.classList.toggle("hidden", !open);
    d.style.setProperty("display", open ? "flex" : "none", "important");
  };

  const refreshResumeStatus = async (box) => {
    const status = box?.querySelector("#drawerPdfStatus");
    const delBtn = box?.querySelector("#drawerPdfRemoveBtn");
    if (!status) return;
    try {
      const rec = await resumeDbOp("readonly", (s) => s.get(DOC_KEY));
      if (rec?.blob) {
        const sizeLabel = rec.size ? ` (${formatSize(rec.size)})` : "";
        status.textContent = `Saved: ${rec.name || "resume.pdf"}${sizeLabel}`;
        if (delBtn) delBtn.disabled = false;
      } else {
        status.textContent = "No PDF saved";
        if (delBtn) delBtn.disabled = true;
      }
    } catch {
      status.textContent = "Ready";
    }
  };

  const ensureDrawerResumeUpload = async () => {
    const drawer = document.getElementById("customizeDrawer");
    if (!drawer || !unlocked()) return;

    let box = drawer.querySelector("#drawerPdfUploadBox");
    if (!box) {
      document.getElementById("drawerPdfUploadBox")?.remove();
      box = document.createElement("div");
      box.id = "drawerPdfUploadBox";
      box.className = "glass-subcard";
      box.style.cssText =
        "margin:12px 0;padding:12px 14px;border-radius:14px;display:flex;flex-direction:column;gap:8px;color:#f3f4f6;";
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:13px;">Resume PDF (Admin)</strong>
          <span id="drawerPdfStatus" style="font-size:11px;color:#cbd5e1;">Checking...</span>
        </div>
        <input id="drawerPdfFileInput" type="file" accept="application/pdf,.pdf" style="font-size:12px;color:#e2e8f0;" />
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="drawerPdfUploadBtn" type="button" style="padding:6px 12px;border-radius:8px;border:0;background:#4f46e5;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Upload PDF</button>
          <button id="drawerPdfViewBtn" type="button" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#e0e7ff;font-size:12px;cursor:pointer;">Preview</button>
          <button id="drawerPdfRemoveBtn" type="button" disabled style="padding:6px 12px;border-radius:8px;border:1px solid rgba(248,113,113,0.4);background:rgba(220,38,38,0.25);color:#fecaca;font-size:12px;cursor:pointer;">Remove</button>
        </div>`;

      const body = drawer.querySelector("form, [data-customize-body]") || drawer;
      body.appendChild(box);

      const status = box.querySelector("#drawerPdfStatus");
      const fileInput = box.querySelector("#drawerPdfFileInput");
      const uploadBtn = box.querySelector("#drawerPdfUploadBtn");
      const removeBtn = box.querySelector("#drawerPdfRemoveBtn");

      uploadBtn.addEventListener("click", async () => {
        const file = fileInput.files?.[0];
        if (!file) return (status.textContent = "Choose a PDF first");
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) return (status.textContent = "PDF files only");
        if (file.size > MAX_BYTES) return (status.textContent = "Max 15 MB");

        uploadBtn.disabled = true;
        status.textContent = "Saving...";
        try {
          const buffer = await file.arrayBuffer();
          const payload = {
            name: file.name,
            type: "application/pdf",
            size: file.size,
            blob: new Blob([buffer], { type: "application/pdf" }),
            updatedAt: Date.now()
          };
          await resumeDbOp("readwrite", (s) => s.put(payload, DOC_KEY));
          if (typeof window.ResumeManager?.savePdf === "function") {
            await window.ResumeManager.savePdf(file);
          }
          fileInput.value = "";
          await refreshResumeStatus(box);
          emitResumeUpdate({ action: "saved", name: payload.name, size: payload.size });
        } catch (err) {
          console.error("Resume PDF upload error:", err);
          status.textContent = `Upload failed: ${err?.message || "storage error"}`;
        } finally {
          uploadBtn.disabled = false;
        }
      });

      removeBtn.addEventListener("click", async () => {
        removeBtn.disabled = true;
        status.textContent = "Removing...";
        try {
          await resumeDbOp("readwrite", (s) => s.delete(DOC_KEY));
          if (typeof window.ResumeManager?.clearPdf === "function") {
            await window.ResumeManager.clearPdf();
          }
          await refreshResumeStatus(box);
          emitResumeUpdate({ action: "removed" });
        } catch (err) {
          console.error("Resume PDF remove error:", err);
          status.textContent = `Remove failed: ${err?.message || "storage error"}`;
        }
      });

      box.querySelector("#drawerPdfViewBtn").addEventListener("click", async () => {
        if (typeof window.ResumeManager?.open === "function") return window.ResumeManager.open();
        const modal = document.getElementById("pdfResumeManagerModal");
        if (modal) return modal.style.setProperty("display", "flex", "important");
        const rec = await resumeDbOp("readonly", (s) => s.get(DOC_KEY));
        if (!rec?.blob) return (status.textContent = "No PDF saved");
        const url = URL.createObjectURL(rec.blob);
        window.open(url, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      });
    }

    await refreshResumeStatus(box);
  };

  const hideAdminControls = () => {
    setDrawer(false);
    document.getElementById("drawerPdfUploadBox")?.remove();
    document.getElementById("adminAddProjectBtn")?.style.setProperty("display", "none", "important");
    document.getElementById("adminAddProjectModal")?.style.setProperty("display", "none", "important");
    document.getElementById("pdfResumeManagerModal")?.style.setProperty("display", "none", "important");
    document.querySelectorAll("[data-custom-project-del]").forEach((el) => {
      el.style.setProperty("display", "none", "important");
    });

    const customSection = document.getElementById("customizeSection") || document.querySelector("[data-customize-section]");
    if (customSection) {
      customSection.classList.add("hidden");
      customSection.style.setProperty("display", "none", "important");
    }
  };

  const notify = (isOpen) => {
    hooks.forEach((fn) => {
      try { fn({ unlocked: isOpen }); } catch {}
    });
  };

  const lock = () => {
    setUnlocked(false);
    hideAdminControls();
    notify(false);
    if (document.getElementById("customizeSection") || document.querySelector("[data-customize-section]")) {
      document.getElementById("home")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const lockOnRefresh = () => {
    setUnlocked(false);
    hideAdminControls();
    notify(false);
  };

  const openPanel = () => {
    setDrawer(true);
    ensureDrawerResumeUpload();
    notify(true);
  };

  const askPin = () => new Promise((resolve) => {
    const modal = document.getElementById("customizePinModal");
    const input = document.getElementById("customizePinInput");
    const err = document.getElementById("customizePinError");
    const okBtn = document.getElementById("customizePinVerifyBtn");
    const noBtn = document.getElementById("customizePinCancelBtn");
    if (!modal || !input || !okBtn || !noBtn) return resolve(window.prompt("Enter secret PIN:") === PIN);

    if (err) err.textContent = "";
    input.value = "";
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    modal.style.setProperty("display", "flex", "important");
    modal.style.setProperty("z-index", "10001", "important");
    input.focus();

    const done = (val) => {
      modal.classList.remove("active");
      modal.setAttribute("aria-hidden", "true");
      modal.style.setProperty("display", "none", "important");
      okBtn.removeEventListener("click", onOk, true);
      noBtn.removeEventListener("click", onNo, true);
      input.removeEventListener("keydown", onKey, true);
      modal.removeEventListener("click", onBackdrop, true);
      resolve(val);
    };

    const onOk = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (input.value.trim() === PIN) return done(true);
      if (err) err.textContent = "Wrong PIN. Try again.";
      input.select();
    };

    const onNo = (e) => {
      e.preventDefault();
      e.stopPropagation();
      done(false);
    };

    const onBackdrop = (e) => {
      if (e.target === modal) done(false);
    };

    const onKey = (e) => {
      if (e.key === "Enter") onOk(e);
      if (e.key === "Escape") onNo(e);
    };

    okBtn.addEventListener("click", onOk, true);
    noBtn.addEventListener("click", onNo, true);
    input.addEventListener("keydown", onKey, true);
    modal.addEventListener("click", onBackdrop, true);
  });

  const isLockButton = (el) => {
    const btn = el?.closest?.("button, [role='button']");
    if (!btn) return false;
    if (btn.id === "lockCustomizeBtn" || btn.hasAttribute("data-lock-admin")) return true;
    const text = (btn.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    return text === "lock" || text.startsWith("lock ");
  };

  window.addEventListener("click", async (e) => {
    if (isLockButton(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      lock();
      return;
    }

    const btn = e.target.closest("#customizeBtn");
    if (btn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (unlocked() || await askPin()) {
        setUnlocked(true);
        openPanel();
      }
      return;
    }

    const drawer = document.getElementById("customizeDrawer");
    if (!drawer || drawer.classList.contains("hidden")) return;

    if (e.target.closest("#closeCustomize") || e.target === drawer) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setDrawer(false);
    }
  }, true);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const d = document.getElementById("customizeDrawer");
      if (d && !d.classList.contains("hidden")) setDrawer(false);
    }
  }, true);

  const wireIcons = () => document.querySelectorAll("#customizeBtn svg, #customizeBtn svg *, #customizeBtn i, #customizeBtn span")
    .forEach((el) => { el.style.pointerEvents = "none"; });

  lockOnRefresh();
  window.addEventListener("pageshow", lockOnRefresh);
  window.addEventListener("DOMContentLoaded", () => {
    wireIcons();
    lockOnRefresh();
  });

  window.AdminCustomizer = {
    isUnlocked: unlocked,
    open: openPanel,
    closeDrawer: () => setDrawer(false),
    lock,
    lockOnRefresh,
    onStateChange: (fn) => { if (typeof fn === "function") hooks.add(fn); }
  };
})();
