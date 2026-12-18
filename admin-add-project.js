(function () {
  "use strict";

  const ADMIN_SESSION_KEY = "portfolio_admin_unlocked";
  const CUSTOM_PROJECTS_KEY = "portfolio_added_projects_v1";
  const OVERRIDES_KEY = "portfolio_custom_projects_v2";
  const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB safety cap

  const state = {
    observer: null,
    syncQueued: false,
    pendingImageDataUrl: null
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

  function readList(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      if (key === CUSTOM_PROJECTS_KEY) return Array.isArray(parsed) ? parsed : [];
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return key === CUSTOM_PROJECTS_KEY ? [] : {};
    }
  }

  function writeList(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  function emitSync() {
    window.dispatchEvent(new CustomEvent("portfolio:projects-updated"));
  }

  function createProjectCard(proj) {
    const card = document.createElement("article");
    card.className =
      "custom-added-project rounded-2xl border border-zinc-800 bg-zinc-900/80 overflow-hidden flex flex-col relative";
    card.dataset.projectId = proj.id;
    card.dataset.customProject = "1";

    const imgWrap = document.createElement("div");
    imgWrap.className = "h-44 w-full bg-zinc-950 overflow-hidden";

    if (proj.image) {
      const img = document.createElement("img");
      img.src = proj.image;
      img.alt = proj.title || "Project image";
      img.className = "w-full h-full object-cover";
      imgWrap.appendChild(img);
    }

    const body = document.createElement("div");
    body.className = "p-4 flex-1 flex flex-col justify-between gap-3";

    const top = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.className = "text-base font-semibold text-zinc-100";
    h3.textContent = proj.title || "Untitled Project";

    const p = document.createElement("p");
    p.className = "text-sm text-zinc-400 mt-1";
    p.textContent = proj.desc || "";

    top.append(h3, p);

    const tagsWrap = document.createElement("div");
    tagsWrap.className = "flex flex-wrap gap-1.5";
    (Array.isArray(proj.tags) ? proj.tags : []).forEach((t) => {
      const chip = document.createElement("span");
      chip.className = "tag text-xs px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300";
      chip.textContent = t;
      tagsWrap.appendChild(chip);
    });

    const footer = document.createElement("div");
    footer.className = "flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs";

    const links = document.createElement("div");
    links.className = "flex gap-3";
    if (proj.demoUrl) {
      const a = document.createElement("a");
      a.href = proj.demoUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "text-indigo-400 hover:underline";
      a.textContent = "Live";
      links.appendChild(a);
    }
    if (proj.repoUrl) {
      const a = document.createElement("a");
      a.href = proj.repoUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "text-zinc-300 hover:underline";
      a.textContent = "Code";
      links.appendChild(a);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "admin-delete-proj-btn px-2.5 py-1 rounded-md bg-red-600/80 hover:bg-red-500 text-white font-medium";
    delBtn.textContent = "Delete";
    delBtn.style.display = isAdminUnlocked() ? "inline-flex" : "none";
    delBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isAdminUnlocked()) return;
      const list = readList(CUSTOM_PROJECTS_KEY).filter((item) => item.id !== proj.id);
      writeList(CUSTOM_PROJECTS_KEY, list);
      const overrides = readList(OVERRIDES_KEY);
      delete overrides[proj.id];
      writeList(OVERRIDES_KEY, overrides);
      card.remove();
      emitSync();
    });

    footer.append(links, delBtn);
    body.append(top, tagsWrap, footer);
    card.append(imgWrap, body);
    return card;
  }

  function renderCustomProjects() {
    const grid = document.getElementById("projectsGrid");
    if (!grid) return;

    const list = readList(CUSTOM_PROJECTS_KEY);
    const existingIds = new Set(
      Array.from(grid.querySelectorAll("[data-custom-project='1']")).map((el) => el.dataset.projectId)
    );

    list.forEach((proj) => {
      if (!proj || !proj.id || existingIds.has(proj.id)) return;
      grid.appendChild(createProjectCard(proj));
    });
  }

  function buildFallbackModal() {
    let backdrop = document.getElementById("adminFallbackAddModal");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "adminFallbackAddModal";
    backdrop.style.cssText = [
      "position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;",
      "padding:16px;background:rgba(0,0,0,0.75);backdrop-filter:blur(8px);"
    ].join("");

    const panel = document.createElement("div");
    panel.style.cssText = [
      "width:min(100%,540px);max-height:90dvh;overflow-y:auto;border-radius:18px;",
      "background:#111318;color:#f4f4f5;border:1px solid rgba(255,255,255,0.14);padding:20px;"
    ].join("");

    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;";
    const h3 = document.createElement("h3");
    h3.textContent = "Add New Project (Admin)";
    h3.style.cssText = "margin:0;font-size:1.05rem;font-weight:600;";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.style.cssText = "background:#27272a;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;";
    head.append(h3, closeBtn);

    function inputField(labelText, placeholder, type) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-bottom:11px;";
      const lbl = document.createElement("label");
      lbl.textContent = labelText;
      lbl.style.cssText = "display:block;font-size:0.78rem;color:#a1a1aa;margin-bottom:4px;";
      const inp = document.createElement(type === "textarea" ? "textarea" : "input");
      if (type !== "textarea") inp.type = type || "text";
      if (type === "textarea") inp.rows = 3;
      inp.placeholder = placeholder || "";
      inp.style.cssText =
        "width:100%;box-sizing:border-box;border-radius:10px;border:1px solid #3f3f46;background:#18181b;color:#f4f4f5;padding:9px 12px;";
      wrap.append(lbl, inp);
      return { wrap, inp };
    }

    const fTitle = inputField("Project Title *", "e.g. Logi_Predict", "text");
    const fDesc = inputField("Description", "Short summary of the project", "textarea");
    const fTags = inputField("Tags (comma separated)", "Python, Django, ML", "text");
    const fDemo = inputField("Live URL", "https://...", "url");
    const fRepo = inputField("GitHub URL", "https://github.com/...", "url");

    const imgWrap = document.createElement("div");
    imgWrap.style.cssText = "margin-bottom:12px;";
    const imgLbl = document.createElement("label");
    imgLbl.textContent = "Cover Image (Required for new project; replaces previous preview)";
    imgLbl.style.cssText = "display:block;font-size:0.78rem;color:#a1a1aa;margin-bottom:4px;";

    const preview = document.createElement("img");
    preview.alt = "Preview";
    preview.style.cssText =
      "display:none;width:100%;height:150px;object-fit:cover;border-radius:10px;border:1px solid #3f3f46;margin-bottom:8px;";

    const fileInp = document.createElement("input");
    fileInp.type = "file";
    fileInp.accept = "image/png,image/jpeg,image/webp,image/gif";
    fileInp.style.cssText = "width:100%;font-size:0.84rem;color:#d4d4d8;";

    const msg = document.createElement("div");
    msg.style.cssText = "font-size:0.78rem;color:#fbbf24;margin-top:6px;min-height:18px;";
    imgWrap.append(imgLbl, preview, fileInp, msg);

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:12px;";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.cssText = "background:#27272a;color:#e4e4e7;border:0;border-radius:10px;padding:9px 14px;cursor:pointer;";

    const submitBtn = document.createElement("button");
    submitBtn.type = "button";
    submitBtn.textContent = "Add Project";
    submitBtn.style.cssText =
      "background:#4f46e5;color:#fff;border:0;border-radius:10px;padding:9px 16px;font-weight:600;cursor:pointer;";

    actions.append(cancelBtn, submitBtn);
    panel.append(head, fTitle.wrap, fDesc.wrap, fTags.wrap, fDemo.wrap, fRepo.wrap, imgWrap, actions);
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    function close() {
      state.pendingImageDataUrl = null;
      fileInp.value = "";
      preview.removeAttribute("src");
      preview.style.display = "none";
      msg.textContent = "";
      backdrop.style.display = "none";
    }

    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });

    fileInp.addEventListener("change", () => {
      const file = fileInp.files && fileInp.files[0];
      if (!file) return;
      if (file.size > MAX_IMAGE_BYTES) {
        msg.textContent = "Image too large (max 1.5 MB).";
        fileInp.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        preview.removeAttribute("src");
        state.pendingImageDataUrl = String(reader.result || "");
        preview.src = state.pendingImageDataUrl;
        preview.style.display = "block";
        msg.textContent = "Image ready.";
      };
      reader.readAsDataURL(file);
    });

    submitBtn.addEventListener("click", () => {
      if (!isAdminUnlocked()) {
        msg.textContent = "Admin unlock required.";
        return;
      }
      const titleVal = fTitle.inp.value.trim();
      if (!titleVal) {
        msg.textContent = "Project title is required.";
        return;
      }

      const item = {
        id: "custom-" + Date.now().toString(36),
        title: titleVal,
        desc: fDesc.inp.value.trim(),
        tags: fTags.inp.value
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        demoUrl: fDemo.inp.value.trim(),
        repoUrl: fRepo.inp.value.trim(),
        image: state.pendingImageDataUrl || ""
      };

      const list = readList(CUSTOM_PROJECTS_KEY);
      list.unshift(item);
      const saved = writeList(CUSTOM_PROJECTS_KEY, list);
      if (!saved.ok) {
        msg.textContent = "Storage limit exceeded. Use a smaller image.";
        return;
      }

      const grid = document.getElementById("projectsGrid");
      if (grid) grid.prepend(createProjectCard(item));

      fTitle.inp.value = "";
      fDesc.inp.value = "";
      fTags.inp.value = "";
      fDemo.inp.value = "";
      fRepo.inp.value = "";
      close();
      emitSync();
    });

    return backdrop;
  }

  function findExistingAddButton() {
    return Array.from(document.querySelectorAll("button, a")).find((el) => {
      if (el.id === "adminAddProjectBtn" || el.id === "adminExportProjectsBtn") return false;
      const meta = `${el.id || ""} ${el.className || ""}`.toLowerCase();
      const txt = (el.textContent || "").trim().toLowerCase();
      return meta.includes("addproject") || meta.includes("add-project") || txt === "+ add project" || txt === "add project";
    });
  }

  function openAddModal() {
    if (!isAdminUnlocked()) return;
    const nativeModal = document.getElementById("addProjectModal");
    if (nativeModal) {
      nativeModal.classList.remove("hidden");
      nativeModal.style.display = "flex";
      return;
    }
    const existing = findExistingAddButton();
    if (existing) {
      existing.classList.remove("hidden");
      existing.style.display = "";
      existing.click();
      return;
    }
    const fallback = buildFallbackModal();
    fallback.style.display = "flex";
  }

  function exportJsonBackup() {
    if (!isAdminUnlocked()) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      addedProjects: readList(CUSTOM_PROJECTS_KEY),
      overrides: readList(OVERRIDES_KEY)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "portfolio-projects-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function ensureToolbar() {
    const grid = document.getElementById("projectsGrid");
    const section = document.getElementById("projects") || (grid ? grid.parentElement : null);
    if (!section || !grid) return null;

    let bar = document.getElementById("adminProjectToolbar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "adminProjectToolbar";
      bar.style.cssText = "display:none;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-bottom:14px;";

      const addBtn = document.createElement("button");
      addBtn.id = "adminAddProjectBtn";
      addBtn.type = "button";
      addBtn.textContent = "+ Add Project";
      addBtn.style.cssText =
        "padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:#4f46e5;color:#fff;font-size:13px;font-weight:600;cursor:pointer;";
      addBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openAddModal();
      });

      const expBtn = document.createElement("button");
      expBtn.id = "adminExportProjectsBtn";
      expBtn.type = "button";
      expBtn.textContent = "Export JSON";
      expBtn.style.cssText =
        "padding:8px 12px;border-radius:10px;border:1px solid #3f3f46;background:#18181b;color:#e4e4e7;font-size:12px;font-weight:500;cursor:pointer;";
      expBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        exportJsonBackup();
      });

      bar.append(expBtn, addBtn);
      grid.parentElement.insertBefore(bar, grid);
    }
    return bar;
  }

  function syncVisibility() {
    state.syncQueued = false;
    const unlocked = isAdminUnlocked();
    renderCustomProjects();

    const bar = ensureToolbar();
    if (bar) bar.style.display = unlocked ? "flex" : "none";

    const existing = findExistingAddButton();
    if (existing) {
      existing.classList.toggle("hidden", !unlocked);
      existing.style.display = unlocked ? "" : "none";
    }

    document.querySelectorAll(".admin-delete-proj-btn").forEach((btn) => {
      btn.style.display = unlocked ? "inline-flex" : "none";
    });

    const nativeModal = document.getElementById("addProjectModal");
    const fallbackModal = document.getElementById("adminFallbackAddModal");
    if (!unlocked) {
      if (nativeModal) {
        nativeModal.classList.add("hidden");
        nativeModal.style.display = "none";
      }
      if (fallbackModal) fallbackModal.style.display = "none";
    }
  }

  function queueSync() {
    if (state.syncQueued) return;
    state.syncQueued = true;
    requestAnimationFrame(syncVisibility);
  }

  function init() {
    syncVisibility();

    const section = document.getElementById("projects") || document.body;
    if (!state.observer) {
      state.observer = new MutationObserver(() => queueSync());
      state.observer.observe(section, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
      });
    }

    window.addEventListener("storage", queueSync);
    window.addEventListener("portfolio:admin-state", queueSync);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) queueSync();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
