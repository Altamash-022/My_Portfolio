(() => {
  const OWNER = "Altamash-022";
  const REPO = "Altamash-022";
  const PROFILE_URL = `https://github.com/${OWNER}`;
  const BRANCHES = ["main", "master"];
  const MODAL_ID = "githubReadmeModal";
  let cachedMd = null;
  let cachedBranch = "main";

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMarkdown(md) {
    const blocks = [];
    let text = md.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, _lang, code) => {
      const idx = blocks.length;
      blocks.push(`<pre style="background:rgba(10,14,26,0.78);padding:12px 14px;border-radius:10px;overflow:auto;font-size:12px;border:1px solid rgba(255,255,255,0.12);margin:10px 0;"><code>${escapeHtml(code.trimEnd())}</code></pre>`);
      return `@@CODEBLOCK_${idx}@@`;
    });

    text = escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.12);padding:2px 6px;border-radius:5px;font-size:0.9em;">$1</code>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy" style="max-width:100%;border-radius:10px;margin:6px 4px;display:inline-block;vertical-align:middle;" />')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:#a5b4fc;text-decoration:underline;">$1</a>')
      .replace(/^---$/gm, '<hr style="border:0;border-top:1px solid rgba(255,255,255,0.14);margin:16px 0;" />')
      .replace(/^### (.*)$/gm, '<h4 style="font-size:15px;font-weight:700;margin:14px 0 6px;color:#fff;">$1</h4>')
      .replace(/^## (.*)$/gm, '<h3 style="font-size:17px;font-weight:700;margin:16px 0 8px;color:#fff;">$1</h3>')
      .replace(/^# (.*)$/gm, '<h2 style="font-size:21px;font-weight:800;margin:16px 0 10px;color:#fff;">$1</h2>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#fff;">$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/^\s*[-*] (.*)$/gm, '<li style="margin-left:18px;list-style:disc;margin-bottom:4px;">$1</li>')
      .replace(/\n{2,}/g, '</p><p style="margin:8px 0;line-height:1.6;">')
      .replace(/\n/g, "<br/>");

    text = `<p style="margin:8px 0;line-height:1.6;">${text}</p>`;
    blocks.forEach((b, i) => {
      text = text.replace(`@@CODEBLOCK_${i}@@`, b);
    });
    return text;
  }

  function closeModal() {
    const m = document.getElementById(MODAL_ID);
    if (m) m.style.setProperty("display", "none", "important");
  }

  function ensureModal() {
    let m = document.getElementById(MODAL_ID);
    if (m) return m;

    m = document.createElement("div");
    m.id = MODAL_ID;
    m.style.cssText = "position:fixed;inset:0;z-index:10003;background:rgba(0,0,0,0.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px;";
    m.innerHTML = `
      <div class="liquid-glass-card" style="width:100%;max-width:860px;max-height:88vh;display:flex;flex-direction:column;color:#f3f4f6;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid rgba(255,255,255,0.14);flex-wrap:wrap;">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;">${OWNER} / README.md</h3>
            <p id="ghReadmeMeta" style="margin:2px 0 0;font-size:12px;color:#cbd5e1;">Loading profile README...</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <a id="ghProfileExtLink" href="${PROFILE_URL}" target="_blank" rel="noopener noreferrer" class="glass-pill" style="padding:6px 12px;border-radius:999px;font-size:12px;font-weight:600;color:#e0e7ff;text-decoration:none;">
              Open on GitHub
            </a>
            <button id="ghReadmeCloseBtn" type="button" style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;">
              Close
            </button>
          </div>
        </div>
        <div id="ghReadmeModalBody" style="flex:1;overflow-y:auto;padding:20px;font-size:14px;line-height:1.6;color:#e5e7eb;">
          Loading ${OWNER}/README.md...
        </div>
      </div>`;

    document.body.appendChild(m);
    m.querySelector("#ghReadmeCloseBtn").addEventListener("click", closeModal);
    m.addEventListener("click", (e) => { if (e.target === m) closeModal(); });
    return m;
  }

  async function fetchReadme() {
    if (cachedMd !== null) return { md: cachedMd, branch: cachedBranch };
    for (const branch of BRANCHES) {
      const url = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${branch}/README.md`;
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        cachedMd = await res.text();
        cachedBranch = branch;
        return { md: cachedMd, branch };
      }
    }
    throw new Error("README not found on main or master branch");
  }

  async function openReadmeModal() {
    const m = ensureModal();
    const meta = m.querySelector("#ghReadmeMeta");
    const body = m.querySelector("#ghReadmeModalBody");
    m.style.setProperty("display", "flex", "important");

    try {
      const { md, branch } = await fetchReadme();
      meta.textContent = `Live from ${OWNER}/${REPO} (${branch} branch)`;
      body.innerHTML = renderMarkdown(md);
    } catch (err) {
      meta.textContent = "Could not load README.md";
      body.innerHTML = `<p style="color:#cbd5e1;margin:0;">Unable to load <strong>${OWNER}/README.md</strong> right now. Make sure the repository is public, or <a href="${PROFILE_URL}" target="_blank" rel="noopener noreferrer" style="color:#a5b4fc;text-decoration:underline;">open ${OWNER} on GitHub directly</a>.</p>`;
    }
  }

  function isGitHubPageTrigger(el) {
    const href = (el.getAttribute("href") || "").toLowerCase();
    const text = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    return (
      el.hasAttribute("data-github-readme") ||
      href.includes("github.io") ||
      text.includes("github page")
    );
  }

  function isGitHubProfileTrigger(el) {
    const href = (el.getAttribute("href") || "").toLowerCase();
    const aria = (el.getAttribute("aria-label") || "").toLowerCase();
    const text = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    return (
      href.includes(`github.com/${OWNER.toLowerCase()}`) ||
      text === "github" ||
      text === "github profile" ||
      aria === "github" ||
      aria === "github profile"
    );
  }

  window.addEventListener("click", (e) => {
    const el = e.target?.closest?.("a, button, [role='button'], [data-github-readme]");
    if (!el || el.closest(`#${MODAL_ID}`)) return;

    if (isGitHubPageTrigger(el)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openReadmeModal();
      return;
    }

    if (isGitHubProfileTrigger(el)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.open(PROFILE_URL, "_blank", "noopener,noreferrer");
    }
  }, true);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  }, true);

  window.GitHubReadmeModal = { open: openReadmeModal, close: closeModal };
})();
