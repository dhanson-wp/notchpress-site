{
  // "lines of writing" dash texture, as on the home page
  const draw = (svg, seed) => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    let s = seed, out = '';
    const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let y = 18; y < H; y += 26) {
      let x = -r() * 60;
      while (x < W) {
        const w = 14 + r() * 70;
        out += '<rect x="'+x.toFixed(1)+'" y="'+y+'" width="'+w.toFixed(1)+'" height="3" rx="1.5" fill="#fff" opacity="'+(0.08 + r() * 0.14).toFixed(2)+'"/>';
        x += w + 8 + r() * 26;
      }
    }
    svg.innerHTML = out;
  };
  const svgs = [...document.querySelectorAll('svg.dashes')];
  new ResizeObserver(() => svgs.forEach((svg, i) => draw(svg, 7 + i * 4))).observe(document.body);

  // point the download button at the newest release
  fetch('https://api.github.com/repos/dhanson-wp/notchpress/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
    .then(r => r.ok ? r.json() : null)
    .then(rel => {
      if (!rel || !Array.isArray(rel.assets)) return;
      const dmg = rel.assets.find(a => /\.dmg$/i.test(a.name));
      if (!dmg || !/^https:\/\/github\.com\//.test(dmg.browser_download_url)) return;
      document.querySelectorAll('a.dl').forEach(a => { a.href = dmg.browser_download_url; });
      const v = String(rel.tag_name || '').replace(/^v/, '');
      const ver = document.querySelector('.ver');
      if (v && ver) ver.textContent = 'Latest: version ' + v + '.';
    })
    .catch(() => {});
  // phone menu: the notch grows down into a sheet of links
  {
    const root = document.documentElement;
    const mbtn = document.querySelector('.menu-btn'), menu = document.getElementById('menu'), scrim = document.querySelector('.scrim');
    if (mbtn && menu) {
      const links = [...menu.querySelectorAll('a')].filter(a => !a.classList.contains('menu-brand'));
      menu.querySelectorAll('li').forEach((li, i) => li.style.setProperty('--i', Math.min(i, 4)));
      const set = (open, kb) => {
        root.classList.toggle('menu-open', open);
        mbtn.setAttribute('aria-expanded', String(open));
        mbtn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
        menu.inert = !open;
        if (open) { const n = document.getElementById('notch'); if (n) n.classList.remove('open'); if (kb) setTimeout(() => links[0] && links[0].focus({ preventScroll: true }), 60); }
      };
      menu.inert = true;
      const pin = () => root.classList.toggle('np-pinned', scrollY > 40);
      addEventListener('scroll', pin, { passive: true }); pin();
      mbtn.addEventListener('click', e => set(!root.classList.contains('menu-open'), e.detail === 0));
      scrim && scrim.addEventListener('click', () => set(false));
      links.forEach(a => a.addEventListener('click', () => set(false)));
      addEventListener('keydown', e => {
        if (!root.classList.contains('menu-open')) return;
        if (e.key === 'Escape') { set(false); mbtn.focus(); }
        if (e.key === 'Tab') {
          const items = [mbtn, ...links], i = items.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
          else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
        }
      });
      matchMedia('(max-width: 600px)').addEventListener('change', e => { if (!e.matches) set(false); });
    }
  }

  // sections rise in once, the first time they scroll into view
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    const els = [...document.querySelectorAll('main .head, main .shot, main .capture > *, main .feat, main .install > *, main .post-card, main .entry, main .close-in')]
      .filter(el => el.getBoundingClientRect().top > innerHeight);
    const io = new IntersectionObserver(entries => {
      let n = 0;
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target;
        io.unobserve(el);
        el.style.transitionDelay = Math.min(n++, 4) * 40 + 'ms';
        el.classList.add('in');
        // hand the element back to its own hover transitions once it has arrived
        setTimeout(() => { el.classList.remove('rv', 'in'); el.style.transitionDelay = ''; }, 700 + 160);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(el => { el.classList.add('rv'); io.observe(el); });
  }
}
