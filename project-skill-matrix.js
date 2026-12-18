(function () {
  "use strict";

  const PROJECTS = [
    {
      name: "Logi_Predict",
      note: "Delivery delay prediction app with Django, SQLite, and scikit-learn/XGBoost.",
      skills: ["Python", "Django", "SQLite", "Scikit-learn", "XGBoost"],
      url: "https://github.com/Altamash-022/Logi_Predict"
    },
    {
      name: "CineMatch",
      note: "Multilingual movie recommender across 3,422 films using Streamlit and embeddings.",
      skills: ["Python", "Streamlit", "Pandas", "NumPy", "NLP"],
      url: "https://cinematch-altamash022.streamlit.app"
    },
    {
      name: "Restaurant-Management-System",
      note: "Bilingual QR table ordering, floor map, KDS, and GST-compliant INR billing.",
      skills: ["HTML", "CSS", "JavaScript", "SQL", "Backend"],
      url: "https://github.com/Altamash-022/Restaurant-Management-System"
    },
    {
      name: "My_Portfolio",
      note: "Liquid glass portfolio, PIN admin customizer, and capability skill enhancer.",
      skills: ["JavaScript", "Tailwind CSS", "Git & GitHub", "UI/UX"],
      url: "https://altamash-022.github.io/My_Portfolio/"
    },
    {
      name: "Spam & Phishing Classifier",
      note: "Colab classification model on CEAS_08 achieving 99.31% accuracy.",
      skills: ["Python", "Pandas", "Scikit-learn", "NLP"],
      url: "https://github.com/Altamash-022"
    }
  ];

  const SKILL_FILTERS = [
    "All",
    "Python",
    "Django",
    "JavaScript",
    "SQL",
    "Scikit-learn",
    "Streamlit",
    "Tailwind CSS",
    "Git & GitHub"
  ];

  const ALIAS_MAP = {
    sql: ["sql", "sqlite", "mysql", "oracle", "postgresql"],
    sqlite: ["sql", "sqlite"],
    python: ["python", "xgboost", "pandas", "numpy", "scikit-learn", "nlp"],
    "git & github": ["git & github", "git", "github"],
    javascript: ["javascript", "js"]
  };

  let selectedSkill = "All";
  let selectedProjectIndex = -1;
  let cardSyncBound = false;
  let keyBound = false;
  let hostObserver = null;
  let observerPauseUntil = 0;

  function norm(val) {
    return String(val || "").trim().toLowerCase();
  }

  function matchesSkill(skillList, filterName) {
    const f = norm(filterName);
    if (!f || f === "all") return true;
    const expanded = ALIAS_MAP[f] || [f];
    return skillList.some((s) => {
      const sn = norm(s);
      return expanded.some((alias) => sn === alias || sn.includes(alias) || alias.includes(sn));
    });
  }

  function hideRadarHeader(anchor) {
    const canvas = document.getElementById("skillsChart");
    const skillsContainer = document.getElementById("skillBarsContainer");
    if (canvas) {
      canvas.classList.add("psm-radar-hidden");
      const canvasCard = canvas.closest(".card, .glass-card, [class*='card'], .rounded-2xl, .rounded-3xl");
      if (canvasCard && (!skillsContainer || !canvasCard.contains(skillsContainer))) {
        canvasCard.classList.add("psm-host-clean");
      }
    }

    const hostCard = anchor
      ? anchor.closest(".card, .glass-card, [class*='card'], .rounded-2xl, .rounded-3xl")
      : null;
    if (hostCard && (!skillsContainer || !hostCard.contains(skillsContainer))) {
      hostCard.classList.add("psm-host-clean");
    }

    const root = hostCard || anchor || document;
    root.querySelectorAll("h1, h2, h3, h4, span, div").forEach((el) => {
      if (el.closest("#projectSkillMatrix")) return;
      const txt = (el.textContent || "").trim();
      if (txt === "Skill Proficiency Radar") {
        el.classList.add("psm-radar-hidden");
        const badge = el.nextElementSibling;
        if (badge && /ai\s*\/\s*ml/i.test(badge.textContent || "")) {
          badge.classList.add("psm-radar-hidden");
        }
      }
    });
  }

  function syncCapabilityCards(filterName) {
    const container = document.getElementById("skillBarsContainer");
    if (!container) return;
    const active = norm(filterName) !== "all";
    container.querySelectorAll(".cap-skill-card").forEach((card) => {
      const label = card.querySelector(".cap-skill-name")?.textContent || "";
      const hit = active && matchesSkill([label], filterName);
      card.classList.toggle("is-matrix-sync", hit);
    });
  }

  function copySummary(box) {
    const filterNote = selectedSkill === "All" ? "All builds" : "Skill: " + selectedSkill;
    const proj = selectedProjectIndex >= 0 ? PROJECTS[selectedProjectIndex] : null;
    const text = proj
      ? proj.name + " (" + filterNote + ") - " + proj.note + " [" + proj.skills.join(", ") + "]"
      : "Skill Matrix (" + filterNote + ") - " + PROJECTS.map((p) => p.name).join(", ");

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const copyBtn = box.querySelector('[data-role="copy"]');
    if (copyBtn) {
      const prev = copyBtn.textContent;
      copyBtn.textContent = "Copied";
      window.setTimeout(() => {
        copyBtn.textContent = prev;
      }, 1200);
    }
  }

  function mountMatrix() {
    const chartCanvas = document.getElementById("skillsChart");
    const skillsContainer = document.getElementById("skillBarsContainer");
    const anchor =
      (chartCanvas && chartCanvas.parentElement) ||
      (skillsContainer && skillsContainer.parentElement);
    if (!anchor) return;

    observerPauseUntil = Date.now() + 80;
    hideRadarHeader(anchor);

    let box = document.getElementById("projectSkillMatrix");
    if (!box) {
      box = document.createElement("section");
      box.id = "projectSkillMatrix";
      box.setAttribute("aria-label", "Project to Skill Matrix");

      const header = document.createElement("div");
      header.className = "psm-header";

      const titleWrap = document.createElement("div");
      titleWrap.className = "psm-title-wrap";

      const title = document.createElement("h3");
      title.className = "psm-title";
      title.textContent = "Skill Matrix";

      const countBadge = document.createElement("span");
      countBadge.className = "psm-count";
      countBadge.dataset.role = "count";
      countBadge.setAttribute("aria-live", "polite");

      titleWrap.append(title, countBadge);

      const actions = document.createElement("div");
      actions.className = "psm-actions";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "psm-copy";
      copyBtn.dataset.role = "copy";
      copyBtn.textContent = "Copy";

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "psm-reset";
      resetBtn.dataset.role = "reset";
      resetBtn.textContent = "Reset";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "psm-toggle";
      toggleBtn.dataset.role = "toggle";
      toggleBtn.textContent = "Expand";

      actions.append(copyBtn, resetBtn, toggleBtn);
      header.append(titleWrap, actions);

      const pillsWrap = document.createElement("div");
      pillsWrap.className = "psm-pills";
      pillsWrap.setAttribute("role", "group");
      pillsWrap.setAttribute("aria-label", "Filter projects by skill");

      const miniList = document.createElement("div");
      miniList.className = "psm-mini-list";

      const drawer = document.createElement("div");
      drawer.className = "psm-drawer";

      const drawerInner = document.createElement("div");
      drawerInner.className = "psm-drawer-inner";

      const detailCard = document.createElement("div");
      detailCard.className = "psm-detail-card";
      detailCard.dataset.role = "detail";

      drawerInner.appendChild(detailCard);
      drawer.appendChild(drawerInner);

      box.append(header, pillsWrap, miniList, drawer);
      anchor.appendChild(box);
    }

    const pillsWrap = box.querySelector(".psm-pills");
    const miniList = box.querySelector(".psm-mini-list");
    const countBadge = box.querySelector('[data-role="count"]');
    const toggleBtn = box.querySelector('[data-role="toggle"]');
    const resetBtn = box.querySelector('[data-role="reset"]');
    const copyBtn = box.querySelector('[data-role="copy"]');
    const detailCard = box.querySelector('[data-role="detail"]');

    function updateDrawer() {
      const expanded = selectedProjectIndex >= 0 && selectedProjectIndex < PROJECTS.length;
      box.classList.toggle("is-expanded", expanded);
      if (toggleBtn) toggleBtn.textContent = expanded ? "Collapse" : "Expand";
      if (!expanded || !detailCard) return;

      const proj = PROJECTS[selectedProjectIndex];
      const head = document.createElement("div");
      head.className = "psm-detail-head";

      const heading = document.createElement("span");
      heading.className = "psm-detail-title";
      heading.textContent = proj.name;

      const rightWrap = document.createElement("div");
      rightWrap.className = "psm-detail-actions";

      if (proj.url) {
        const link = document.createElement("a");
        link.className = "psm-link";
        link.href = proj.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open";
        rightWrap.appendChild(link);
      }

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "psm-close";
      closeBtn.setAttribute("aria-label", "Close details");
      closeBtn.textContent = "×";
      closeBtn.addEventListener("click", () => {
        selectedProjectIndex = -1;
        renderRows();
        updateDrawer();
      });
      rightWrap.appendChild(closeBtn);

      head.append(heading, rightWrap);

      const note = document.createElement("p");
      note.className = "psm-detail-note";
      note.textContent = proj.note;

      const tags = document.createElement("div");
      tags.className = "psm-tags";
      proj.skills.forEach((sk) => {
        const tag = document.createElement("span");
        const isHit = norm(selectedSkill) !== "all" && matchesSkill([sk], selectedSkill);
        tag.className = "psm-tag" + (isHit ? " is-hit" : "");
        tag.textContent = sk;
        tags.appendChild(tag);
      });

      detailCard.replaceChildren(head, note, tags);
    }

    function renderPills() {
      const frag = document.createDocumentFragment();
      SKILL_FILTERS.forEach((skill) => {
        const active = selectedSkill === skill;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "psm-pill" + (active ? " is-active" : "");
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        btn.textContent = skill;
        btn.addEventListener("click", () => {
          selectedSkill = skill;
          if (
            selectedProjectIndex >= 0 &&
            !matchesSkill(PROJECTS[selectedProjectIndex].skills, selectedSkill)
          ) {
            selectedProjectIndex = PROJECTS.findIndex((p) => matchesSkill(p.skills, selectedSkill));
          }
          renderPills();
          renderRows();
          updateDrawer();
          syncCapabilityCards(selectedSkill);
        });
        frag.appendChild(btn);
      });
      pillsWrap.replaceChildren(frag);
    }

    function renderRows() {
      const frag = document.createDocumentFragment();
      let matchedCount = 0;

      PROJECTS.forEach((proj, idx) => {
        const isAll = norm(selectedSkill) === "all";
        const isHit = isAll || matchesSkill(proj.skills, selectedSkill);
        if (isHit) matchedCount += 1;

        const row = document.createElement("button");
        row.type = "button";
        row.className =
          "psm-row" +
          (selectedProjectIndex === idx ? " is-selected" : "") +
          (!isAll && !isHit ? " is-dim" : "");

        const nameEl = document.createElement("span");
        nameEl.className = "psm-row-name";
        nameEl.textContent = proj.name;

        const metaEl = document.createElement("span");
        metaEl.className = "psm-row-meta";
        metaEl.textContent = proj.skills.length + " skills";

        row.append(nameEl, metaEl);
        row.addEventListener("click", () => {
          selectedProjectIndex = selectedProjectIndex === idx ? -1 : idx;
          renderRows();
          updateDrawer();
        });
        frag.appendChild(row);
      });

      miniList.replaceChildren(frag);
      if (countBadge) countBadge.textContent = matchedCount + "/" + PROJECTS.length;
    }

    if (copyBtn && !copyBtn.dataset.bound) {
      copyBtn.dataset.bound = "1";
      copyBtn.addEventListener("click", () => copySummary(box));
    }

    if (resetBtn && !resetBtn.dataset.bound) {
      resetBtn.dataset.bound = "1";
      resetBtn.addEventListener("click", () => {
        selectedSkill = "All";
        selectedProjectIndex = -1;
        renderPills();
        renderRows();
        updateDrawer();
        syncCapabilityCards(selectedSkill);
      });
    }

    if (toggleBtn && !toggleBtn.dataset.bound) {
      toggleBtn.dataset.bound = "1";
      toggleBtn.addEventListener("click", () => {
        if (selectedProjectIndex >= 0) {
          selectedProjectIndex = -1;
        } else {
          const firstMatch = PROJECTS.findIndex((p) => matchesSkill(p.skills, selectedSkill));
          selectedProjectIndex = firstMatch >= 0 ? firstMatch : 0;
        }
        renderRows();
        updateDrawer();
      });
    }

    if (!keyBound) {
      keyBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && selectedProjectIndex >= 0) {
          selectedProjectIndex = -1;
          renderRows();
          updateDrawer();
        }
      });
    }

    if (skillsContainer && !cardSyncBound) {
      cardSyncBound = true;
      skillsContainer.addEventListener("click", (e) => {
        const card = e.target.closest(".cap-skill-card");
        if (!card || e.target.closest("button")) return;
        const skillName = card.querySelector(".cap-skill-name")?.textContent?.trim();
        if (!skillName) return;
        const matchedFilter = SKILL_FILTERS.find((f) => f !== "All" && matchesSkill([skillName], f));
        if (matchedFilter) {
          selectedSkill = selectedSkill === matchedFilter ? "All" : matchedFilter;
          selectedProjectIndex =
            selectedSkill === "All"
              ? -1
              : PROJECTS.findIndex((p) => matchesSkill(p.skills, selectedSkill));
          mountMatrix();
        }
      });
    }

    if (!hostObserver && anchor) {
      hostObserver = new MutationObserver(() => {
        if (Date.now() < observerPauseUntil) return;
        hideRadarHeader(anchor);
        syncCapabilityCards(selectedSkill);
      });
      hostObserver.observe(anchor, { childList: true, subtree: true });
    }

    renderPills();
    renderRows();
    updateDrawer();
    syncCapabilityCards(selectedSkill);
  }

  window.portfolioSkillMatrixSync = mountMatrix;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountMatrix, { once: true });
  } else {
    mountMatrix();
  }
})();
