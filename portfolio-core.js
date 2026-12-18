(() => {
  const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

  const safeUrl = (u = "") => {
    const t = String(u || "").trim();
    return /^https?:\/\//i.test(t) ? t : "";
  };

  const openDb = (name, store) =>
    new Promise((res, rej) => {
      const req = indexedDB.open(name);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store);
      };
      req.onsuccess = () => {
        const db = req.result;
        if (db.objectStoreNames.contains(store)) return res(db);
        const nextVer = db.version + 1;
        db.close();
        const up = indexedDB.open(name, nextVer);
        up.onupgradeneeded = () => {
          if (!up.result.objectStoreNames.contains(store)) up.result.createObjectStore(store);
        };
        up.onsuccess = () => res(up.result);
        up.onerror = () => rej(up.error || new Error("Store upgrade failed"));
      };
      req.onerror = () => rej(req.error || new Error("IndexedDB unavailable"));
    });

  const dbOp = async (name, store, mode, fn) => {
    const db = await openDb(name, store);
    try {
      return await new Promise((res, rej) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error || new Error("Store request failed"));
        tx.onabort = () => rej(tx.error || new Error("Transaction aborted"));
        tx.onerror = () => rej(tx.error || new Error("Transaction error"));
      });
    } finally {
      db.close();
    }
  };

  window.PortfolioCore = { esc, safeUrl, openDb, dbOp };
})();
