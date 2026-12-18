(() => {
  const DB_NAME = "PortfolioResumeDB";
  const STORE_CANDIDATES = ["resume", "resumes", "files", "pdf"];
  const KEY_CANDIDATES = ["active_resume", "resume_pdf", "current_resume", "resume"];
  const FALLBACK_PDF = "./assets/resume.pdf";
  const MODAL_ID = "resumeInteractiveModal";
  const { esc = (s) => String(s) } = window.PortfolioCore || {};

  let blobUrl = null;
  let activeTab = "pdf";
  let fallbackChecked = false;
  let fallbackAvailable = false;

  const revokeBlob = () => {
    if (!blobUrl) return;
    URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  };

  const safeFileName = (name) => {
    const clean = String(name || "Resume.pdf").replace(/[^\w.\-() ]+/g, "_").trim() || "Resume.pdf";
    return clean.toLowerCase().endsWith(".pdf") ? clean : `${clean}.pdf`;
  };

  const toRecord = (val) => {
    if (!val) return null;
    if (val instanceof Blob) return { blob: val, name: "Resume.pdf", size: val.size };
    if (val.blob instanceof Blob) return { blob: val.blob, name: val.name || "Resume.pdf", size: val.size || val.blob.size };
    if (val.file instanceof Blob) return { blob: val.file, name: val.name || val.file.name || "Resume.pdf", size: val.file.size };
    if (val.data instanceof ArrayBuffer || ArrayBuffer.isView(val.data)) {
      const blob = new Blob([val.data], { type: val.type || "application/pdf" });
      return { blob, name: val.name || "Resume.pdf", size: val.size || blob.size };
    }
    return null;
  };

  const openExistingDb = () =>
    new Promise((resolve) => {
      if (!("indexedDB" in window)) return resolve(null);
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });

  const readStoreKey = (db, storeName, key) =>
    new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

  const getStoredResume = async () => {
    const db = await openExistingDb();
    if (!db) return null;
    try {
      const stores = [...db.objectStoreNames];
      const ordered = [...new Set([...STORE_CANDIDATES, ...stores])].filter((s) => stores.includes(s));

      for (const storeName of ordered) {
        for (const key of KEY_CANDIDATES) {
          const hit = toRecord(await readStoreKey(db, storeName, key));
          if (hit) return hit;
        }
        try {
          const all = await new Promise((resolve) => {
            const tx = db.transaction(storeName, "readonly");
            const req = tx.objectStore(storeName).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
          });
          for (const item of all) {
            const hit = toRecord(item);
            if (hit) return hit;
          }
        } catch {}
      }
      return null;
    } finally {
      db.close();
    }
  };

  const savePdf = async (file, customName) => {
    const blob = file instanceof Blob ? file : new Blob([file], { type: "application/pdf" });
    const name = safeFileName(customName || file?.name || "Resume.pdf");
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("resume")) req.result.createObjectStore("resume");
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    try {
      await new Promise((res, rej) => {
        const tx = db.transaction("resume", "readwrite");
        tx.objectStore("resume").put({ name, type: "application/pdf", size: blob.size, blob, updatedAt: Date.now() }, "active_resume");
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    } finally {
      db.close();
    }
    fallbackChecked = false;
    window.dispatchEvent(new CustomEvent("portfolio:resume-updated", { detail: { action: "saved", name } }));
  };

  const clearPdf = async () => {
    const db = await openExistingDb();
    if (!db) return;
    try {
      for (const s of db.objectStoreNames) {
        await new Promise((res) => {
          const tx = db.transaction(s, "readwrite");
          tx.objectStore(s).delete("active_resume");
          tx.oncomplete = res;
          tx.onerror = res;
        });
      }
    } finally {
      db.close();
    }
    fallbackChecked = false;
    window.dispatchEvent(new CustomEvent("portfolio:resume-updated", { detail: { action: "removed" } }));
  };

  const checkFallbackPdf = async () => {
    if (fallbackChecked) return fallbackAvailable;
    fallbackChecked = true;
    try {
      const res = await fetch(FALLBACK_PDF, { method: "HEAD", cache: "no-store" });
      fallbackAvailable = res.ok;
    } catch {
      fallbackAvailable = false;
    }
    return fallbackAvailable;
  };

  const closeModal = () => {
    const m = document.getElementById(MODAL_ID);
    if (!m) return;
    const frame = m.querySelector("#resumePdfFrame");
    if (frame) frame.src = "about:blank";
    revokeBlob();
    m.style.setProperty("display", "none", "important");
  };

  const summaryHtml = `
    <div style="display:flex;flex-direction:column;gap:14px;color:#e5e7eb;font-size:13.5px;line-height:1.6">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a href="#res-overview" class="glass-pill" style="padding:4px 10px;border-radius:999px;font-size:11.5px;color:#e0e7ff;text-decoration:none">Overview</a>
        <a href="#res-skills" class="glass-pill" style="padding:4px 10px;border-radius:999px;font-size:11.5px;color:#e0e7ff;text-decoration:none">Skills</a>
        <a href="#res-projects" class="glass-pill" style="padding:4px 10px;border-radius:999px;font-size:11.5px;color:#e0e7ff;text-decoration:none">Projects</a>
        <a href="#res-edu" class="glass-pill" style="padding:4px 10px;border-radius:999px;font-size:11.5px;color:#e0e7ff;text-decoration:none">Education</a>
      </div>
      <div id="res-overview" class="glass-subcard" style="padding:16px;border-radius:14px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h4 style="margin:0 0 4px;font-size:18px;font-weight:800;color:#fff">Sk Altamash Ali</h4>
          <p style="margin:0;color:#cbd5e1">BCA Student (The Neotia University) · Software, Full-Stack Web &amp; Data Analytics</p>
          <p style="margin:6px 0 0;font-size:12px;color:#a5b4fc">Contai / Kolkata, West Bengal · github.com/Altamash-022</p>
        </div>
        <button id="resumeCopyGhBtn" type="button" class="glass-pill" style="padding:6px 12px;border-radius:8px;font-size:12px;color:#fff;cursor:pointer;align-self:flex-start">Copy GitHub</button>
      </div>
      <div id="res-skills" class="glass-subcard" style="padding:16px;border-radius:14px">
        <strong style="display:block;margin-bottom:6px;color:#fff">Core Stack</strong>
        <p style="margin:0;color:#cbd5e1">Python, Django, Flask, Streamlit, Java, C, SQL (MySQL, SQLite, Oracle), HTML/CSS/JS, Tailwind, Pandas, NumPy, scikit-learn, Power BI, Git/GitHub, Figma</p>
      </div>
      <div id="res-projects" class="glass-subcard" style="padding:16px;border-radius:14px">
        <strong style="display:block;margin-bottom:6px;color:#fff">Highlighted Work</strong>
        <ul style="margin:0;padding-left:18px;color:#cbd5e1">
          <li><strong>CineMatch:</strong> Multilingual movie recommendation app (Streamlit, TF-IDF/KNN, embeddings).</li>
          <li><strong>Logi_Predict:</strong> Delivery delay prediction web app (Django, SQLite, scikit-learn/XGBoost).</li>
          <li><strong>Restaurant Management System:</strong> Bilingual (EN/BN) QR ordering, KDS, and GST billing.</li>
        </ul>
      </div>
      <div id="res-edu" class="glass-subcard" style="padding:16px;border-radius:14px">
        <strong style="display:block;margin-bottom:6px;color:#fff">Education</strong>
        <p style="margin:0;color:#cbd5e1">Bachelor of Computer Applications (BCA), School of Science &amp; Technology, The Neotia University</p>
      </div>
    </div>`;

  const ensureModal = () => {
    let m = document.getElementById(MODAL_ID);
    if (m) return m;

    m = document.createElement("div");
    m.id = MODAL_ID;
    m.style.cssText = "position:fixed;inset:0;z-index:10007;background:rgba(0,0,0,.78);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px";
    m.innerHTML = `
      <div class="liquid-glass-card" style="width:100%;max-width:960px;height:88vh;display:flex;flex-direction:column;color:#f3f4f6">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.14);flex-wrap:wrap">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800">Interactive Resume</h3>
            <p id="resumeMetaLabel" style="margin:2px 0 0;font-size:12px;color:#cbd5e1">Loading resume...</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button id="resumeTabPdf" type="button" class="glass-pill" style="padding:6px 12px;border-radius:999px;font-size:12px;font-weight:600;color:#fff;cursor:pointer">PDF View</button>
            <button id="resumeTabSummary" type="button" class="glass-pill" style="padding:6px 12px;border-radius:999px;font-size:12px;font-weight:600;color:#cbd5e1;cursor:pointer">Summary</button>
            <a id="resumeTabLink" target="_blank" rel="noopener noreferrer" style="display:none;align-items:center;padding:6px 12px;border-radius:8px;background:rgba(255,255,255,.14);color:#fff;font-size:12px;text-decoration:none">Open Tab</a>
            <a id="resumeDownloadLink" style="display:none;align-items:center;padding:6px 12px;border-radius:8px;background:#4f46e5;color:#fff;font-size:12px;font-weight:700;text-decoration:none">Download PDF</a>
            <button id="resumeCloseBtn" type="button" style="background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer">Close</button>
          </div>
        </div>
        <div style="flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column">
          <iframe id="resumePdfFrame" style="flex:1;width:100%;min-height:68vh;border:0;border-radius:12px;background:#0f172a"></iframe>
          <div id="resumeSummaryPane" style="display:none">${summaryHtml}</div>
        </div>
      </div>`;

    document.body.appendChild(m);
    m.querySelector("#resumeCloseBtn").addEventListener("click", closeModal);
    m.addEventListener("click", (e) => { if (e.target === m) closeModal(); });
    m.querySelector("#resumeCopyGhBtn")?.addEventListener("click", async (e) => {
      try {
        await navigator.clipboard.writeText("https://github.com/Altamash-022");
        e.currentTarget.textContent = "Copied";
        setTimeout(() => { e.currentTarget.textContent = "Copy GitHub"; }, 1500);
      } catch {}
    });

    const setTab = async (tab, statusOverride = "") => {
      activeTab = tab;
      const frame = m.querySelector("#resumePdfFrame");
      const summary = m.querySelector("#resumeSummaryPane");
      const tabPdf = m.querySelector("#resumeTabPdf");
      const tabSum = m.querySelector("#resumeTabSummary");
      const dl = m.querySelector("#resumeDownloadLink");
      const openTabLink = m.querySelector("#resumeTabLink");
      const meta = m.querySelector("#resumeMetaLabel");

      const rec = await getStoredResume();
      revokeBlob();

      let pdfHref = "", fileName = "Sk_Altamash_Ali_Resume.pdf", label = "";
      if (rec?.blob) {
        const pdfBlob = rec.blob.type === "application/pdf" ? rec.blob : new Blob([rec.blob], { type: "application/pdf" });
        blobUrl = URL.createObjectURL(pdfBlob);
        pdfHref = blobUrl;
        fileName = safeFileName(rec.name);
        label = `Uploaded PDF: ${esc(fileName)}`;
      } else if (await checkFallbackPdf()) {
        pdfHref = FALLBACK_PDF;
        label = "Default PDF (./assets/resume.pdf)";
      }

      if (pdfHref) {
        dl.href = pdfHref; dl.download = fileName; dl.style.display = "inline-flex";
        openTabLink.href = pdfHref; openTabLink.style.display = "inline-flex";
      } else {
        dl.removeAttribute("href"); dl.style.display = "none";
        openTabLink.removeAttribute("href"); openTabLink.style.display = "none";
      }

      const isSummary = tab === "summary" || (!pdfHref && tab === "pdf");
      tabPdf.style.color = isSummary ? "#cbd5e1" : "#fff";
      tabSum.style.color = isSummary ? "#fff" : "#cbd5e1";

      if (isSummary) {
        frame.src = "about:blank"; frame.style.display = "none"; summary.style.display = "block";
        meta.textContent = statusOverride || (pdfHref ? `Interactive summary · ${label}` : "No PDF uploaded yet — showing interactive summary");
        return;
      }

      summary.style.display = "none";
      frame.style.display = "block";
      frame.src = pdfHref;
      meta.textContent = statusOverride || label;
    };

    m.querySelector("#resumeTabPdf").addEventListener("click", () => setTab("pdf"));
    m.querySelector("#resumeTabSummary").addEventListener("click", () => setTab("summary"));
    m._setTab = setTab;
    return m;
  };

  const openModal = async (tab = "pdf") => {
    const m = ensureModal();
    m.style.setProperty("display", "flex", "important");
    await m._setTab(tab);
  };

  const isTrigger = (el) => {
    if (!el || el.closest(`#${MODAL_ID}`)) return false;
    if (el.hasAttribute("data-open-resume") || el.id === "openResumeBtn") return true;
    return /^(resume|interactive resume|view resume)$/i.test((el.textContent || "").replace(/\s+/g, " ").trim());
  };

  window.addEventListener("click", (e) => {
    const el = e.target?.closest?.("a,button,[role='button'],[data-open-resume]");
    if (!isTrigger(el)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    openModal("pdf");
  }, true);

  window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); }, true);
  window.addEventListener("pagehide", revokeBlob);

  window.addEventListener("portfolio:resume-updated", async (e) => {
    fallbackChecked = false;
    const m = document.getElementById(MODAL_ID);
    if (!m || getComputedStyle(m).display === "none") return;
    const msg = e.detail?.action === "saved" ? `Updated: ${esc(safeFileName(e.detail.name))}` : "";
    await m._setTab("pdf", msg);
  });

  window.ResumeManager = {
    open: () => openModal("pdf"),
    openSummary: () => openModal("summary"),
    close: closeModal,
    savePdf,
    clearPdf,
    refresh: async () => {
      fallbackChecked = false;
      const m = document.getElementById(MODAL_ID);
      if (m && getComputedStyle(m).display !== "none") await m._setTab(activeTab);
    }
  };
  const hideBuiltInResumeText = () => {
    const rm = document.getElementById("resumeModal");
    if (!rm) return;
    rm.querySelectorAll("button,a").forEach((el) => {
      if (el.id === "downloadResumeBtn" || /download\s*\.?txt/i.test(el.textContent || "")) {
        el.hidden = true;
        el.style.setProperty("display", "none", "important");
      }
    });
    rm.querySelectorAll("section,div,p,ul").forEach((el) => {
      if (el.id === "uploadedResumePdfFrame" || el.closest("#uploadedResumePdfFrame")) return;
      const t = (el.textContent || "");
      if (el.children.length <= 4 && /PROFESSIONAL SUMMARY|TECHNICAL SKILLS/i.test(t) && t.length < 1500) {
        el.hidden = true;
        el.style.setProperty("display", "none", "important");
      }
    });
  };
  document.addEventListener("click", () => setTimeout(hideBuiltInResumeText, 50), true);
})();
