(function () {
  "use strict";

  const SESSION_KEY = "portfolio_admin_unlocked";
  const SKILL_OVERRIDES_KEY = "portfolio_skill_overrides_v1";
  const SKILL_ADDED_KEY = "portfolio_skill_added_v1";
  const SKILL_DELETED_KEY = "portfolio_skill_deleted_v1";

  const ICON_MAP = [
    { match: "python", slug: "python", tier: "Core", proof: "APIs, ML workflows & automation" },
    { match: "django", slug: "django", tier: "Applied", proof: "Full-stack apps & auth flows" },
    { match: "flask", slug: "flask", tier: "Applied", proof: "Lightweight backends & routes" },
    { match: "streamlit", slug: "streamlit", tier: "Applied", proof: "Interactive ML & data apps" },
    { match: "javascript", slug: "javascript", tier: "Core", proof: "DOM state & UI modules" },
    { match: "typescript", slug: "typescript", tier: "Familiar", proof: "Typed frontend patterns" },
    { match: "html", slug: "html5", tier: "Core", proof: "Semantic & accessible markup" },
    { match: "css", slug: "css3", tier: "Core", proof: "Responsive & clean layouts" },
    { match: "tailwind", slug: "tailwindcss", tier: "Core", proof: "Utility-first components" },
    { match: "java", slug: "openjdk", tier: "Academic", proof: "OOP & enterprise coursework" },
    { match: "c++", slug: "cplusplus", tier: "Academic", proof: "Core algorithms & logic" },
    { match: /\bc\b/, slug: "c", tier: "Academic", proof: "Low-level fundamentals" },
    { match: "oracle", slug: "oracle", tier: "Applied", proof: "Relational schemas & SQL" },
    { match: "mysql", slug: "mysql", tier: "Applied", proof: "Queries, joins & indexing" },
    { match: "sqlite", slug: "sqlite", tier: "Applied", proof: "Local app persistence" },
    { match: "postgres", slug: "postgresql", tier: "Applied", proof: "Structured data storage" },
    { match: "mongodb", slug: "mongodb", tier: "Familiar", proof: "Document collections" },
    { match: "xgboost", slug: "python", tier: "Applied", proof: "Tabular delay & risk models" },
    { match: "scikit", slug: "scikitlearn", tier: "Applied", proof: "Classification & metrics" },
    { match: "pandas", slug: "pandas", tier: "Applied", proof: "Cleaning & feature prep" },
    { match: "numpy", slug: "numpy", tier: "Applied", proof: "Array & numeric ops" },
    { match: "power bi", slug: "powerbi", tier: "Applied", proof: "Interactive BI dashboards" },
    { match: "excel", slug: "microsoftexcel", tier: "Applied", proof: "Summaries & reporting" },
    { match: "figma", slug: "figma", tier: "Applied", proof: "Wireframes & UI flows" },
    { match: "github", slug: "github", tier: "Core", proof: "PRs, Actions & Pages" },
    { match: /\bgit\b/, slug: "git", tier: "Core", proof: "Branching & history cleanup" },
    { match: "aws", slug: "amazonaws", tier: "Familiar", proof: "Cloud basics & hosting" },
    { match: "iot", slug: "arduino", tier: "Familiar", proof: "Sensor & lab prototypes" },
    { match: "agile", slug: "jira", tier: "Applied", proof: "Sprint planning & docs" }
  ];

  let observerAttached = false;
  let listenersAttached = false;
  let syncQueued = false;
  let modalState = null;

  function isAdminUnlocked() {
    if (window.portfolioAdminLock && typeof window.portfolioAdminLock.isLockedWindow === "function") {
      if (window.portfolioAdminLock.isLockedWindow()) return false;
    }
    if (window.isAdminUnlocked === true || window.__ADMIN_UNLOCKED__ === true) return true;
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "true") return true;
    } catch (_) {}
    const drawer = document.querySelector("#customizeDrawer, #adminPanel, [data-admin-unlocked='true']");
    if (drawer && (drawer.classList.contains("open") || drawer.classList.contains("is-open"))) return true;
    return (
      document.body.classList.contains("admin-unlocked") ||
      document.body.classList.contains("admin-mode") ||
      document.body.dataset.adminUnlocked === "true"
    );
  }

  function getTabKey() {
    const activeTab = document.querySelector(
      "#skillTabs .active, #skillTabs [aria-selected='true'], #skillTabs [aria-pressed='true'], .skill-tab-btn.active"
    );
    const raw = activeTab ? (activeTab.dataset.skillTab || activeTab.textContent || "default") : "default";
    return raw.trim().toLowerCase() || "default";
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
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

  function normalizeName(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function slugId(tabKey, name) {
    return `${tabKey}::${normalizeName(name)}`;
  }

  function resolveMeta(name) {
    const lower = normalizeName(name);
    for (const item of ICON_MAP) {
      const hit = item.match instanceof RegExp ? item.match.test(lower) : lower.includes(item.match);
      if (hit) return item;
    }
    return { slug: "", tier: "Applied", proof: "Hands-on project & lab work" };
  }

  function makeInitials(name) {
    const parts = String(name || "").trim().split(/[\s/+_-]+/).filter(Boolean);
    return (parts.slice(0, 2).map((p) => p[0] || "").join("") || "SK").toUpperCase();
  }

  function buildLogo(name, slug) {
    const logo = document.createElement("span");
    logo.className = "cap-skill-logo";
    logo.setAttribute("aria-hidden", "true");

    const fallback = document.createElement("span");
    fallback.textContent = makeInitials(name);
    logo.appendChild(fallback);

    if (!slug) return logo;

    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = `https://cdn.simpleicons.org/${slug}`;

    let done = false;
    const timer = window.setTimeout(() => {
      if (!done && !img.complete) img.remove();
    }, 2500);

    img.addEventListener("load", () => {
      done = true;
      window.clearTimeout(timer);
      if (img.naturalWidth > 0) fallback.remove();
      else img.remove();
    });

    img.addEventListener("error", () => {
      done = true;
      window.clearTimeout(timer);
      img.remove();
    });

    logo.appendChild(img);
    return logo;
  }

  function ensureSkillModal() {
    if (modalState) return modalState;

    const backdrop = document.createElement("div");
    backdrop.id = "capSkillModal";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.style.cssText = [
      "position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;",
      "padding:16px;background:rgba(0,0,0,0.72);"
    ].join("");

    const panel = document.createElement("div");
    panel.style.cssText = [
      "width:min(100%,440px);border-radius:14px;background:#11151f;color:#f8fafc;",
      "border:1px solid rgba(148,163,184,0.3);padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.6);"
    ].join("");

    const title = document.createElement("h3");
    title.style.cssText = "margin:0 0 12px;font-size:1rem;font-weight:600;";

    function makeInput(labelText, placeholder) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-bottom:10px;";
      const lbl = document.createElement("label");
      lbl.textContent = labelText;
      lbl.style.cssText = "display:block;font-size:0.76rem;color:#cbd5e1;margin-bottom:4px;";
      const inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = placeholder;
      inp.style.cssText =
        "width:100%;box-sizing:border-box;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;padding:8px 10px;";
      wrap.append(lbl, inp);
      return { wrap, inp };
    }

    const nameField = makeInput("Skill Full Name *", "e.g. Scikit-learn / PostgreSQL");
    const tierField = makeInput("Level / Tier", "Core / Applied / Academic / Familiar");
    const proofField = makeInput("Short Proof / Usage", "e.g. Used in Logi_Predict");

    const errorEl = document.createElement("div");
    errorEl.style.cssText = "min-height:18px;font-size:0.76rem;color:#fca5a5;margin-top:4px;";

    const footer = document.createElement("div");
    footer.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:12px;";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    cancelBtn.style.cssText = "padding:7px 12px;border-radius:8px;border:0;background:#334155;color:#f8fafc;cursor:pointer;";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Save";
    saveBtn.style.cssText = "padding:7px 14px;border-radius:8px;border:0;background:#4f46e5;color:#fff;font-weight:600;cursor:pointer;";

    footer.append(cancelBtn, saveBtn);
    panel.append(title, nameField.wrap, tierField.wrap, proofField.wrap, errorEl, footer);
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    let onSaveCallback = null;
    const close = () => {
      onSaveCallback = null;
      errorEl.textContent = "";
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
      const nameVal = nameField.inp.value.trim();
      if (!nameVal) {
        errorEl.textContent = "Please enter a skill name.";
        nameField.inp.focus();
        return;
      }
      if (typeof onSaveCallback === "function") {
        onSaveCallback({
          name: nameVal,
          tier: tierField.inp.value.trim() || "Applied",
          proof: proofField.inp.value.trim() || "Hands-on project & lab work"
        });
      }
      close();
    });

    modalState = {
      isOpen: () => backdrop.style.display !== "none",
      open(mode, initial, cb) {
        if (!isAdminUnlocked()) return;
        title.textContent = mode === "edit" ? "Edit Skill (Admin)" : "Add Skill (Admin)";
        nameField.inp.value = initial.name || "";
        tierField.inp.value = initial.tier || "Applied";
        proofField.inp.value = initial.proof || "";
        errorEl.textContent = "";
        onSaveCallback = cb;
        backdrop.style.display = "flex";
        nameField.inp.focus();
      },
      close
    };
    return modalState;
  }

  function ensureAdminBar() {
    const container = document.getElementById("skillBarsContainer");
    if (!container || !container.parentElement) return null;

    let bar = document.getElementById("capAdminBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "capAdminBar";
      bar.style.cssText = "width:100%;flex-basis:100%;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px;";

      const addBtn = document.createElement("button");
      addBtn.id = "capAddSkillBtn";
      addBtn.type = "button";
      addBtn.textContent = "+ Add Skill";
      addBtn.addEventListener("click", () => {
        if (!isAdminUnlocked()) return;
        const tabKey = getTabKey();
        ensureSkillModal().open("add", { name: "", tier: "Applied", proof: "" }, (data) => {
          const added = readJson(SKILL_ADDED_KEY, {});
          const list = Array.isArray(added[tabKey]) ? added[tabKey] : [];
          if (list.some((x) => normalizeName(x.name) === normalizeName(data.name))) return;
          list.push({ id: `${slugId(tabKey, data.name)}-${Date.now().toString(36)}`, ...data });
          added[tabKey] = list;
          writeJson(SKILL_ADDED_KEY, added);
          forceRebuildAndEnhance();
        });
      });

      bar.appendChild(addBtn);
      container.parentElement.insertBefore(bar, container);
    } else {
      // Remove any legacy Reset Tab / Export JSON buttons if present
      bar.querySelectorAll("button").forEach((btn) => {
        if (btn.id !== "capAddSkillBtn") btn.remove();
      });
    }
    return bar;
  }

  function deleteSpecificSkill(tabKey, id, isCustomAdded, onDeleteCustom) {
    if (!isAdminUnlocked()) return;
    if (isCustomAdded && typeof onDeleteCustom === "function") {
      onDeleteCustom(id);
    } else {
      const deleted = readJson(SKILL_DELETED_KEY, {});
      const list = Array.isArray(deleted[tabKey]) ? deleted[tabKey] : [];
      if (!list.includes(id)) list.push(id);
      deleted[tabKey] = list;
      writeJson(SKILL_DELETED_KEY, deleted);
    }
    forceRebuildAndEnhance();
  }

  function buildSkillCard(skillObj, tabKey, isCustomAdded, onDeleteCustom) {
    const meta = resolveMeta(skillObj.name);
    const id = skillObj.id || slugId(tabKey, skillObj.name);
    const overrides = readJson(SKILL_OVERRIDES_KEY, {});
    const ov = overrides[id] || {};

    const finalName = ov.name || skillObj.name;
    const finalTier = ov.tier || skillObj.tier || meta.tier;
    const finalProof = ov.proof || skillObj.proof || meta.proof;
    const slug = resolveMeta(finalName).slug || meta.slug;

    const card = document.createElement("div");
    card.className = "cap-skill-card";
    card.dataset.capReady = "1";
    card.dataset.skillId = id;

    const head = document.createElement("div");
    head.className = "cap-skill-head";

    const brand = document.createElement("div");
    brand.className = "cap-skill-brand";

    const chip = document.createElement("span");
    chip.className = "cap-skill-item";

    const nameEl = document.createElement("span");
    nameEl.className = "cap-skill-name";
    nameEl.textContent = finalName;
    chip.appendChild(nameEl);

    if (isAdminUnlocked()) {
      const delSkillBtn = document.createElement("button");
      delSkillBtn.type = "button";
      delSkillBtn.className = "cap-skill-item-del";
      delSkillBtn.textContent = "×";
      delSkillBtn.title = "Delete this skill";
      delSkillBtn.setAttribute("aria-label", `Delete ${finalName}`);
      delSkillBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        deleteSpecificSkill(tabKey, id, isCustomAdded, onDeleteCustom);
      });
      chip.appendChild(delSkillBtn);
    }

    brand.append(buildLogo(finalName, slug), chip);

    const tierEl = document.createElement("span");
    tierEl.className = "cap-skill-tier";
    tierEl.textContent = finalTier;

    head.append(brand, tierEl);

    const proofEl = document.createElement("div");
    proofEl.className = "cap-skill-proof";
    proofEl.textContent = finalProof;

    card.append(head, proofEl);

    if (isAdminUnlocked()) {
      const actions = document.createElement("div");
      actions.className = "cap-skill-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "cap-skill-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        ensureSkillModal().open("edit", { name: finalName, tier: finalTier, proof: finalProof }, (data) => {
          const nextOv = readJson(SKILL_OVERRIDES_KEY, {});
          nextOv[id] = data;
          writeJson(SKILL_OVERRIDES_KEY, nextOv);
          forceRebuildAndEnhance();
        });
      });

      actions.appendChild(editBtn);
      card.appendChild(actions);
    }

    return card;
  }

  function enhanceContainer() {
    syncQueued = false;
    const container = document.getElementById("skillBarsContainer");
    if (!container) return;

    const unlocked = isAdminUnlocked();
    const bar = ensureAdminBar();
    if (bar) {
      bar.style.display = unlocked ? "flex" : "none";
      bar.style.visibility = unlocked ? "visible" : "hidden";
    }
    if (!unlocked && modalState && modalState.isOpen()) modalState.close();

    const tabKey = getTabKey();
    const deletedMap = readJson(SKILL_DELETED_KEY, {});
    const deletedIds = new Set(Array.isArray(deletedMap[tabKey]) ? deletedMap[tabKey] : []);

    if (!container.__rawSkills || container.dataset.lastTabKey !== tabKey) {
      const rows = Array.from(container.children).filter((el) => !el.dataset.capInjected);
      if (rows.length > 0) {
        container.__rawSkills = rows
          .map((row) => {
            const labelEl = row.querySelector("span, p, h4, strong, .skill-name");
            const rawName = (labelEl ? labelEl.textContent : row.textContent || "")
              .replace(/\b\d{1,3}%\b/g, "")
              .replace(/\s+/g, " ")
              .trim();
            return { id: slugId(tabKey, rawName), name: rawName };
          })
          .filter((x) => x.name);
        container.dataset.lastTabKey = tabKey;
      }
    }

    const baseSkills = Array.isArray(container.__rawSkills) ? container.__rawSkills : [];
    const addedMap = readJson(SKILL_ADDED_KEY, {});
    const addedSkills = Array.isArray(addedMap[tabKey]) ? addedMap[tabKey] : [];

    const fragment = document.createDocumentFragment();

    baseSkills.forEach((sk) => {
      if (deletedIds.has(sk.id)) return;
      const wrap = document.createElement("div");
      wrap.dataset.capInjected = "1";
      wrap.appendChild(buildSkillCard(sk, tabKey, false, null));
      fragment.appendChild(wrap);
    });

    addedSkills.forEach((sk) => {
      const wrap = document.createElement("div");
      wrap.dataset.capInjected = "1";
      wrap.appendChild(
        buildSkillCard(sk, tabKey, true, (delId) => {
          const nextAdded = readJson(SKILL_ADDED_KEY, {});
          nextAdded[tabKey] = (nextAdded[tabKey] || []).filter((item) => item.id !== delId);
          writeJson(SKILL_ADDED_KEY, nextAdded);
        })
      );
      fragment.appendChild(wrap);
    });

    container.replaceChildren(fragment);
  }

  function forceRebuildAndEnhance() {
    const container = document.getElementById("skillBarsContainer");
    if (container) delete container.dataset.lastTabKey;
    queueEnhance();
  }

  function queueEnhance() {
    if (syncQueued) return;
    syncQueued = true;
    requestAnimationFrame(enhanceContainer);
  }

  function init() {
    enhanceContainer();
    const container = document.getElementById("skillBarsContainer");
    if (container && !observerAttached) {
      observerAttached = true;
      const observer = new MutationObserver((mutations) => {
        const externalChange = mutations.some((m) =>
          Array.from(m.addedNodes).some((n) => n.nodeType === 1 && !n.dataset?.capInjected)
        );
        if (externalChange) {
          delete container.dataset.lastTabKey;
          queueEnhance();
        }
      });
      observer.observe(container, { childList: true, subtree: true });
    }

    if (!listenersAttached) {
      listenersAttached = true;
      const tabs = document.getElementById("skillTabs");
      if (tabs) {
        tabs.addEventListener("click", () => {
          window.setTimeout(forceRebuildAndEnhance, 0);
        });
      }
      window.addEventListener("portfolio:admin-state", queueEnhance);
      window.addEventListener("storage", queueEnhance);
    }
  }

  window.portfolioCapabilitySync = forceRebuildAndEnhance;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
