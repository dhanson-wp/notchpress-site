
{
  // ---- copy buttons: data-copy="<id of the element whose text to copy>"
  const flash = (el, text) => {
    const lbl = el.querySelector('.lbl') || el.querySelector('b');
    if (!lbl) return;
    const was = lbl.dataset.was || (lbl.dataset.was = lbl.textContent);
    lbl.textContent = text;
    clearTimeout(el._t);
    el._t = setTimeout(() => { lbl.textContent = was; }, 1800);
  };
  const copy = async (text, el) => {
    try { await navigator.clipboard.writeText(text); flash(el, 'Copied'); }
    catch (e) { flash(el, 'Select and copy it instead'); }
  };
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    const src = document.getElementById(b.dataset.copy);
    if (src) copy(src.textContent, b);
    menu && close();
  }));
  document.querySelectorAll('.code-copy').forEach((b) => b.addEventListener('click', () => {
    const code = b.parentElement.querySelector('code');
    navigator.clipboard.writeText(code.textContent).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); }, () => {});
  }));

  // ---- Copy page menu
  const menu = document.querySelector('.menu'), toggle = document.querySelector('[data-menu]');
  const close = () => { menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); };
  if (menu && toggle) {
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('a').focus();
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) close(); });
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll('a')], i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { close(); toggle.focus(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
  }

  // ---- On this page: highlight the section being read
  const toc = [...document.querySelectorAll('.rail ul a')];
  if (toc.length) {
    const heads = toc.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
    const mark = () => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 140) cur = h;
      toc.forEach((a) => a.classList.toggle('on', a.hash === '#' + cur.id));
    };
    addEventListener('scroll', mark, { passive: true });
    mark();
  }

  // ---- search: /docs/search.json, loaded the first time someone uses the box
  const body = document.body, rootPath = body.dataset.root || '', preview = !!body.dataset.preview;
  let index = null, loading = null;
  const load = () => loading || (loading = fetch(body.dataset.search).then((r) => r.json()).then((d) => { index = d; }).catch(() => { index = []; }));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const href = (u, id) => rootPath + 'docs/' + u + (preview ? 'index.html' : '') + (id ? '#' + id : '');

  function find(q) {
    const words = norm(q).split(/[^a-z0-9.+@-]+/).filter((w) => w.length > 1 || /\d/.test(w));
    if (!words.length) return [];
    return index.map((p) => {
      const t = norm(p.t), s = norm(p.s), b = norm(p.b), a = p.a.map(norm), hs = p.h.map((h) => norm(h.t));
      let score = 0, head = null;
      for (const w of words) {
        let hit = 0;
        if (t.includes(w)) hit += t.split(/\W+/).some((x) => x.startsWith(w)) ? 10 : 6;
        const hi = hs.findIndex((h) => h.includes(w));
        if (hi >= 0) { hit += 5; head = head || p.h[hi]; }
        if (a.some((x) => x.includes(w))) hit += 5;
        if (s.includes(w)) hit += 3;
        if (b.includes(w)) hit += 1;
        if (!hit) return null; // every word has to appear somewhere
        score += hit;
      }
      if (t.includes(norm(q).trim())) score += 8;
      return { p, score, head };
    }).filter(Boolean).sort((x, y) => y.score - x.score).slice(0, 7);
  }

  function snippet(p, q) {
    const w = norm(q).split(/\s+/).filter(Boolean)[0] || '';
    const i = norm(p.b).indexOf(w);
    if (i < 0 || norm(p.s).includes(w)) return esc(p.s);
    const start = Math.max(0, i - 50);
    return (start ? '…' : '') + esc(p.b.slice(start, i + 90)) + '…';
  }

  const agentPrompt = (q) => 'I use NotchPress, a Mac app for posting to WordPress from the MacBook notch. Its docs are at https://notchpress.space.fast/llms.txt (each page there is plain Markdown).\n\nRead the pages that fit my question, then help me with this:\n' + q + '\n\nUse the menu names and shortcuts exactly as the docs give them, and link the page you used.';

  document.querySelectorAll('.search').forEach((box) => {
    const input = box.querySelector('input'), panel = box.querySelector('.results');
    let sel = -1;
    const items = () => [...panel.querySelectorAll('a.hit')];
    const show = async () => {
      const q = input.value.trim();
      if (!q) { panel.hidden = true; return; }
      await load();
      const res = find(q);
      sel = -1;
      panel.innerHTML = res.length
        ? res.map((r) => `<a class="hit" href="${href(r.p.u, r.head && r.head.id)}"><small>${esc(r.p.c)}${r.head ? ' › ' + esc(r.head.t) : ''}</small><b>${esc(r.p.t)}</b><span>${snippet(r.p, q)}</span></a>`).join('')
        : `<div class="none"><b>Nothing in Help matches “${esc(q)}”.</b><span>Your AI agent can read every page and answer in your words.</span><button type="button" class="copy">${'<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11 3.5V3a1 1 0 00-1-1H3a1 1 0 00-1 1v7a1 1 0 001 1h.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'}<span class="lbl">Copy a prompt for your agent</span></button></div>`;
      const ask = panel.querySelector('.none .copy');
      if (ask) ask.addEventListener('click', () => copy(agentPrompt(q), ask));
      panel.hidden = false;
    };
    input.addEventListener('focus', load, { once: true });
    input.addEventListener('input', show);
    input.addEventListener('focus', () => { if (input.value.trim()) show(); });
    input.addEventListener('keydown', (e) => {
      const list = items();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!list.length) return;
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        list.forEach((a, i) => a.classList.toggle('sel', i === sel));
      } else if (e.key === 'Enter') {
        const a = list[sel >= 0 ? sel : 0];
        if (a) location.href = a.href;
      } else if (e.key === 'Escape') {
        input.value = ''; panel.hidden = true; input.blur();
      }
    });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) panel.hidden = true; });
  });

  // "/" jumps to search
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    const input = document.querySelector('.search input');
    if (input && input.offsetParent) { e.preventDefault(); input.focus(); }
  });
}
