// Shared code for every list. Each list's page sets these on its <html> tag:
//   data-list      the list's storage name (left off for the original Watchlist page)
//   data-title     the title a brand-new list starts with
//   data-examples  sample lines for the "Paste in a list" box, separated by |
(() => {
  'use strict';

  const BASE = new URL('.', document.currentScript.src); // folder that holds app.js and sw.js
  const cfg = document.documentElement.dataset;
  // The original page keeps its original key, so the list already on your phone stays put.
  const STORAGE_KEY = cfg.list ? `checklist:${cfg.list}:v1` : 'checklist:v1';
  const DEFAULT_TITLE = cfg.title || 'Watchlist';
  const NEW_ITEMS_AT_TOP = true; // set to false to add new items at the bottom instead

  document.body.insertAdjacentHTML('afterbegin', `
<div class="wrap">
  <header class="bar">
    <input id="title" class="title" placeholder="Title" aria-label="List title" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
    <button id="menuBtn" class="icon-btn" type="button" aria-label="More options" aria-haspopup="true">
      <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
    </button>
  </header>

  <main>
    <form id="addForm" class="add-row" autocomplete="off">
      <span class="plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
      <input id="newItem" type="text" placeholder="List item" aria-label="New list item" enterkeyhint="enter" autocapitalize="sentences">
    </form>

    <ul id="activeList" class="list"></ul>
    <p id="empty" class="empty" hidden>Your list is empty. Type above to add something.</p>

    <section id="doneSection" class="done-section" hidden>
      <button id="doneToggle" class="done-toggle" type="button" aria-expanded="false" aria-controls="doneList">
        <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        <span id="doneCount"></span>
      </button>
      <ul id="doneList" class="list"></ul>
    </section>
  </main>
</div>

<div id="menu" class="menu" role="menu" hidden>
  <button type="button" role="menuitem" data-action="uncheckAll">Uncheck all items</button>
  <button type="button" role="menuitem" data-action="deleteChecked">Delete checked items</button>
  <button type="button" role="menuitem" data-action="import">Paste in a list…</button>
  <button type="button" role="menuitem" data-action="share">Share / copy list</button>
</div>

<dialog id="importDialog">
  <h2>Paste in a list</h2>
  <p>One item per line. Lines starting with ☑, ✓ or [x] come in as checked.</p>
  <textarea id="importText"></textarea>
  <div class="dialog-actions">
    <button id="importCancel" type="button">Cancel</button>
    <button id="importOk" type="button" class="primary">Add items</button>
  </div>
</dialog>

<div id="toast" class="toast" role="status" hidden>
  <span id="toastMsg"></span>
  <button id="undoBtn" type="button">Undo</button>
</div>`);

  const $ = (id) => document.getElementById(id);
  const titleEl = $('title'), addForm = $('addForm'), newItem = $('newItem');
  const activeList = $('activeList'), doneList = $('doneList'), emptyEl = $('empty');
  const doneSection = $('doneSection'), doneToggle = $('doneToggle'), doneCount = $('doneCount');
  const menuBtn = $('menuBtn'), menu = $('menu');
  const importDialog = $('importDialog'), importText = $('importText');
  const toast = $('toast'), toastMsg = $('toastMsg'), undoBtn = $('undoBtn');
  const main = document.querySelector('main');
  importText.placeholder = (cfg.examples || 'Dune: Part Two|The Bear|☑ Severance').split('|').join('\n');

  /* ---------- State & storage ---------- */

  let state = load();

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (s && Array.isArray(s.items)) {
        return { title: typeof s.title === 'string' ? s.title : DEFAULT_TITLE, showDone: !!s.showDone, items: s.items };
      }
    } catch (_) { /* fall through */ }
    return { title: DEFAULT_TITLE, showDone: false, items: [] };
  }

  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast('Couldn’t save — storage is unavailable');
    }
  }
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 250);
  }
  const flush = () => { if (saveTimer) save(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  // Ask the browser not to evict our data.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const uid = () => (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

  const byId = (id) => state.items.find((i) => i.id === id);
  const makeItem = (text, done = false) => (done
    ? { id: uid(), text, done: true, doneAt: Date.now() }
    : { id: uid(), text, done: false });
  const snapshot = () => JSON.stringify(state.items);

  /* ---------- Rendering (keyed, so focus is never lost) ---------- */

  const nodes = new Map();

  const ICON_HANDLE = '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
  const ICON_CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function createNode(item) {
    const li = document.createElement('li');
    li.className = 'item';
    li.dataset.id = item.id;
    li.innerHTML =
      `<span class="handle" aria-hidden="true">${ICON_HANDLE}</span>` +
      `<button class="check" type="button" role="checkbox" aria-label="Check off item"><span class="box">${ICON_CHECK}</span></button>` +
      `<div class="grow"><textarea class="text" rows="1" autocomplete="off" aria-label="List item"></textarea></div>` +
      `<button class="del" type="button" aria-label="Delete item">${ICON_X}</button>`;
    return li;
  }

  function updateNode(li, item) {
    li.classList.toggle('is-done', !!item.done);
    li.querySelector('.check').setAttribute('aria-checked', String(!!item.done));
    const ta = li.querySelector('textarea');
    if (ta.value !== item.text) ta.value = item.text;
    ta.parentNode.dataset.value = item.text;
  }

  function sync(list, items) {
    items.forEach((item, i) => {
      let li = nodes.get(item.id);
      if (!li) { li = createNode(item); nodes.set(item.id, li); }
      updateNode(li, item);
      const at = list.children[i];
      if (at !== li) list.insertBefore(li, at || null);
    });
  }

  function render() {
    const active = state.items.filter((i) => !i.done);
    const done = state.items.filter((i) => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

    sync(activeList, active);
    sync(doneList, done);

    const ids = new Set(state.items.map((i) => i.id));
    for (const [id, li] of nodes) {
      if (!ids.has(id)) { li.remove(); nodes.delete(id); }
    }

    emptyEl.hidden = state.items.length > 0;
    doneSection.hidden = done.length === 0;
    doneCount.textContent = `${done.length} checked item${done.length === 1 ? '' : 's'}`;
    doneList.hidden = !state.showDone;
    doneToggle.setAttribute('aria-expanded', String(state.showDone));

    if (document.activeElement !== titleEl) titleEl.value = state.title;
    document.title = state.title.trim() || DEFAULT_TITLE;
  }

  function focusItem(id, pos) {
    const li = nodes.get(id);
    if (!li) return;
    const ta = li.querySelector('textarea');
    ta.focus();
    const p = pos == null ? ta.value.length : pos;
    try { ta.setSelectionRange(p, p); } catch (_) {}
  }

  /* ---------- Actions ---------- */

  function addItems(entries) {
    const objs = entries.map((e) => makeItem(e.text, e.done));
    if (NEW_ITEMS_AT_TOP) state.items.unshift(...objs);
    else state.items.push(...objs);
    save(); render();
  }

  function toggle(id) {
    const item = byId(id);
    if (!item) return;
    item.done = !item.done;
    if (item.done) {
      item.doneAt = Date.now();
    } else {
      delete item.doneAt;
      // Unchecked items rejoin the list where new items go.
      state.items.splice(state.items.indexOf(item), 1);
      if (NEW_ITEMS_AT_TOP) state.items.unshift(item); else state.items.push(item);
    }
    save(); render();
  }

  function removeItem(id, { undoable = true } = {}) {
    const snap = snapshot();
    state.items = state.items.filter((i) => i.id !== id);
    save(); render();
    if (undoable) showToast('Item deleted', snap);
  }

  const actions = {
    uncheckAll() {
      const snap = snapshot();
      const done = state.items.filter((i) => i.done);
      if (!done.length) return;
      done.forEach((i) => { i.done = false; delete i.doneAt; });
      save(); render();
      showToast(`Unchecked ${done.length} item${done.length === 1 ? '' : 's'}`, snap);
    },
    deleteChecked() {
      const snap = snapshot();
      const n = state.items.filter((i) => i.done).length;
      if (!n) return;
      state.items = state.items.filter((i) => !i.done);
      save(); render();
      showToast(`Deleted ${n} checked item${n === 1 ? '' : 's'}`, snap);
    },
    import() {
      importText.value = '';
      importDialog.showModal();
      setTimeout(() => importText.focus(), 50);
    },
    async share() {
      const active = state.items.filter((i) => !i.done);
      const done = state.items.filter((i) => i.done);
      const lines = [
        ...(state.title.trim() ? [state.title.trim(), ''] : []),
        ...active.map((i) => `☐ ${i.text}`),
        ...done.map((i) => `☑ ${i.text}`),
      ];
      const text = lines.join('\n');
      if (navigator.share) {
        try { await navigator.share({ text }); } catch (_) { /* cancelled */ }
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast('List copied to clipboard');
      } catch (_) {
        showToast('Couldn’t copy the list');
      }
    },
  };

  /* ---------- Parsing pasted lists ---------- */

  const RE_CHECKED = /^(?:[-*+•]\s*)?(?:\[[xX✓✔]\]|[☑☒✓✔✅])️?\s*/u;
  const RE_UNCHECKED = /^(?:[-*+•]\s*)?(?:\[\s?\]|[☐⬜□◻])️?\s*/u;
  const RE_BULLET = /^(?:[-*+•]|\d+[.)])\s+/u;

  function parseLines(text) {
    const out = [];
    for (const raw of text.split(/\r?\n/)) {
      let s = raw.trim();
      let done = false;
      if (RE_CHECKED.test(s)) { done = true; s = s.replace(RE_CHECKED, ''); }
      else if (RE_UNCHECKED.test(s)) { s = s.replace(RE_UNCHECKED, ''); }
      else { s = s.replace(RE_BULLET, ''); }
      s = s.trim();
      if (s) out.push({ text: s, done });
    }
    return out;
  }

  /* ---------- Events: header & add row ---------- */

  titleEl.addEventListener('input', () => { state.title = titleEl.value; document.title = state.title.trim() || DEFAULT_TITLE; saveSoon(); });
  titleEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); newItem.focus(); } });
  titleEl.addEventListener('blur', flush);

  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const entries = parseLines(newItem.value).map((x) => ({ text: x.text, done: false }));
    if (!entries.length) return;
    addItems(entries);
    newItem.value = '';
    newItem.focus(); // keep the keyboard up for rapid entry
  });

  doneToggle.addEventListener('click', () => {
    state.showDone = !state.showDone;
    save(); render();
  });

  /* ---------- Events: list items ---------- */

  const itemOf = (el) => {
    const li = el.closest && el.closest('.item');
    return li ? { li, item: byId(li.dataset.id) } : {};
  };

  main.addEventListener('click', (e) => {
    const { li, item } = itemOf(e.target);
    if (!li || !item) return;
    if (e.target.closest('.check')) toggle(item.id);
    else if (e.target.closest('.del')) removeItem(item.id);
  });

  main.addEventListener('input', (e) => {
    const ta = e.target;
    if (!ta.matches('textarea.text')) return;
    const { item } = itemOf(ta);
    if (!item) return;

    if (ta.value.includes('\n')) {
      // A paste (or a return key that slipped through): split into separate items.
      const [first, ...rest] = ta.value.split(/\r?\n/);
      item.text = first;
      const extra = rest.map((t) => t.trim()).filter(Boolean).map((t) => makeItem(t, item.done));
      state.items.splice(state.items.indexOf(item) + 1, 0, ...extra);
      save(); render();
      focusItem(extra.length ? extra[extra.length - 1].id : item.id);
      return;
    }
    item.text = ta.value;
    ta.parentNode.dataset.value = ta.value;
    saveSoon();
  });

  main.addEventListener('keydown', (e) => {
    const ta = e.target;
    if (!ta.matches('textarea.text') || e.isComposing) return;
    const { li, item } = itemOf(ta);
    if (!item) return;
    const start = ta.selectionStart, end = ta.selectionEnd;

    if (e.key === 'Enter') {
      e.preventDefault();
      if (item.done) { ta.blur(); return; }
      const idx = state.items.indexOf(item);
      if (start === 0 && end === 0 && ta.value) {
        // Return at the very start: open a blank item above.
        const blank = makeItem('');
        state.items.splice(idx, 0, blank);
        save(); render();
        focusItem(blank.id, 0);
      } else {
        // Split at the cursor, like a checklist editor.
        const after = ta.value.slice(end).replace(/^\s+/, '');
        item.text = ta.value.slice(0, start);
        const next = makeItem(after);
        state.items.splice(idx + 1, 0, next);
        save(); render();
        focusItem(next.id, 0);
      }
      return;
    }

    if (e.key === 'Backspace' && start === 0 && end === 0) {
      const prevLi = li.previousElementSibling;
      if (!item.done && prevLi) {
        // Merge into the item above.
        e.preventDefault();
        const prev = byId(prevLi.dataset.id);
        const pos = prev.text.length;
        prev.text += ta.value;
        prevLi.querySelector('textarea').focus();
        state.items = state.items.filter((i) => i !== item);
        save(); render();
        focusItem(prev.id, pos);
      } else if (ta.value === '') {
        e.preventDefault();
        if (prevLi) prevLi.querySelector('textarea').focus(); else newItem.focus();
        removeItem(item.id, { undoable: false });
      }
    }
  });

  main.addEventListener('focusout', (e) => {
    const ta = e.target;
    if (!ta.matches('textarea.text')) return;
    flush();
    const { item } = itemOf(ta);
    if (!item) return;
    // Tidy up items left empty, once focus has settled somewhere else.
    setTimeout(() => {
      const it = byId(item.id);
      const li = nodes.get(item.id);
      if (it && !it.text.trim() && !(li && li.contains(document.activeElement))) {
        removeItem(it.id, { undoable: false });
      }
    }, 0);
  });

  /* ---------- Drag to reorder (unchecked items) ---------- */

  main.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.handle');
    if (!handle) return;
    const li = handle.closest('.item');
    if (!li || li.parentElement !== activeList) return;
    e.preventDefault();
    startDrag(e, li);
  });

  function startDrag(e, li) {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const pointerId = e.pointerId;
    let originY = e.clientY; // pointer Y that corresponds to the item's resting position
    let lastY = e.clientY;
    let raf = 0;

    li.classList.add('dragging');
    document.body.classList.add('is-dragging');

    const place = () => { li.style.transform = `translateY(${lastY - originY}px)`; };

    const reorder = () => {
      place();
      const r = li.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      // Never move `li` itself in the DOM; move its neighbours around it.
      let next = li.nextElementSibling;
      while (next && mid > next.getBoundingClientRect().top + next.offsetHeight / 2) {
        const h = next.offsetHeight;
        activeList.insertBefore(next, li);
        originY += h; place();
        next = li.nextElementSibling;
      }
      let prev = li.previousElementSibling;
      while (prev && mid < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
        const h = prev.offsetHeight;
        activeList.insertBefore(prev, li.nextElementSibling);
        originY -= h; place();
        prev = li.previousElementSibling;
      }
    };

    const EDGE = 80;
    const tick = () => {
      let dy = 0;
      if (lastY < EDGE + 40) dy = -Math.ceil((EDGE + 40 - lastY) / 5);
      else if (lastY > innerHeight - EDGE) dy = Math.ceil((lastY - (innerHeight - EDGE)) / 5);
      if (dy) {
        const before = scrollY;
        scrollBy(0, dy);
        const moved = scrollY - before;
        if (moved) { originY -= moved; reorder(); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onMove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      lastY = ev.clientY;
      reorder();
    };
    const blockScroll = (ev) => ev.preventDefault();
    const onEnd = (ev) => {
      if (ev.pointerId !== pointerId) return;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      document.removeEventListener('touchmove', blockScroll);
      li.classList.remove('dragging');
      li.style.transform = '';
      document.body.classList.remove('is-dragging');

      const map = new Map(state.items.map((i) => [i.id, i]));
      const ordered = [...activeList.children].map((n) => map.get(n.dataset.id)).filter(Boolean);
      state.items = [...ordered, ...state.items.filter((i) => i.done)];
      save(); render();
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    document.addEventListener('touchmove', blockScroll, { passive: false });
  }

  /* ---------- Menu ---------- */

  function openMenu() {
    const anyDone = state.items.some((i) => i.done);
    menu.querySelector('[data-action="uncheckAll"]').disabled = !anyDone;
    menu.querySelector('[data-action="deleteChecked"]').disabled = !anyDone;
    menu.querySelector('[data-action="share"]').disabled = state.items.length === 0;
    menu.hidden = false;
  }
  menuBtn.addEventListener('click', () => { if (menu.hidden) openMenu(); else menu.hidden = true; });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !menuBtn.contains(e.target)) menu.hidden = true;
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-action]');
    if (!b || b.disabled) return;
    menu.hidden = true;
    actions[b.dataset.action]();
  });

  /* ---------- Import dialog ---------- */

  $('importCancel').addEventListener('click', () => importDialog.close());
  $('importOk').addEventListener('click', () => {
    const entries = parseLines(importText.value);
    importDialog.close();
    if (!entries.length) return;
    const snap = snapshot();
    addItems(entries);
    showToast(`Added ${entries.length} item${entries.length === 1 ? '' : 's'}`, snap);
  });

  /* ---------- Toast with undo ---------- */

  let undoSnap = null, toastTimer = 0;
  function showToast(msg, snap = null) {
    undoSnap = snap;
    toastMsg.textContent = msg;
    undoBtn.hidden = !snap;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 5000);
  }
  function hideToast() { toast.hidden = true; undoSnap = null; }
  undoBtn.addEventListener('click', () => {
    if (!undoSnap) return;
    state.items = JSON.parse(undoSnap);
    save(); render(); hideToast();
  });

  /* ---------- Go ---------- */

  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register(new URL('sw.js', BASE)).catch(() => {}));
  }
})();
