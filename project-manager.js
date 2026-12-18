(() => {
  const KEY = "portfolio_custom_projects_v2", DB = "PortfolioProjectDocsDB", STORE = "docs";
  const BTN_ID = "adminAddProjectBtn", ED_ID = "projEditorModal", DOC_ID = "projDocModal";
  let editId = null, activeFilter = "All", blobUrl = null;

  const isAdmin = () => Boolean(window.AdminCustomizer?.isUnlocked?.());
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const urlOk = (u = "") => /^https?:\/\//i.test(String(u).trim()) ? String(u).trim() : "";
  const driveEmbed = (raw = "") => {
    const u = urlOk(raw);
    const f = u.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/);
    if (f) return `https://drive.google.com/embeddedfolderview?id=${f[1]}#grid`;
    const file = u.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    return file ? `https://drive.google.com/file/d/${file[1]}/preview` : u;
  };

  const openDb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => !r.result.objectStoreNames.contains(STORE) && r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const dbOp = async (mode, fn) => {
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
  };

  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(d) ? d : []; } catch { return []; } };
  const save = (list) => localStorage.setItem(KEY, JSON.stringify(list));

  const section = () => {
    const el = document.querySelector("#projects, #work, [data-projects-section]");
    if (el) return el;
    const h = [...document.querySelectorAll("h1,h2,h3,h4")].find((x) => /^(projects|work|key projects)$/i.test((x.textContent || "").trim()));
    return h ? h.closest("section") || h.parentElement : null;
  };

  const hide = (el, show) => {
    if (!el) return;
    el.hidden = !show; el.disabled = !show;
    el.style.setProperty("display", show ? "inline-flex" : "none", "important");
  };

  const closeModal = (id) => {
    const m = document.getElementById(id);
    if (!m) return;
    if (id === DOC_ID) {
      const f = m.querySelector("iframe"); if (f) f.src = "about:blank";
      if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    }
    if (id === ED_ID) editId = null;
    m.style.setProperty("display", "none", "important");
  };

  const makeModal = (id, z, maxW, html) => {
    let m = document.getElementById(id);
    if (m) return m;
    m = document.createElement("div");
    m.id = id;
    m.style.cssText = `position:fixed;inset:0;z-index:${z};background:rgba(0,0,0,.78);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px`;
    m.innerHTML = `<div class="liquid-glass-card" style="width:100%;max-width:${maxW}px;max-height:88vh;display:flex;flex-direction:column;color:#f3f4f6">${html}</div>`;
    m.addEventListener("click", (e) => e.target === m && closeModal(id));
    document.body.appendChild(m);
    return m;
  };

  const ensureBtn = () => {
    let b = document.getElementById(BTN_ID);
    if (b) return b;
    b = Object.assign(document.createElement("button"), { id: BTN_ID, type: "button", textContent: "+ Add Project" });
    b.style.cssText = "display:none !important;margin:10px 0 14px;padding:8px 16px;border-radius:999px;background:rgba(79,70,229,.3);color:#e0e7ff;border:1px solid rgba(129,140,248,.55);font-size:13px;font-weight:700;cursor:pointer";
    const s = section(), h = s?.querySelector("h1,h2,h3,h4");
    (h?.parentElement ? h.insertAdjacentElement("afterend", b) : (s || document.body).appendChild(b));
    return b;
  };

  const sync = () => {
    const ok = isAdmin();
    hide(ensureBtn(), ok);
    document.querySelectorAll("button,a,[role='button']").forEach((el) => {
      if (el.id !== BTN_ID && /^\+?add project$/i.test((el.textContent || "").trim())) hide(el, ok);
    });
    document.querySelectorAll("[data-edit],[data-del]").forEach((el) => hide(el, ok));
    if (!ok) closeModal(ED_ID);
  };

  const openEditor = (p = null) => {
    if (!isAdmin()) return sync();
    editId = p?.id || null;
    const inp = "padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(15,23,42,.78);color:#fff;font-size:13px";
    const m = makeModal(ED_ID, 10005, 540, `
      <form id="projForm" style="padding:20px;display:flex;flex-direction:column;gap:9px;overflow:auto">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 id="projFormTitle" style="margin:0;font-size:17px;font-weight:800"></h3>
          <button type="button" data-close style="background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:8px;padding:5px 10px;cursor:pointer">Close</button>
        </div>
        <input name="title" required placeholder="Project title" style="${inp}" />
        <input name="category" placeholder="Category (e.g., Full-Stack, AI/ML)" style="${inp}" />
        <input name="tags" placeholder="Tech tags (comma separated)" style="${inp}" />
        <input name="liveUrl" type="url" placeholder="Live URL (https://...)" style="${inp}" />
        <textarea name="desc" required rows="3" placeholder="Description" style="${inp};resize:vertical"></textarea>
        <input name="driveUrl" type="url" placeholder="Google Drive folder link (recommended)" style="${inp}" />
        <input name="pdf" type="file" accept="application/pdf" style="font-size:12px;color:#cbd5e1" />
        <label id="clearPdfRow" style="display:none;gap:6px;align-items:center;font-size:12px;color:#fca5a5"><input type="checkbox" name="clearPdf" /> Remove stored PDF</label>
        <button type="submit" style="margin-top:4px;padding:10px;border-radius:8px;border:0;background:#4f46e5;color:#fff;font-weight:700;cursor:pointer">Save Project</button>
      </form>`);
    const form = m.querySelector("#projForm");
    if (!form.dataset.bound) {
      form.dataset.bound = "1";
      form.querySelector("[data-close]").onclick = () => closeModal(ED_ID);
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (!isAdmin()) return closeModal(ED_ID);
        const fd = new FormData(form), list = load(), prev = editId ? list.find((x) => x.id === editId) : null;
        const docId = prev?.docId || `doc_${Date.now()}`, file = fd.get("pdf");
        let hasPdf = Boolean(prev?.hasPdf);
        if (fd.get("clearPdf")) { await dbOp("readwrite", (s) => s.delete(docId)); hasPdf = false; }
        if (file && file.size) {
          if (file.size > 15 * 1024 * 1024) return alert("PDF must be 15MB or smaller.");
          await dbOp("readwrite", (s) => s.put({ blob: file }, docId));
          hasPdf = true;
        }
        const item = {
          id: prev?.id || String(Date.now()), title: fd.get("title").trim(),
          category: (fd.get("category") || "General").trim(), tags: (fd.get("tags") || "").trim(),
          liveUrl: urlOk(fd.get("liveUrl")), desc: fd.get("desc").trim(),
          driveUrl: urlOk(fd.get("driveUrl")), docId: hasPdf ? docId : "", hasPdf
        };
        save(prev ? list.map((x) => (x.id === prev.id ? item : x)) : [item, ...list]);
        closeModal(ED_ID); render();
      };
    }
    m.querySelector("#projFormTitle").textContent = p ? "Edit Project" : "Add Project";
    form.reset();
    if (p) {
      form.title.value = p.title || ""; form.category.value = p.category || ""; form.tags.value = p.tags || "";
      form.liveUrl.value = p.liveUrl || ""; form.desc.value = p.desc || ""; form.driveUrl.value = p.driveUrl || "";
    }
    m.querySelector("#clearPdfRow").style.display = p?.hasPdf ? "flex" : "none";
    m.style.setProperty("display", "flex", "important");
  };

  const openDoc = async (p) => {
    const m = makeModal(DOC_ID, 10006, 960, `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.14)">
        <div><h3 id="docTitle" style="margin:0;font-size:16px;font-weight:800"></h3><small style="color:#cbd5e1">View-only mode; download controls omitted.</small></div>
        <button type="button" data-close style="background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:8px;padding:6px 12px;cursor:pointer">Close</button>
      </div>
      <div id="docBody" oncontextmenu="return false" style="flex:1;display:flex;min-height:68vh"></div>`);
    m.querySelector("[data-close]").onclick = () => closeModal(DOC_ID);
    const body = m.querySelector("#docBody");
    m.querySelector("#docTitle").textContent = `${p.title} - Doc`;
    let src = driveEmbed(p.driveUrl);
    if (!src && p.hasPdf && p.docId) {
      const rec = await dbOp("readonly", (s) => s.get(p.docId));
      if (rec?.blob) { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(rec.blob); src = `${blobUrl}#toolbar=0&navpanes=0`; }
    }
    body.innerHTML = src
      ? `<iframe src="${esc(src)}" sandbox="allow-scripts allow-same-origin allow-popups" style="width:100%;height:100%;border:0;background:#0f172a"></iframe>`
      : `<p style="margin:auto;color:#cbd5e1">No document attached or link is invalid.</p>`;
    m.style.setProperty("display", "flex", "important");
  };

  const render = () => {
    const s = section(); if (!s) return;
    const all = load(), cats = ["All", ...new Set(all.map((x) => x.category || "General"))];
    if (!cats.includes(activeFilter)) activeFilter = "All";
    let bar = document.getElementById("projFilterBar");
    if (!bar) { bar = document.createElement("div"); bar.id = "projFilterBar"; bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"; ensureBtn().insertAdjacentElement("afterend", bar); }
    bar.innerHTML = all.length ? cats.map((c) => `<button type="button" data-cat="${esc(c)}" class="glass-pill" style="padding:4px 12px;border-radius:999px;font-size:12px;cursor:pointer;color:${c===activeFilter?"#fff":"#cbd5e1"};border:1px solid rgba(255,255,255,.2)">${esc(c)}</button>`).join("") : "";
    bar.querySelectorAll("[data-cat]").forEach((b) => { b.onclick = () => { activeFilter = b.dataset.cat; render(); }; });

    let grid = document.getElementById("customProjectsGrid");
    if (!grid) { grid = document.createElement("div"); grid.id = "customProjectsGrid"; grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin:12px 0"; bar.insertAdjacentElement("afterend", grid); }
    const items = activeFilter === "All" ? all : all.filter((x) => (x.category || "General") === activeFilter);
    grid.innerHTML = items.map((p) => {
      const tags = (p.tags || "").split(",").map((t) => t.trim()).filter(Boolean).map((t) => `<span class="glass-pill" style="padding:2px 8px;border-radius:999px;font-size:11px;color:#e0e7ff">${esc(t)}</span>`).join("");
      return `<article class="liquid-glass-card" style="padding:18px;color:#f3f4f6;display:flex;flex-direction:column;gap:10px">
        <div style="display:flex;justify-content:space-between;gap:8px">
          <div><span class="glass-pill" style="padding:2px 9px;border-radius:999px;font-size:11px;color:#a5b4fc">${esc(p.category || "General")}</span><h4 style="margin:6px 0 0;font-size:16px;font-weight:700">${esc(p.title)}</h4></div>
          <div style="display:flex;gap:6px">
            <button data-edit="${p.id}" type="button" style="display:none;background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer">Edit</button>
            <button data-del="${p.id}" type="button" style="display:none;background:#dc2626;color:#fff;border:0;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer">Delete</button>
          </div>
        </div>
        <p style="margin:0;font-size:13px;color:#cbd5e1;line-height:1.5">${esc(p.desc)}</p>
        ${tags ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${tags}</div>` : ""}
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:auto">
          ${p.liveUrl ? `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:#a5b4fc;text-decoration:underline">Live URL</a>` : ""}
          ${(p.driveUrl || p.hasPdf) ? `<button data-doc="${p.id}" type="button" style="background:rgba(255,255,255,.1);color:#e0e7ff;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer">Doc (View)</button>` : ""}
        </div>
      </article>`;
    }).join("");

    const byId = Object.fromEntries(all.map((x) => [x.id, x]));
    grid.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => openEditor(byId[b.dataset.edit]); });
    grid.querySelectorAll("[data-del]").forEach((b) => { b.onclick = async () => {
      if (!isAdmin()) return sync();
      const p = byId[b.dataset.del]; if (p?.docId) await dbOp("readwrite", (st) => st.delete(p.docId));
      save(all.filter((x) => x.id !== b.dataset.del)); render();
    }; });
    grid.querySelectorAll("[data-doc]").forEach((b) => { b.onclick = () => openDoc(byId[b.dataset.doc]); });
    sync();
  };

  window.addEventListener("click", (e) => {
    const t = e.target?.closest?.(`#${BTN_ID},[data-open-add-project]`);
    if (!t) return; e.preventDefault(); e.stopImmediatePropagation();
    isAdmin() ? openEditor(null) : sync();
  }, true);
  window.addEventListener("keydown", (e) => e.key === "Escape" && (closeModal(ED_ID), closeModal(DOC_ID)), true);
  window.addEventListener("pageshow", sync);
  window.addEventListener("load", sync);
  window.addEventListener("storage", sync);
  window.AdminCustomizer?.onStateChange?.(sync);

  const init = () => { ensureBtn(); render(); sync(); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
  window.ProjectManager = { open: () => openEditor(null), refresh: render, syncVisibility: sync };
})();
