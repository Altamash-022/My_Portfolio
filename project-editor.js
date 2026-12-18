(function () {
  "use strict";

  const STORAGE_KEY = "portfolio_custom_projects_v2";
  const ADMIN_SESSION_KEY = "portfolio_admin_unlocked";
  const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024; // ~1.5MB safety cap for localStorage

  const state = {
    modal: null,
    observer: null,
    pendingNewImageDataUrl: null,
    pendingImageRemoved: false,
    syncScheduled: false
  };

  function isAdminUnlocked() {
    if (window.isAdminUnlocked === true || window.__ADMIN_UNLOCKED__ === true) return true;
    try {
      if (sessionStorage.getItem(ADMIN_SESSION_KEY) === "true") return true;
    } catch (_) {}
    const panel = document.querySelector("#customizeDrawer, #adminPanel, [data-admin-unlocked='true']");
    if (panel && (panel.classList.contains("open") || panel.classList.contains("is-open"))) return true;
    return document.body.classList.contains("admin-unlocked") || document.body.classList.contains("admin-mode");
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeStore(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  function slugify(text, fallback) {
    const slug = String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return slug || fallback;
  }

  function getCardProjectId(card, index) {
    if (card.dataset.projectId) return card.dataset.projectId;
    const titleEl = card.querySelector("h3, h2, .project-title");
    const id = slugify(titleEl ? titleEl.textContent : "", `project-${index}`);
    card.dataset.projectId = id;
    return id;
  }

  function captureOriginalSnapshot(card) {
    if (card.dataset.origCaptured === "1") return;
    const titleEl = card.querySelector("h3, h2, .project-title");
    const descEl = card.querySelector("p");
    const imgEl = card.querySelector("img");
    const links = Array.from(card.querySelectorAll("a[href]")).map((a) => ({
      href: a.getAttribute("href"),
      text: (a.textContent || "").trim()
    }));
    const tags = Array.from(card.querySelectorAll("[data-tag], .tag, .badge")).map((el) =>
      (el.textContent || "").trim()
    );

    card.__origSnapshot = {
      title: titleEl ? titleEl.textContent.trim() : "",
      desc: descEl ? descEl.textContent.trim() : "",
      image: imgEl ? imgEl.getAttribute("src") || "" : "",
      links,
      tags
    };
    card.dataset.origCaptured = "1";
  }

  function setCardImageStrict(card, src) {
    const imgEl = card.querySelector("img");
    if (!imgEl) return;
    // Compulsory removal of previous image reference before setting new one
    imgEl.removeAttribute("src");
    imgEl.removeAttribute("srcset");
    if (src) {
      imgEl.src = src;
      imgEl.classList.remove("hidden");
    }
  }

  function applyOverrideToCard(card, override) {
    if (!override) return;
    const titleEl = card.querySelector("h3, h2, .project-title");
    const descEl = card.querySelector("p");

    if (titleEl && typeof override.title === "string" && override.title.trim()) {
      titleEl.textContent = override.title.trim();
    }
    if (descEl && typeof override.desc === "string") {
      descEl.textContent = override.desc.trim();
    }
    if (typeof override.image === "string" && override.image.length > 0) {
      setCardImageStrict(card, override.image);
    }

    if (Array.isArray(override.tags) && override.tags.length > 0) {
      const tagEls = card.querySelectorAll("[data-tag], .tag, .badge");
      if (tagEls.length > 0) {
        tagEls.forEach((el, i) => {
          if (override.tags[i]) el.textContent = override.tags[i];
        });
      }
    }

    const anchors = Array.from(card.querySelectorAll("a[href]"));
    if (override.demoUrl && anchors[0]) anchors[0].setAttribute("href", override.demoUrl);
    if (override.repoUrl && anchors[1]) anchors[1].setAttribute("href", override.repoUrl);
  }

  function applyAllOverrides() {
    const store = readStore();
    const grid = document.getElementById("projectsGrid");
    if (!grid) return;

    Array.from(grid.children).forEach((card, idx) => {
      if (card.classList.contains("admin-edit-proj-btn")) return;
      captureOriginalSnapshot(card);
      const id = getCardProjectId(card, idx);
      if (store[id]) {
        applyOverrideToCard(card, store[id]);
      }
    });
  }

  function buildModal() {
    if (state.modal) return state.modal;

    const backdrop = document.createElement("div");
    backdrop.id = "adminProjectEditorModal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "apeTitle");
    backdrop.style.cssText = [
      "position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;",
      "padding:16px;background:rgba(0,0,0,0.75);backdrop-filter:blur(8px);"
    ].join("");

    const dialog = document.createElement("div");
    dialog.style.cssText = [
      "width:min(100%,560px);max-height:90dvh;overflow-y:auto;border-radius:18px;",
      "background:#111318;color:#f4f4f5;border:1px solid rgba(255,255,255,0.14);",
      "padding:20px;box-shadow:0 24px 64px rgba(0,0,0,0.65);font-family:inherit;"
    ].join("");

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;";

    const title = document.createElement("h3");
    title.id = "apeTitle";
    title.textContent = "Edit Project (Admin Only)";
    title.style.cssText = "margin:0;font-size:1.1rem;font-weight:600;";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.setAttribute("aria-label", "Close editor");
    closeBtn.style.cssText =
      "background:#27272a;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;";

    header.append(title, closeBtn);

    function makeField(labelText, id, tagName, attrs) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-bottom:12px;";
      const label = document.createElement("label");
      label.htmlFor = id;
      label.textContent = labelText;
      label.style.cssText = "display:block;font-size:0.78rem;color:#a1a1aa;margin-bottom:5px;";

      const input = document.createElement(tagName);
      input.id = id;
      Object.entries(attrs || {}).forEach(([k, v]) => input.setAttribute(k, v));
      input.style.cssText = [
        "width:100%;box-sizing:border-box;border-radius:10px;border:1px solid #3f3f46;",
        "background:#18181b;color:#f4f4f5;padding:9px 12px;font-size:0.9rem;"
      ].join("");

      wrap.append(label, input);
      return { wrap, input };
    }

    const idInput = document.createElement("input");
    idInput.type = "hidden";
    idInput.id = "apeProjectId";

    const fTitle = makeField("Project Title", "apeTitleInput", "input", { type: "text", required: "true" });
    const fDesc = makeField("Description", "apeDescInput", "textarea", { rows: "3" });
    const fTags = makeField("Tags (comma separated)", "apeTagsInput", "input", {
      type: "text",
      placeholder: "Python, Django, Scikit-learn"
    });
    const fDemo = makeField("Live Demo URL", "apeDemoInput", "input", { type: "url", placeholder: "https://..." });
    const fRepo = makeField("Repository URL", "apeRepoInput", "input", { type: "url", placeholder: "https://github.com/..." });

    // Image section with strict old-image removal
    const imgSection = document.createElement("div");
    imgSection.style.cssText = "margin-bottom:14px;";

    const imgLabel = document.createElement("div");
    imgLabel.textContent = "Project Cover Image (Uploading a new image removes the old one)";
    imgLabel.style.cssText = "font-size:0.78rem;color:#a1a1aa;margin-bottom:6px;";

    const previewBox = document.createElement("div");
    previewBox.style.cssText = [
      "position:relative;height:170px;border-radius:12px;overflow:hidden;",
      "border:1px solid #3f3f46;background:#09090b;display:flex;align-items:center;justify-content:center;margin-bottom:8px;"
    ].join("");

    const previewImg = document.createElement("img");
    previewImg.id = "apePreviewImg";
    previewImg.alt = "Project preview";
    previewImg.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
    previewBox.appendChild(previewImg);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.id = "apeFileInput";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/gif";
    fileInput.style.cssText = "width:100%;font-size:0.84rem;color:#d4d4d8;";

    const statusMsg = document.createElement("div");
    statusMsg.id = "apeStatusMsg";
    statusMsg.style.cssText = "margin-top:6px;font-size:0.78rem;color:#fbbf24;min-height:18px;";

    imgSection.append(imgLabel, previewBox, fileInput, statusMsg);

    const footer = document.createElement("div");
    footer.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:16px;";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.textContent = "Reset Default";
    resetBtn.style.cssText =
      "background:#27272a;color:#fca5a5;border:1px solid #52525b;border-radius:10px;padding:9px 14px;cursor:pointer;font-size:0.85rem;";

    const rightActions = document.createElement("div");
    rightActions.style.cssText = "display:flex;gap:8px;";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.cssText =
      "background:#27272a;color:#e4e4e7;border:0;border-radius:10px;padding:9px 14px;cursor:pointer;font-size:0.85rem;";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Save & Replace Image";
    saveBtn.style.cssText =
      "background:#4f46e5;color:#fff;border:0;border-radius:10px;padding:9px 16px;cursor:pointer;font-size:0.85rem;font-weight:600;";

    rightActions.append(cancelBtn, saveBtn);
    footer.append(resetBtn, rightActions);

    dialog.append(header, idInput, fTitle.wrap, fDesc.wrap, fTags.wrap, fDemo.wrap, fRepo.wrap, imgSection, footer);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    function closeModal() {
      if (!isAdminUnlocked()) {
        backdrop.style.display = "none";
        return;
      }
      state.pendingNewImageDataUrl = null;
      state.pendingImageRemoved = false;
      fileInput.value = "";
      statusMsg.textContent = "";
      previewImg.removeAttribute("src");
      backdrop.style.display = "none";
    }

    closeBtn.addEventListener("click", closeModal);
    cancelBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > MAX_IMAGE_BYTES) {
        statusMsg.textContent = "Image too large for browser storage (keep under 1.5 MB).";
        fileInput.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        // Strictly remove old preview before attaching new image
        previewImg.removeAttribute("src");
        state.pendingNewImageDataUrl = String(reader.result || "");
        state.pendingImageRemoved = true;
        previewImg.src = state.pendingNewImageDataUrl;
        statusMsg.textContent = "New image staged. Old image will be removed on save.";
      };
      reader.readAsDataURL(file);
    });

    resetBtn.addEventListener("click", () => {
      if (!isAdminUnlocked()) return;
      const id = idInput.value;
      const store = readStore();
      delete store[id];
      writeStore(store);

      const grid = document.getElementById("projectsGrid");
      const card = grid && grid.querySelector(`[data-project-id="${CSS.escape(id)}"]`);
      if (card && card.__origSnapshot) {
        const snap = card.__origSnapshot;
        const titleEl = card.querySelector("h3, h2, .project-title");
        const descEl = card.querySelector("p");
        if (titleEl) titleEl.textContent = snap.title;
        if (descEl) descEl.textContent = snap.desc;
        setCardImageStrict(card, snap.image);
      }
      closeModal();
    });

    saveBtn.addEventListener("click", () => {
      if (!isAdminUnlocked()) {
        statusMsg.textContent = "Admin PIN unlock is required.";
        return;
      }

      const id = idInput.value;
      const grid = document.getElementById("projectsGrid");
      const card = grid && grid.querySelector(`[data-project-id="${CSS.escape(id)}"]`);
      const store = readStore();
      const prev = store[id] || {};

      const newTitle = fTitle.input.value.trim();
      const newDesc = fDesc.input.value.trim();
      const newTags = fTags.input.value
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const newDemo = fDemo.input.value.trim();
      const newRepo = fRepo.input.value.trim();

      // Strictly discard previous image when a new image is selected
      let finalImage = prev.image || "";
      if (state.pendingImageRemoved) {
        delete prev.image;
        finalImage = state.pendingNewImageDataUrl || "";
      }

      const nextRecord = {
        title: newTitle || prev.title || "",
        desc: newDesc,
        tags: newTags.length ? newTags : prev.tags || [],
        demoUrl: newDemo,
        repoUrl: newRepo,
        image: finalImage,
        updatedAt: Date.now()
      };

      store[id] = nextRecord;
      const saved = writeStore(store);
      if (!saved.ok) {
        statusMsg.textContent = "Storage limit reached. Try a smaller compressed image.";
        return;
      }

      if (card) {
        applyOverrideToCard(card, nextRecord);
      }
      closeModal();
    });

    state.modal = { backdrop, idInput, fTitle, fDesc, fTags, fDemo, fRepo, previewImg, statusMsg };
    return state.modal;
  }

  function openEditorForCard(card) {
    if (!isAdminUnlocked()) return;
    const modal = buildModal();
    const id = card.dataset.projectId || "";
    const store = readStore();
    const saved = store[id] || {};
    const titleEl = card.querySelector("h3, h2, .project-title");
    const descEl = card.querySelector("p");
    const imgEl = card.querySelector("img");
    const anchors = Array.from(card.querySelectorAll("a[href]"));
    const tagEls = Array.from(card.querySelectorAll("[data-tag], .tag, .badge"));

    state.pendingNewImageDataUrl = null;
    state.pendingImageRemoved = false;

    modal.idInput.value = id;
    modal.fTitle.input.value = saved.title || (titleEl ? titleEl.textContent.trim() : "");
    modal.fDesc.input.value = saved.desc ?? (descEl ? descEl.textContent.trim() : "");
    modal.fTags.input.value = (saved.tags && saved.tags.length ? saved.tags : tagEls.map((e) => e.textContent.trim())).join(", ");
    modal.fDemo.input.value = saved.demoUrl || (anchors[0] ? anchors[0].getAttribute("href") : "");
    modal.fRepo.input.value = saved.repoUrl || (anchors[1] ? anchors[1].getAttribute("href") : "");

    modal.previewImg.removeAttribute("src");
    modal.previewImg.src = saved.image || (imgEl ? imgEl.getAttribute("src") || "" : "");
    modal.statusMsg.textContent = "";
    modal.backdrop.style.display = "flex";
  }

  function syncAdminControls() {
    state.syncScheduled = false;
    const unlocked = isAdminUnlocked();
    const grid = document.getElementById("projectsGrid");
    if (!grid) return;

    if (!unlocked && state.modal) {
      state.modal.backdrop.style.display = "none";
    }

    Array.from(grid.children).forEach((card, idx) => {
      if (card.classList.contains("admin-edit-proj-btn")) return;
      captureOriginalSnapshot(card);
      getCardProjectId(card, idx);

      let btn = card.querySelector(".admin-edit-proj-btn");
      if (!unlocked) {
        if (btn) btn.remove();
        return;
      }

      if (!btn) {
        if (getComputedStyle(card).position === "static") {
          card.style.position = "relative";
        }
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "admin-edit-proj-btn";
        btn.textContent = "Edit";
        btn.style.cssText = [
          "position:absolute;top:10px;right:10px;z-index:30;",
          "padding:5px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);",
          "background:rgba(79,70,229,0.92);color:#fff;font-size:12px;font-weight:600;cursor:pointer;"
        ].join("");
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          openEditorForCard(card);
        });
        card.appendChild(btn);
      }
    });
  }

  function scheduleSync() {
    if (state.syncScheduled) return;
    state.syncScheduled = true;
    requestAnimationFrame(() => {
      applyAllOverrides();
      syncAdminControls();
    });
  }

  function init() {
    applyAllOverrides();
    syncAdminControls();

    const grid = document.getElementById("projectsGrid");
    if (grid && !state.observer) {
      state.observer = new MutationObserver(() => scheduleSync());
      state.observer.observe(grid, { childList: true, subtree: false });
    }

    window.addEventListener("storage", scheduleSync);
    window.addEventListener("portfolio:admin-state", scheduleSync);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) scheduleSync();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

