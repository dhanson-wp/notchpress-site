// Builds NotchPress Help: /docs/ pages for people, plus a .md twin of every page,
// /llms.txt and /llms-full.txt for AI agents, and /docs/search.json for the search box.
//
// The Markdown lives in the app repo (dhanson-wp/notchpress, docs/help/), so the docs ship
// with each release. This script reads it from:
//   --from <folder>    a local docs/help folder (e.g. ../notchpress/docs/help)
//   --ref <tag|branch> that ref on GitHub (default: the latest release tag; if that release
//                      has no docs/help yet, main)
// and writes into --out <folder> (default: this repo, where docs/ and llms*.txt are git-ignored).
// --preview makes links end in index.html so the pages work from file:// and artifact previews.
//
//   node docs-src/build.mjs --from ../notchpress/docs/help
//   node docs-src/build.mjs --out "$stage"              (tools/publish-site.sh)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, rmSync, cpSync, mkdtempSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SITE = "https://notchpress.space.fast";
const REPO = "dhanson-wp/notchpress";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
// Same footer credit as the landing page and blog.
const SPACEFAST_CREDIT = readFileSync(join(root, "blog-src", "spacefast-credit.html"), "utf8").trim();
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const preview = process.argv.includes("--preview");
const out = arg("--out") || root;

// Sections, in reading order. A section shows once it has a page.
const SECTIONS = [
  { id: "start", title: "Get started", icon: "start" },
  { id: "writing", title: "Writing posts", icon: "write" },
  { id: "capture", title: "Capture from anywhere", icon: "capture" },
  { id: "publishing", title: "Publishing", icon: "publish" },
  { id: "following", title: "Following blogs", icon: "follow" },
  { id: "ai", title: "AI and agents", icon: "ai" },
  { id: "settings", title: "Settings", icon: "settings" },
  { id: "help", title: "Troubleshooting", icon: "help" },
  { id: "reference", title: "Reference", icon: "ref" },
];

// ---------- where the Markdown comes from

async function source() {
  const from = arg("--from");
  if (from) return { dir: from, ref: "local", version: null };
  // curl rather than fetch: it's on every Mac and honours proxy settings
  const curl = (u, ...more) => execFileSync("curl", ["-fsSL", "--retry", "2", "-H", "User-Agent: notchpress-site-build", ...more, u], { maxBuffer: 64 << 20 });
  let ref = arg("--ref"), version = null;
  if (!ref) {
    let rel = null;
    try { rel = JSON.parse(curl(`https://api.github.com/repos/${REPO}/releases/latest`, "-H", "Accept: application/vnd.github+json")); } catch {}
    if (!rel?.tag_name) throw new Error("Couldn't find the latest NotchPress release on GitHub.");
    ref = rel.tag_name;
    version = ref.replace(/^v/, "");
  }
  const tmp = mkdtempSync(join(tmpdir(), "np-help-"));
  const fetchRef = async (r) => {
    const file = join(tmp, "src.tar.gz");
    try { curl(`https://codeload.github.com/${REPO}/tar.gz/${encodeURIComponent(r)}`, "-o", file); }
    catch { throw new Error(`Couldn't download ${REPO} at ${r}.`); }
    const dir = join(tmp, r.replace(/[^\w.-]/g, "_"));
    mkdirSync(dir, { recursive: true });
    execFileSync("tar", ["-xzf", file, "-C", dir]);
    const top = readdirSync(dir)[0];
    return join(dir, top, "docs", "help");
  };
  let dir = await fetchRef(ref);
  if (!existsSync(dir) && !arg("--ref")) {
    console.warn(`warning: ${ref} has no docs/help yet; using main until the next release.`);
    ref = "main";
    version = null;
    dir = await fetchRef(ref);
  }
  if (!existsSync(dir)) throw new Error(`${REPO}@${ref} has no docs/help folder.`);
  return { dir, ref, version };
}

// ---------- pages

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (v) => (v ? v.replace(/^\[|\]$/g, "").split(",").map((s) => s.trim()).filter(Boolean) : []);

function parse(file, base) {
  const raw = readFileSync(file, "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(file + ": no front matter");
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const rel = relative(base, file).replace(/\\/g, "/"); // start/install.md
  const [section, name] = rel.split("/");
  for (const k of ["title", "summary", "section"]) if (!meta[k]) throw new Error(rel + ": missing " + k);
  return {
    ...meta, section, slug: name.replace(/\.md$/, ""), key: rel.replace(/\.md$/, ""), raw, body: m[2],
    order: Number(meta.order || 99), aliases: list(meta.aliases), related: list(meta.related),
  };
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "images" ? [] : walk(p);
    return f.endsWith(".md") ? [p] : [];
  });
}

// ---------- small Markdown: headings, paragraphs, lists, tables, code blocks, tips, images,
// links, bold, italic, code. Text is escaped; shortcuts like Command-K become <kbd>.

const KEYS = /\b(?:Command|Control|Option|Shift)(?:-(?:Command|Control|Option|Shift|Return|Escape|Delete|Tab|Space|comma|period|[A-Z0-9]))+\b/g;
const dir = (p) => (preview ? p + "index.html" : p);

// a link written for the .md files (../writing/links.md, ../images/x.jpg) as seen from a page at /docs/<section>/<slug>/
function pageHref(href) {
  if (/^[a-z]+:/i.test(href) || href.startsWith("#")) return href;
  const [path, hash] = href.split("#");
  const m = path.match(/^\.\.\/([\w-]+)\/([\w-]+)\.md$/) || path.match(/^()([\w-]+)\.md$/);
  if (m) return "../../" + dir((m[1] || "SECTION") + "/" + m[2] + "/") + (hash ? "#" + hash : "");
  if (path.startsWith("../images/")) return "../" + path;
  return href;
}

function inline(s, section) {
  const keep = [];
  const hold = (html) => { keep.push(html); return "\u0000" + (keep.length - 1) + "\u0000"; };
  s = s.replace(/`([^`]+)`/g, (_, c) => hold("<code>" + esc(c) + "</code>"));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => hold('<img src="' + esc(pageHref(src)) + '" alt="' + esc(alt) + '" loading="lazy">'));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => "\u0001" + t + "\u0002" + hold(esc(pageHref(href).replace("SECTION", section))) + "\u0003");
  s = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  s = s.replace(KEYS, (k) => "<kbd>" + k + "</kbd>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(])[*_]([^*_\s][^*_]*)[*_](?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
  s = s.replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, (_, t, h) => '<a href="' + h + '">' + t + "</a>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]).replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

const anchor = (t) => t.toLowerCase().replace(/`/g, "").replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function render(md, section) {
  const html = [], toc = [];
  const lines = md.replace(/\r/g, "").split("\n");
  let i = 0;
  const para = [];
  const flush = () => {
    if (!para.length) return;
    const text = para.join(" ");
    const works = text.match(/^\*\*Works on:\*\*\s*(.*)$/);
    html.push(works
      ? '<div class="needs"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 8v5M9 5.2v.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span><strong>Works on:</strong> ' + inline(works[1], section) + "</span></div>"
      : /^!\[[^\]]*\]\([^)]+\)$/.test(text) ? '<figure class="pic">' + inline(text, section) + "</figure>"
      : "<p>" + inline(text, section) + "</p>");
    para.length = 0;
  };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush();
      const lang = l.slice(3).trim(), code = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      html.push('<div class="code"><button class="code-copy" type="button" aria-label="Copy code">Copy</button><pre><code' + (lang ? ' class="lang-' + esc(lang) + '"' : "") + ">" + esc(code.join("\n")) + "</code></pre></div>");
      continue;
    }
    if (!l.trim()) { flush(); i++; continue; }
    const h = l.match(/^(#{1,4}) (.+)$/);
    if (h) {
      flush();
      if (h[1].length > 1) {
        const id = anchor(h[2]), n = h[1].length;
        if (n === 2) toc.push({ id, text: h[2] });
        html.push(`<h${n} id="${id}">${inline(h[2], section)}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${n}>`);
      }
      i++;
      continue;
    }
    if (/^\|/.test(l)) {
      flush();
      const rows = [];
      for (; i < lines.length && /^\|/.test(lines[i]); i++) rows.push(lines[i]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      const [head, , ...body] = rows;
      html.push('<div class="table"><table><thead><tr>' + cells(head).map((c) => "<th>" + inline(c, section) + "</th>").join("") + "</tr></thead><tbody>" +
        body.map((r) => "<tr>" + cells(r).map((c) => "<td>" + inline(c, section) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>");
      continue;
    }
    if (/^>/.test(l)) {
      flush();
      const q = [];
      for (; i < lines.length && /^>/.test(lines[i]); i++) q.push(lines[i].replace(/^> ?/, ""));
      const text = q.join(" ");
      const tip = text.match(/^\*\*(Tip|Note|Important):\*\*\s*(.*)$/);
      html.push(tip ? '<aside class="tip"><b>' + tip[1] + "</b><p>" + inline(tip[2], section) + "</p></aside>" : "<blockquote><p>" + inline(text, section) + "</p></blockquote>");
      continue;
    }
    const li = l.match(/^(\s*)([-*]|\d+\.) (.*)$/);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]);
      const items = [];
      for (; i < lines.length; i++) {
        const m = lines[i].match(/^(\s*)([-*]|\d+\.) (.*)$/);
        if (m) items.push(m[3]);
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += " " + lines[i].trim();
        else break;
      }
      const tag = ordered ? "ol" : "ul";
      html.push(`<${tag}>` + items.map((t) => "<li>" + inline(t, section) + "</li>").join("") + `</${tag}>`);
      continue;
    }
    para.push(l.trim());
    i++;
  }
  flush();
  return { html: html.join("\n"), toc };
}

// ---------- page chrome

const ICON = {
  copy: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11 3.5V3a1 1 0 00-1-1H3a1 1 0 00-1 1v7a1 1 0 001 1h.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  mag: '<svg class="mag" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  md: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="3" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3.5 10.5v-5l2 2.5 2-2.5v5M11 5.5v5m-1.8-1.8L11 10.5l1.8-1.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  eye: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
  claude: '<svg viewBox="0 0 26 26" aria-hidden="true"><g stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M13 5v16M5 13h16M7.5 7.5l11 11M18.5 7.5l-11 11"/></g></svg>',
  gpt: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="8" cy="8" r="1.6" fill="#fff"/></svg>',
  agent: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5l3 3.5-3 3.5M8 12h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const SEC = {
  start: '<path d="M4 10l4 4 8-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  write: '<path d="M4 16l1-4 8-8 3 3-8 8zM12 5l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  capture: '<path d="M3 6V3h3M14 3h3v3M17 14v3h-3M6 17H3v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/>',
  publish: '<path d="M10 16V5m0 0L5.5 9.5M10 5l4.5 4.5M4 3h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  follow: '<path d="M4 4a12 12 0 0112 12M4 9a7 7 0 017 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="5" cy="15" r="1.6" fill="currentColor"/>',
  ai: '<path d="M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15.5 13.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor"/>',
  settings: '<circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  help: '<circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7.8 7.8a2.3 2.3 0 114 1.5c-.9.6-1.8 1.1-1.8 2.3M10 14.3v.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  ref: '<rect x="4" y="3" width="12" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 7h6M7 10h6M7 13h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
};
const secIcon = (k) => `<i><svg viewBox="0 0 20 20" aria-hidden="true">${SEC[k]}</svg></i>`;
// Same agent icons as the landing page's Copy prompt.
const PILE = `<span class="pile" aria-hidden="true">
<svg viewBox="0 0 26 26"><title>Claude Code</title><circle cx="13" cy="13" r="13" fill="#D97757"/><g stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M13 6v14M6 13h14M8 8l10 10M18 8L8 18"/></g></svg>
<svg viewBox="0 0 26 26"><title>Codex</title><circle cx="13" cy="13" r="13" fill="#0d0f17"/><path d="M8 9.5l3.5 3.5L8 16.5M13.5 17h5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
<svg viewBox="0 0 26 26"><title>Cursor</title><circle cx="13" cy="13" r="13" fill="#26262b"/><path d="M13 6.5l6 3.4v6.2l-6 3.4-6-3.4V9.9zM7 9.9l6 3.4 6-3.4M13 13.3v6.2" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
<svg viewBox="0 0 26 26"><title>Gemini CLI</title><defs><linearGradient id="gm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f8cff"/><stop offset="1" stop-color="#a66bff"/></linearGradient></defs><circle cx="13" cy="13" r="12.5" fill="#fff" stroke="#d9deec"/><path d="M13 5c.6 4.3 3.7 7.4 8 8-4.3.6-7.4 3.7-8 8-.6-4.3-3.7-7.4-8-8 4.3-.6 7.4-3.7 8-8z" fill="url(#gm)"/></svg>
</span>`;

const css = readFileSync(join(root, "blog-src", "blog.css"), "utf8") + "\n" + readFileSync(join(here, "docs.css"), "utf8");
const js = readFileSync(join(root, "blog-src", "blog.js"), "utf8") + "\n" + readFileSync(join(here, "docs.js"), "utf8");

function head({ title, description, url, r, md }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${SITE}/assets/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${SITE}${url}">
${md ? `<link rel="alternate" type="text/markdown" title="This page as Markdown" href="${md}">\n` : ""}<link rel="alternate" type="text/plain" title="NotchPress docs for AI agents" href="${SITE}/llms.txt">
<link rel="icon" type="image/svg+xml" href="${r}assets/icon.svg">
<link rel="icon" type="image/png" href="${r}assets/favicon-64.png">
<link rel="apple-touch-icon" href="${r}assets/apple-touch-icon.png">
<style>
${css}</style>
</head>
<body data-root="${r}" data-search="${r}docs/search.json" data-preview="${preview ? 1 : ""}">
`;
}

function nav(r) {
  return `  <svg class="dashes" aria-hidden="true"></svg>
  <div class="notch" aria-hidden="true"></div>
  <nav class="nav" aria-label="Main">
    <a class="brand" href="${r}${dir("")}"><img src="${r}assets/icon-256.png" alt="" width="30" height="30">NotchPress</a>
    <ul>
      <li class="opt"><a href="${r}${dir("")}#features">Features</a></li>
      <li class="opt"><a href="${r}${dir("")}#install">Install</a></li>
      <li><a href="${r}${dir("docs/")}" class="cur" aria-current="page">Help</a></li>
      <li><a href="${r}${dir("blog/")}">Blog</a></li>
      <li class="opt"><a href="https://github.com/dhanson-wp/notchpress">GitHub</a></li>
    </ul>
  </nav>
`;
}

function searchBox(small) {
  return `<div class="search${small ? " sm" : ""}" role="search">${ICON.mag}<input type="search" placeholder="${small ? "Search Help" : "Search Help, like “schedule a post”"}" aria-label="Search Help" autocomplete="off" spellcheck="false"><kbd>/</kbd><div class="results" hidden></div></div>`;
}

function foot(r) {
  return `<footer class="band" style="padding-block:28px">
  <div class="wrap">
    <span>Made by <a href="https://derekhanson.blog">Derek Hanson</a>. Not affiliated with Apple or the WordPress Foundation.</span>
    <ul>
      <li><a href="${r}${dir("docs/")}">Help</a></li>
      <li><a href="${r}llms.txt">llms.txt</a></li>
      <li><a href="${r}${dir("blog/")}">Blog</a></li>
      <li><a href="https://github.com/dhanson-wp/notchpress/blob/main/CHANGELOG.md">Changelog</a></li>
      <li><a href="https://github.com/dhanson-wp/notchpress/issues">Report a bug</a></li>
    </ul>
    ${SPACEFAST_CREDIT}
  </div>
</footer>
<script>
${js}</script>
</body>
</html>
`;
}

// ---------- build

const src = await source();
const pages = walk(src.dir).map((f) => parse(f, src.dir));
const sections = SECTIONS.map((s) => ({ ...s, pages: pages.filter((p) => p.section === s.id).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)) }))
  .filter((s) => s.pages.length);
const unknown = pages.filter((p) => !SECTIONS.some((s) => s.id === p.section));
if (unknown.length) throw new Error("pages in unknown sections: " + unknown.map((p) => p.key).join(", "));
const ordered = sections.flatMap((s) => s.pages);
const byKey = Object.fromEntries(pages.map((p) => [p.key, p]));
const version = src.version || pages.map((p) => p.verified).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop() || "";
const checked = new Date().toISOString().slice(0, 10);
const url = (p) => `/docs/${p.section}/${p.slug}/`;
const mdUrl = (p) => `${SITE}/docs/${p.section}/${p.slug}.md`;
const pagePrompt = (p) => `I'm using NotchPress, a Mac app for posting to WordPress from the MacBook notch. Read ${mdUrl(p)} (and ${SITE}/llms.txt if you need more), then help me with this:\n`;
const HOME_PROMPT = `I use NotchPress, a Mac app for posting to WordPress from the MacBook notch. Its docs are at ${SITE}/llms.txt (each page there is plain Markdown).\n\nRead the pages that fit my question, then help me with this:\n[describe what you want to do, or what went wrong]\n\nUse the menu names and shortcuts exactly as the docs give them, and link the page you used.`;

const docsOut = join(out, "docs");
rmSync(docsOut, { recursive: true, force: true });
mkdirSync(docsOut, { recursive: true });
if (existsSync(join(src.dir, "images"))) cpSync(join(src.dir, "images"), join(docsOut, "images"), { recursive: true });

// a page's Markdown with links made absolute (for llms-full.txt)
const absolute = (p, md) => md.replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (_, href) => {
  const u = new URL(href, `${SITE}/docs/${p.section}/${p.slug}.md`);
  return "](" + u.href + ")";
});

for (const [i, p] of ordered.entries()) {
  const r = "../../../";
  const { html, toc } = render(p.body.trim().replace(/^# .+\n+/, "").replace(new RegExp("^" + p.summary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\n"), ""), p.section);
  const sec = sections.find((s) => s.id === p.section);
  const prev = ordered[i - 1], next = ordered[i + 1];
  const rel = (q) => "../../" + dir(q.section + "/" + q.slug + "/");
  const related = p.related.map((k) => byKey[k]).filter(Boolean);
  const side = sections.map((s) => `<h4>${esc(s.title)}</h4><ul>` + s.pages.map((q) => `<li><a href="${rel(q)}"${q === p ? ' class="on" aria-current="page"' : ""}>${esc(q.title)}</a></li>`).join("") + "</ul>").join("");
  const twin = `../${p.slug}.md`;
  const page = head({ title: `${p.title} · NotchPress Help`, description: p.summary, url: url(p), r, md: twin }) + `<header class="hero band slim">
${nav(r)}  <div class="bar">
    <p class="crumbs"><a href="../../${dir("")}">Help</a> &nbsp;/&nbsp; <a href="../../${dir("")}#${sec.id}">${esc(sec.title)}</a></p>
    ${searchBox(true)}
  </div>
</header>
<main class="docs">
  <nav class="side" aria-label="Help pages">${side}</nav>
  <article class="art">
    <p class="eyebrow">${esc(sec.title)}</p>
    <h1>${esc(p.title)}</h1>
    <p class="lede">${inline(p.summary, p.section)}</p>
    <div class="metarow">
      <p class="facts">${p.since ? `<span class="vchip">Since ${esc(p.since)}</span>` : ""}${p.verified ? `<span class="vchip ok">Checked with ${esc(p.verified)}</span>` : ""}</p>
      <div class="split">
        <button type="button" data-copy="page-md">${ICON.copy}<span class="lbl">Copy page</span></button>
        <button type="button" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="More ways to use this page">${ICON.chev}</button>
        <div class="menu" role="menu">
          <a href="#" role="menuitem" data-copy="page-md"><i>${ICON.md}</i><b>Copy as Markdown</b><small>Paste this page into any chat or note</small></a>
          <a href="${twin}" role="menuitem"><i>${ICON.eye}</i><b>View as Markdown</b><small>/docs/${p.section}/${p.slug}.md</small></a>
          <hr>
          <a href="https://claude.ai/new?q=${encodeURIComponent(pagePrompt(p))}" target="_blank" rel="noopener" role="menuitem"><i class="brand-c">${ICON.claude}</i><b>Open in Claude</b><small>Ask questions about this page</small></a>
          <a href="https://chatgpt.com/?q=${encodeURIComponent(pagePrompt(p))}" target="_blank" rel="noopener" role="menuitem"><i class="brand-g">${ICON.gpt}</i><b>Open in ChatGPT</b><small>Ask questions about this page</small></a>
          <hr>
          <a href="#" role="menuitem" data-copy="page-prompt"><i>${ICON.agent}</i><b>Copy prompt for your agent</b><small>Points Claude Code, Codex or Cursor at this page and llms.txt</small></a>
        </div>
      </div>
    </div>
    <div class="prose">
${html}
    </div>
${related.length ? `    <div class="related">
      <h3>Related</h3>
      <ul>${related.map((q) => `<li><a href="${rel(q)}">${esc(q.title)}<small>${inline(q.summary.split(/(?<=\.)\s/)[0], q.section).replace(/<a [^>]*>|<\/a>/g, "")}</small></a></li>`).join("")}</ul>
    </div>\n` : ""}    <div class="stuck">
      <div class="prompt">
        <div class="prompt-top">
          <h3>${PILE}Still stuck? Ask your agent</h3>
          <button class="copy" type="button" data-copy="page-prompt">${ICON.copy}<span class="lbl">Copy prompt</span></button>
        </div>
        <pre id="page-prompt">${esc(pagePrompt(p))}<em>[your question]</em></pre>
      </div>
    </div>
    <p class="feedback">Something wrong or missing? <a href="https://github.com/dhanson-wp/notchpress/edit/main/docs/help/${p.key}.md">Suggest a fix</a> or <a href="https://github.com/dhanson-wp/notchpress/issues">report a bug</a>.</p>
    <nav class="pager" aria-label="More pages" style="max-width:none;margin-top:28px">
      ${prev ? `<a class="prev" href="${rel(prev)}"><small>Previous</small>${esc(prev.title)}</a>` : "<span></span>"}
      ${next ? `<a class="next" href="${rel(next)}"><small>Next</small>${esc(next.title)}</a>` : ""}
    </nav>
  </article>
  <aside class="rail">
${toc.length ? `    <h4>On this page</h4>
    <ul>${toc.map((t) => `<li><a href="#${t.id}">${inline(t.text, p.section)}</a></li>`).join("")}</ul>\n` : ""}    <div class="agents">
      <h4>For AI agents</h4>
      <p>This page as plain Markdown, at an address that won't change.</p>
      <a href="${twin}"><span>This page</span><code>${p.slug}.md</code></a>
      <a href="${r}llms.txt"><span>Every page</span><code>llms.txt</code></a>
      <a href="${r}llms-full.txt"><span>All in one</span><code>llms-full.txt</code></a>
    </div>
  </aside>
</main>
<pre id="page-md" hidden>${esc(p.raw)}</pre>
` + foot(r);
  mkdirSync(join(docsOut, p.section, p.slug), { recursive: true });
  writeFileSync(join(docsOut, p.section, p.slug, "index.html"), page);
  writeFileSync(join(docsOut, p.section, p.slug + ".md"), p.raw);
}

// ---------- Help home

{
  const r = "../";
  const start = sections.find((s) => s.id === "start");
  const card = (s) => {
    const links = s.pages.slice(0, 5).map((q) => `<li><a href="${dir(q.section + "/" + q.slug + "/")}">${esc(q.title)}</a></li>`).join("");
    const more = s.pages.length > 5 ? `<a class="more" href="${dir(s.pages[5].section + "/" + s.pages[5].slug + "/")}">${s.pages.length - 5} more ${s.pages.length - 5 === 1 ? "page" : "pages"}</a>` : "";
    return `<section class="card" id="${s.id}"><h3>${secIcon(s.icon)}${esc(s.title)}</h3><ul>${links}</ul>${more}</section>`;
  };
  const first = start ? `<section class="card first" id="start"><h3>${secIcon("start")}Get started<span class="time">5 min</span></h3>
        <ol>${start.pages.slice(0, 4).map((q) => `<li><a href="${dir("start/" + q.slug + "/")}">${esc(q.title)}</a></li>`).join("")}</ol>
        ${start.pages.length > 4 ? `<p class="more">${start.pages.slice(4).map((q) => `<a href="${dir("start/" + q.slug + "/")}">${esc(q.title)}</a>`).join(" · ")}</p>` : ""}</section>` : "";
  const total = pages.length;
  const home = head({ title: "NotchPress Help", description: "How to install and use NotchPress, one task per page. Readable by people and by AI agents.", url: "/docs/", r, md: null }) + `<header class="hero band help">
${nav(r)}  <div class="wrap">
    <div class="hero-text">
      <h1>NotchPress Help</h1>
      <p class="lede">Everything NotchPress does, one task per page. Written for you, and readable by your AI agent.</p>
      ${searchBox(false)}
      <div class="btns hero-btns">
        ${start ? `<a class="btn primary sm" href="${dir("start/" + start.pages[0].slug + "/")}">Start here: install to first post</a>` : ""}
        <a class="btn ghost sm agent" href="#agents">${PILE}<span>Ask your AI agent</span></a>
      </div>
    </div>
  </div>
</header>
<main>
<section class="band" style="padding-top:clamp(36px,4.5vw,56px)">
  <div class="wrap">
    <div class="grid">
      ${first}
      ${sections.filter((s) => s.id !== "start").map(card).join("\n      ")}
    </div>
  </div>
</section>
<section class="band" id="agents" style="padding-top:0">
  <div class="wrap">
    <div class="sec-h"><h2>Ask your AI agent</h2><p>Every page is also plain Markdown, so agents read what you read.</p></div>
    <div class="two">
      <div class="prompt">
        <div class="prompt-top">
          <h3>${PILE}Paste this into your agent</h3>
          <button class="copy" type="button" data-copy="home-prompt">${ICON.copy}<span class="lbl">Copy prompt</span></button>
        </div>
        <pre id="home-prompt">${esc(HOME_PROMPT).replace("[describe what you want to do, or what went wrong]", "<em>[describe what you want to do, or what went wrong]</em>")}</pre>
        <p class="small">Works with Claude, ChatGPT, Codex, Cursor, Gemini CLI or any agent that can read a web page. Already <a href="${dir("ai/mcp/")}">connected NotchPress to your agent</a>? Just ask it.</p>
      </div>
      <div class="machine">
        <h3>For agents and tools</h3>
        <p>Addresses that stay the same from release to release.</p>
        <dl>
          <dt><code>/llms.txt</code></dt><dd>A map of every page, with a line on each</dd>
          <dt><code>/llms-full.txt</code></dt><dd>All ${total} pages in one file</dd>
          <dt><code>page.md</code></dt><dd>Swap the ending <b>/</b> of any page's address for <b>.md</b> to get its Markdown</dd>
        </dl>
        <p class="docver">${version ? `These docs match NotchPress ${esc(version)}.` : ""}</p>
      </div>
    </div>
  </div>
</section>
</main>
` + foot(r);
  writeFileSync(join(docsOut, "index.html"), home);
}

// ---------- search index, llms.txt, llms-full.txt

const plain = (md) => md.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[`*_>#|]/g, " ").replace(/\s+/g, " ").trim();
writeFileSync(join(docsOut, "search.json"), JSON.stringify(ordered.map((p) => ({
  t: p.title, s: p.summary.replace(/[`*]/g, ""), u: `${p.section}/${p.slug}/`, c: sections.find((s) => s.id === p.section).title,
  a: p.aliases, h: [...p.body.matchAll(/^## (.+)$/gm)].map((m) => ({ t: m[1].replace(/`/g, ""), id: anchor(m[1]) })),
  b: plain(p.body.replace(/^# .+$/m, "")).slice(0, 1800),
}))));

const llms = [`# NotchPress`, ``,
  `> NotchPress is a free, open source macOS app (macOS 14 or later) for drafting and publishing posts to any WordPress site from the MacBook notch. It supports every post format, scheduling, media uploads, Jetpack Social and newsletter options (WordPress.com and Jetpack sites only), following blogs, and AI apps through its built-in MCP server. Nothing an AI writes is published until the person clicks Publish.`, ``,
  `${version ? `These docs match NotchPress ${version} (built ${checked}). ` : ""}Every link below is a plain Markdown page. All pages in one file: ${SITE}/llms-full.txt. When you help someone, use menu names and shortcuts exactly as the docs write them, and link the page you used. Source code and issues: https://github.com/${REPO}`, ``,
  ...sections.flatMap((s) => [`## ${s.id === "reference" ? "Optional" : s.title}`, ``, ...s.pages.map((p) => `- [${p.title}](${mdUrl(p)}): ${p.summary}`), ``]),
].join("\n");
writeFileSync(join(out, "llms.txt"), llms);
writeFileSync(join(out, "llms-full.txt"), [`# NotchPress Help`, ``, `> The complete NotchPress user docs${version ? ` for version ${version}` : ""}, one page after another. Index: ${SITE}/llms.txt`, ``,
  ...ordered.map((p) => `---\n\nSource: ${SITE}${url(p)}\n\n` + absolute(p, p.body.trim()) + "\n")].join("\n"));

console.log(`docs: ${pages.length} pages in ${sections.length} sections from ${src.ref}${version ? ` (NotchPress ${version})` : ""} -> ${relative(process.cwd(), docsOut) || "."}`);
