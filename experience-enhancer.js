(function () {
  "use strict";

  const SESSION_KEY = "portfolio_admin_unlocked";
  const CUSTOM_EXP_KEY = "portfolio_custom_experiences_v1";
  const OVERRIDE_EXP_KEY = "portfolio_override_experiences_v1";
  const DELETED_EXP_KEY = "portfolio_deleted_experiences_v1";

  const EMPLOYMENT_TYPES = ["Intern", "Full Time", "Apprenticeship", "Contract", "Education"];
  const SOURCE_OPTIONS = ["Provided by college", "LinkedIn", "Others"];

  let modalState = null;
  let listenersBound = false;
  let renderQueued = false;
  let lastUnlockedState = null;
  let sectionObserver = null;
  let observedSection = null;
  let observerPauseUntil = 0;

  function isAdminUnlocked() {
    if (window.__JOURNEY_FORCE_ADMIN__ === true) return true;
    if (window.isAdminUnlocked === true || window.__ADMIN_UNLOCKED__ === true) return true;
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "true") return true;
      for (const k of Object.keys(sessionStorage)) {
        if (/admin|unlock|auth/i.test(k) && /^(true|1|unlocked)$/i.test(String(sessionStorage.getItem(k)))) {
          return true;
        }
      }
    } catch (_) {}
    if (
      document.body.classList.contains("admin-unlocked") ||
      document.body.classList.contains("admin-mode") ||
      document.body.dataset.adminUnlocked === "true"
    ) {
      return true;
    }
    const lock = window.portfolioAdminLock;
    if (lock && typeof lock.isLockedWindow === "function" && lock.isLockedWindow()) return false;
    return false;
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function canMove(parent, child) {
    return Boolean(parent && child && parent !== child && !child.contains(parent));
  }

  function safeAppend(parent, child) {
    if (!canMove(parent, child)) return;
    if (parent.lastElementChild !== child) parent.appendChild(child);
  }

  function safeInsertBefore(parent, child, beforeNode) {
    if (!canMove(parent, child)) return;
    if (beforeNode && beforeNode.parentNode === parent) {
      if (beforeNode.previousSibling !== child) parent.insertBefore(child, beforeNode);
      return;
    }
    parent.prepend(child);
  }

  function rescueContactSection(journey) {
    const contact = document.getElementById("contact");
    if (!journey || !contact) return;
    if (journey.contains(contact) && journey.parentElement) {
      journey.parentElement.insertBefore(contact, journey.nextSibling);
    }
    contact.querySelectorAll(".exp-card-actions, .exp-legacy-actions, #expAdminBar, #expCustomHost").forEach((el) => el.remove());
  }

  function makeInitials(name) {
    const parts = String(name || "").trim().split(/[\s&/,-]+/).filter(Boolean);
    return (parts.slice(0, 2).map((p) => p[0] || "").join("") || "EX").toUpperCase();
  }

  function isSafeHttpUrl(val) {
    try {
      const u = new URL(String(val || "").trim());
      return u.protocol === "https:" || u.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function extractDomain(websiteOrOrg) {
    const raw = String(websiteOrOrg || "").trim().toLowerCase();
    if (!raw) return "";
    if (isSafeHttpUrl(raw)) {
      try {
        return new URL(raw).hostname.replace(/^www\./, "");
      } catch (_) {}
    }
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(raw)) return raw.replace(/^www\./, "");
    const known = {
      webel: "webel.in",
      dataspace: "dataspaceacademy.com",
      neotia: "tnu.in",
      linkedin: "linkedin.com"
    };
    for (const [key, domain] of Object.entries(known)) {
      if (raw.includes(key)) return domain;
    }
    return "";
  }

  function buildFaviconBadge(orgName, websiteOrLogo) {
    const badge = document.createElement("span");
    badge.className = "exp-favicon-badge";
    badge.setAttribute("aria-hidden", "true");

    const fallback = document.createElement("span");
    fallback.textContent = makeInitials(orgName);
    badge.appendChild(fallback);

    const directUrl = String(websiteOrLogo || "").trim();
    const domain = extractDomain(directUrl || orgName);
    const src =
      isSafeHttpUrl(directUrl) && /\.(png|jpg|jpeg|webp|svg|ico)(\?|$)/i.test(directUrl)
        ? directUrl
        : domain
        ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
        : "";

    if (!src) return badge;

    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = src;
    img.addEventListener("load", () => {
      if (img.naturalWidth > 0) fallback.remove();
      else img.remove();
    });
    img.addEventListener("error", () => img.remove());
    badge.appendChild(img);
    return badge;
  }

  function findExpSection() {
    return (
      document.getElementById("journey") ||
      document.querySelector("#experience, #experienceEducation, [data-section='experience']")
    );
  }

  function findExpContainer(section) {
    if (!section) return null;
    const direct = section.querySelector("#experienceList, #experienceGrid, .experience-list, .timeline");
    if (direct && !direct.id || (direct && direct.id !== "contact")) {
      if (direct) return direct;
    }
    const candidates = Array.from(section.querySelectorAll("div, ul")).filter((el) => {
      if (el.id === "contact" || el.closest("#contact")) return false;
      if (
        el.id === "expAdminBar" ||
        el.id === "expCustomHost" ||
        el.classList.contains("exp-top-header") ||
        el.classList.contains("exp-heading-group") ||
        el.classList.contains("exp-header-actions")
      ) {
        return false;
      }
      return el.classList.contains("space-y-4") || el.classList.contains("space-y-6") || el.classList.contains("grid");
    });
    return candidates[0] || section;
  }

  function normalizeHeaderRow(section, adminBar) {
    const heading = section.querySelector("h2");
    if (!heading) return;

    let topHeader = section.querySelector(":scope > .exp-top-header");
    if (!topHeader) {
      topHeader = document.createElement("div");
      topHeader.className = "exp-top-header";
      section.prepend(topHeader);
    }

    let headingGroup = topHeader.querySelector(":scope > .exp-heading-group");
    if (!headingGroup) {
      headingGroup = document.createElement("div");
      headingGroup.className = "exp-heading-group";
      safeAppend(topHeader, headingGroup);
    }

    let actionsWrap = topHeader.querySelector(":scope > .exp-header-actions");
    if (!actionsWrap) {
      actionsWrap = document.createElement("div");
      actionsWrap.className = "exp-header-actions";
      safeAppend(topHeader, actionsWrap);
    }

    const eyebrow = Array.from(section.querySelectorAll("p, span, div")).find((el) => {
      if (el === heading || el === topHeader || el === headingGroup || el === actionsWrap) return false;
      if (el.contains(heading) || heading.contains(el)) return false;
      if (el.closest("article, li, [data-exp-card], #expCustomHost, #expAdminBar, #contact")) return false;
      return /^background$/i.test((el.textContent || "").trim());
    });

    const tabBar = Array.from(section.querySelectorAll("[role='tablist'], div")).find((el) => {
      if (el === section || el === topHeader || el === headingGroup || el === actionsWrap) return false;
      if (el.contains(topHeader) || topHeader.contains(el)) return false;
      if (el.closest("article, li, [data-exp-card], #expCustomHost, #expAdminBar, #contact")) return false;
      const btns = el.querySelectorAll("button");
      return btns.length >= 2 && /internships|education/i.test(el.textContent || "");
    });

    if (eyebrow) safeAppend(headingGroup, eyebrow);
    safeAppend(headingGroup, heading);
    if (tabBar) safeAppend(actionsWrap, tabBar);
    if (adminBar) safeAppend(actionsWrap, adminBar);

    topHeader.querySelectorAll(".exp-card-actions, .exp-legacy-actions").forEach((b) => b.remove());
  }

  function ensureModal() {
    if (modalState) return modalState;

    const backdrop = document.createElement("div");
    backdrop.id = "expEditorModal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.style.cssText =
      "position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,0.78);overflow:auto;";

    const panel = document.createElement("div");
    panel.style.cssText =
      "width:min(100%,540px);max-height:90vh;overflow:auto;border-radius:16px;padding:20px;background:#0f172a;color:#f8fafc;border:1px solid rgba(125,211,252,0.35);box-shadow:0 24px 60px rgba(0,0,0,0.65);";

    const heading = document.createElement("h3");
    heading.style.cssText = "margin:0 0 14px;font-size:1.05rem;font-weight:700;";

    function field(labelText, control) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-bottom:11px;";
      const lbl = document.createElement("label");
      lbl.textContent = labelText;
      lbl.style.cssText = "display:block;font-size:0.78rem;color:#cbd5e1;margin-bottom:4px;font-weight:600;";
      control.style.cssText =
        "width:100%;box-sizing:border-box;border-radius:9px;border:1px solid #334155;background:#1e293b;color:#f8fafc;padding:8px 11px;font-size:0.88rem;";
      wrap.append(lbl, control);
      return wrap;
    }

    const titleInp = document.createElement("input");
    titleInp.type = "text";
    const orgInp = document.createElement("input");
    orgInp.type = "text";
    const locInp = document.createElement("input");
    locInp.type = "text";
    const durationInp = document.createElement("input");
    durationInp.type = "text";

    const typeSel = document.createElement("select");
    EMPLOYMENT_TYPES.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      typeSel.appendChild(opt);
    });

    const highlightsArea = document.createElement("textarea");
    highlightsArea.rows = 3;

    const sourceSel = document.createElement("select");
    SOURCE_OPTIONS.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      sourceSel.appendChild(opt);
    });

    const sourceOtherInp = document.createElement("input");
    sourceOtherInp.type = "text";
    const sourceOtherWrap = field("Other Source Name *", sourceOtherInp);
    sourceOtherWrap.style.display = "none";

    const skillsInp = document.createElement("input");
    skillsInp.type = "text";
    const logoInp = document.createElement("input");
    logoInp.type = "text";

    const errEl = document.createElement("div");
    errEl.style.cssText = "min-height:18px;font-size:0.78rem;color:#fca5a5;margin-bottom:8px;";

    const footer = document.createElement("div");
    footer.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:8px;";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.cssText = "padding:8px 13px;border-radius:9px;border:0;background:#334155;color:#f8fafc;cursor:pointer;";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Save Entry";
    saveBtn.style.cssText = "padding:8px 15px;border-radius:9px;border:0;background:#0284c7;color:#ffffff;font-weight:700;cursor:pointer;";

    function syncOtherField() {
      sourceOtherWrap.style.display = sourceSel.value === "Others" ? "block" : "none";
    }
    sourceSel.addEventListener("change", syncOtherField);

    footer.append(cancelBtn, saveBtn);
    panel.append(
      heading,
      field("1. Job Title / Degree *", titleInp),
      field("2. Organization / Institution *", orgInp),
      field("3. Location *", locInp),
      field("Duration (optional)", durationInp),
      field("4. Type", typeSel),
      field("5. Highlights (one per line)", highlightsArea),
      field("6. Where I Found This", sourceSel),
      sourceOtherWrap,
      field("7. Skills Gained (comma-separated)", skillsInp),
      field("8. Favicon Domain / HTTPS Logo URL (optional)", logoInp),
      errEl,
      footer
    );
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    let onSave = null;
    const close = () => {
      onSave = null;
      errEl.textContent = "";
      backdrop.style.display = "none";
    };

    cancelBtn.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdrop.style.display !== "none") close();
    });

    saveBtn.addEventListener("click", () => {
      if (!isAdminUnlocked()) return close();
      const jobTitle = titleInp.value.trim();
      const organization = orgInp.value.trim();
      const location = locInp.value.trim();
      if (!jobTitle || !organization || !location) {
        errEl.textContent = "Title, organization, and location are required.";
        return;
      }
      const sourceType = sourceSel.value;
      const sourceCustom = sourceOtherInp.value.trim();
      if (sourceType === "Others" && !sourceCustom) {
        errEl.textContent = "Please enter the source name for Others.";
        return;
      }
      const highlights = highlightsArea.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const skills = skillsInp.value.split(",").map((s) => s.trim()).filter(Boolean);
      if (typeof onSave === "function") {
        const ok = onSave({
          jobTitle,
          organization,
          location,
          duration: durationInp.value.trim(),
          employmentType: typeSel.value,
          highlights,
          sourceType,
          sourceLabel: sourceType === "Others" ? sourceCustom : sourceType,
          skills,
          logoHint: logoInp.value.trim()
        });
        if (ok === false) {
          errEl.textContent = "Could not save to browser storage.";
          return;
        }
      }
      close();
    });

    modalState = {
      isOpen: () => backdrop.style.display !== "none",
      open(mode, initial, cb) {
        if (!isAdminUnlocked()) return;
        heading.textContent = mode === "edit" ? "Edit Entry" : "Add New Experience / Education";
        titleInp.value = initial.jobTitle || "";
        orgInp.value = initial.organization || "";
        locInp.value = initial.location || "";
        durationInp.value = initial.duration || "";
        typeSel.value = EMPLOYMENT_TYPES.includes(initial.employmentType) ? initial.employmentType : "Intern";
        highlightsArea.value = Array.isArray(initial.highlights) ? initial.highlights.join("\n") : "";
        const isPreset = SOURCE_OPTIONS.includes(initial.sourceType);
        sourceSel.value = isPreset ? initial.sourceType : initial.sourceLabel ? "Others" : "LinkedIn";
        sourceOtherInp.value = sourceSel.value === "Others" ? initial.sourceLabel || "" : "";
        syncOtherField();
        skillsInp.value = Array.isArray(initial.skills) ? initial.skills.join(", ") : "";
        logoInp.value = initial.logoHint || "";
        errEl.textContent = "";
        onSave = cb;
        backdrop.style.display = "flex";
        titleInp.focus();
      },
      close
    };
    return modalState;
  }

  function buildExperienceCard(item, unlocked, onEdit, onDelete) {
    const card = document.createElement("article");
    card.setAttribute("data-exp-card", item.id);
    card.className = "exp-card";
    card.style.padding = "16px";

    const head = document.createElement("div");
    head.className = "exp-card-head";
    head.appendChild(buildFaviconBadge(item.organization, item.logoHint));

    const textWrap = document.createElement("div");
    const roleEl = document.createElement("h4");
    roleEl.textContent = item.jobTitle;
    roleEl.style.cssText = "margin:0;font-size:1rem;font-weight:700;";

    const orgEl = document.createElement("div");
    orgEl.textContent = `${item.organization} • ${item.location}`;
    orgEl.style.cssText = "font-size:0.84rem;opacity:0.9;margin-top:2px;";

    textWrap.append(roleEl, orgEl);
    head.appendChild(textWrap);
    card.appendChild(head);

    const metaRow = document.createElement("div");
    metaRow.className = "exp-meta-row";
    [item.employmentType, item.duration || "", item.sourceLabel ? `Via: ${item.sourceLabel}` : ""]
      .filter(Boolean)
      .forEach((label) => {
        const pill = document.createElement("span");
        pill.className = "exp-meta-pill";
        pill.textContent = label;
        metaRow.appendChild(pill);
      });
    card.appendChild(metaRow);

    if (Array.isArray(item.highlights) && item.highlights.length > 0) {
      const ul = document.createElement("ul");
      ul.className = "exp-highlights-list";
      item.highlights.forEach((h) => {
        const li = document.createElement("li");
        li.textContent = h;
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    if (Array.isArray(item.skills) && item.skills.length > 0) {
      const skillsWrap = document.createElement("div");
      skillsWrap.className = "exp-skills-wrap";
      item.skills.forEach((sk) => {
        const chip = document.createElement("span");
        chip.className = "exp-skill-chip";
        chip.textContent = sk;
        skillsWrap.appendChild(chip);
      });
      card.appendChild(skillsWrap);
    }

    if (unlocked) {
      const actions = document.createElement("div");
      actions.className = "exp-card-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "exp-card-edit-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => onEdit(item));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "exp-card-del-btn";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => onDelete(item));

      actions.append(editBtn, delBtn);
      card.appendChild(actions);
    }

    return card;
  }

  function enhanceExistingCards(section, unlocked) {
    const overrides = readJson(OVERRIDE_EXP_KEY, {});
    const deleted = new Set(readJson(DELETED_EXP_KEY, []));

    const cards = Array.from(
      section.querySelectorAll("article, li, [data-exp-card], .exp-card, .experience-card, .education-card")
    ).filter((el) => {
      if (el.hasAttribute("data-exp-card")) return false;
      if (el.closest("#expCustomHost, #expAdminBar, .exp-top-header, [role='tablist'], #contact")) return false;
      const txt = (el.textContent || "").trim();
      return Boolean(txt) && /\b(20\d\d|present|intern|engineer|designer|developer|university|college|school|bca|wbchse|wbbse)\b/i.test(txt);
    });

    cards.forEach((card, idx) => {
      const key = card.dataset.expKey || `legacy_${idx}`;
      card.dataset.expKey = key;

      if (deleted.has(key)) {
        card.style.display = "none";
        return;
      }
      card.style.display = "";

      const titleEl = card.querySelector("h3, h4, .exp-role");
      const baseTitle = card.dataset.baseTitle || (titleEl ? titleEl.textContent.trim() : `Entry ${idx + 1}`);
      card.dataset.baseTitle = baseTitle;

      const ov = overrides[key];
      if (ov && titleEl) {
        titleEl.textContent = `${ov.jobTitle} — ${ov.organization} (${ov.employmentType})`;
      }

      let actionBar = card.querySelector(":scope > .exp-legacy-actions");
      if (!unlocked) {
        if (actionBar) actionBar.remove();
        return;
      }

      if (!actionBar) {
        actionBar = document.createElement("div");
        actionBar.className = "exp-card-actions exp-legacy-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "exp-card-edit-btn";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const current = readJson(OVERRIDE_EXP_KEY, {})[key] || {
            jobTitle: baseTitle,
            organization: "",
            location: "",
            duration: "",
            employmentType: "Intern",
            highlights: [],
            sourceType: "LinkedIn",
            sourceLabel: "LinkedIn",
            skills: [],
            logoHint: ""
          };
          ensureModal().open("edit", current, (updated) => {
            const next = readJson(OVERRIDE_EXP_KEY, {});
            next[key] = updated;
            const ok = writeJson(OVERRIDE_EXP_KEY, next);
            queueRender();
            return ok;
          });
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "exp-card-del-btn";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const nextDel = new Set(readJson(DELETED_EXP_KEY, []));
          nextDel.add(key);
          writeJson(DELETED_EXP_KEY, Array.from(nextDel));
          queueRender();
        });

        actionBar.append(editBtn, delBtn);
        card.appendChild(actionBar);
      }
    });
  }

  function observeSection(section) {
    if (!section || observedSection === section) return;
    if (sectionObserver) sectionObserver.disconnect();
    observedSection = section;
    sectionObserver = new MutationObserver(() => {
      if (Date.now() < observerPauseUntil) return;
      queueRender();
    });
    sectionObserver.observe(section, { childList: true, subtree: true });
  }

  function renderAll() {
    renderQueued = false;
    const section = findExpSection();
    if (!section) return;

    rescueContactSection(section);

    observerPauseUntil = Date.now() + 140;
    observeSection(section);

    const unlocked = isAdminUnlocked();
    lastUnlockedState = unlocked;
    if (!unlocked && modalState && modalState.isOpen()) modalState.close();

    const deletedCount = readJson(DELETED_EXP_KEY, []).length;

    let bar = document.getElementById("expAdminBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "expAdminBar";

      const restoreBtn = document.createElement("button");
      restoreBtn.id = "expRestoreBtn";
      restoreBtn.type = "button";
      restoreBtn.textContent = "Restore Hidden";
      restoreBtn.addEventListener("click", () => {
        if (!isAdminUnlocked()) return;
        writeJson(DELETED_EXP_KEY, []);
        queueRender();
      });

      const addBtn = document.createElement("button");
      addBtn.id = "expAddBtn";
      addBtn.type = "button";
      addBtn.textContent = "+ Add New";
      addBtn.addEventListener("click", () => {
        if (!isAdminUnlocked()) return;
        ensureModal().open("add", {}, (record) => {
          const list = readJson(CUSTOM_EXP_KEY, []);
          list.unshift({ id: "exp_" + Date.now().toString(36), ...record });
          const ok = writeJson(CUSTOM_EXP_KEY, list);
          queueRender();
          return ok;
        });
      });

      bar.append(restoreBtn, addBtn);
    }

    normalizeHeaderRow(section, bar);
    bar.dataset.unlocked = unlocked ? "true" : "false"; document.body.dataset.adminUnlocked = unlocked ? "true" : "false"; bar.style.display = unlocked ? "inline-flex" : "none";
    bar.style.visibility = unlocked ? "visible" : "hidden";

    const restoreBtn = document.getElementById("expRestoreBtn");
    if (restoreBtn) restoreBtn.style.display = unlocked && deletedCount > 0 ? "inline-flex" : "none";

    const container = findExpContainer(section);
    if (container) {
      const hosts = Array.from(document.querySelectorAll("#expCustomHost"));
      let customHost = hosts[0] || null;
      hosts.slice(1).forEach((dup) => dup.remove());

      if (!customHost) {
        customHost = document.createElement("div");
        customHost.id = "expCustomHost";
        customHost.style.cssText = "display:flex;flex-direction:column;gap:12px;margin-bottom:12px;";
      }
      safeInsertBefore(container, customHost, container.firstElementChild);

      const customList = readJson(CUSTOM_EXP_KEY, []);
      const frag = document.createDocumentFragment();
      customList.forEach((item) => {
        frag.appendChild(
          buildExperienceCard(
            item,
            unlocked,
            (target) => {
              ensureModal().open("edit", target, (updated) => {
                const next = readJson(CUSTOM_EXP_KEY, []).map((row) =>
                  row.id === target.id ? { ...row, ...updated } : row
                );
                const ok = writeJson(CUSTOM_EXP_KEY, next);
                queueRender();
                return ok;
              });
            },
            (target) => {
              const next = readJson(CUSTOM_EXP_KEY, []).filter((row) => row.id !== target.id);
              writeJson(CUSTOM_EXP_KEY, next);
              queueRender();
            }
          )
        );
      });
      customHost.replaceChildren(frag);
    }

    enhanceExistingCards(section, unlocked);
  }

  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(renderAll);
  }

  function init() {
    renderAll();
    if (!listenersBound) {
      listenersBound = true;
      window.addEventListener("portfolio:admin-state", queueRender);
      window.addEventListener("storage", queueRender);
      document.addEventListener("click", (e) => {
        const btn = e.target.closest("button, [role='button']");
        if (!btn) return;
        const sig = `${btn.id || ""} ${btn.className || ""} ${btn.textContent || ""}`.toLowerCase();
        if (/(unlock|pin|admin|lock|customize|internships|education)/.test(sig)) {
          window.setTimeout(queueRender, 80);
        }
      });
      window.setInterval(() => {
        const cur = isAdminUnlocked();
        if (cur !== lastUnlockedState) queueRender();
      }, 600);
    }
  }

  window.portfolioExperienceSync = queueRender;
  window.__EXP_DEBUG__ = function () {
    const sec = findExpSection();
    return {
      unlocked: isAdminUnlocked(),
      sectionId: sec ? sec.id : null,
      barDisplay: document.getElementById("expAdminBar")?.style.display || null,
      customHostCount: document.querySelectorAll("#expCustomHost").length,
      cardCount: document.querySelectorAll("#journey [data-exp-card], #journey [data-exp-key]").length,
      contactInsideJourney: Boolean(sec && document.getElementById("contact") && sec.contains(document.getElementById("contact")))
    };
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

