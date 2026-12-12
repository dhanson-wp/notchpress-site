// Builds Help from a small fixture and checks what people and agents get.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = mkdtempSync(join(tmpdir(), "np-docs-test-"));
execFileSync("node", [join(root, "docs-src/build.mjs"), "--from", join(root, "test/fixtures/help"), "--out", out]);
const read = (p) => readFileSync(join(out, p), "utf8");

test("every page has an HTML page and a Markdown twin", () => {
  for (const p of ["start/install", "writing/links"]) {
    assert.ok(existsSync(join(out, "docs", p, "index.html")), p + " html");
    assert.match(read(`docs/${p}.md`), /^---\ntitle: /);
  }
  assert.ok(existsSync(join(out, "docs/index.html")));
  assert.ok(existsSync(join(out, "docs/images/published.jpg")));
});

test("pages link to their twin and rewrite links between pages", () => {
  const html = read("docs/start/install/index.html");
  assert.match(html, /<link rel="alternate" type="text\/markdown"[^>]*href="\.\.\/install\.md"/);
  assert.match(html, /href="\.\.\/\.\.\/writing\/links\/#add-a-link"/);
  assert.match(html, /src="\.\.\/\.\.\/images\/published\.jpg" alt="The notch showing Published"/);
  assert.match(html, /<kbd>Control-Option-N<\/kbd>/);
  assert.match(html, /<aside class="tip">/);
  assert.match(html, /<table>/);
  assert.match(html, /xattr -dr com\.apple\.quarantine/);
  assert.doesNotMatch(html, /<p>Download the \.dmg and drag NotchPress to Applications\.<\/p>/, "summary isn't repeated under the title");
});

test("code isn't treated as a link", () => {
  assert.match(read("docs/writing/links/index.html"), /<code>\[words\]\(address\)<\/code>/);
});

test("llms.txt follows llmstxt.org and points at the Markdown", () => {
  const llms = read("llms.txt");
  assert.match(llms, /^# NotchPress\n\n> /);
  assert.match(llms, /## Get started\n\n- \[Install NotchPress\]\(https:\/\/notchpress\.space\.fast\/docs\/start\/install\.md\): Download/);
  assert.match(llms, /These docs match NotchPress 0\.6\.1/);
});

test("llms-full.txt has every page with absolute links", () => {
  const full = read("llms-full.txt");
  assert.match(full, /Source: https:\/\/notchpress\.space\.fast\/docs\/start\/install\//);
  assert.match(full, /\]\(https:\/\/notchpress\.space\.fast\/docs\/writing\/links\.md#add-a-link\)/);
  assert.match(full, /\]\(https:\/\/notchpress\.space\.fast\/docs\/images\/published\.jpg\)/);
});

test("search index has titles, aliases and headings", () => {
  const idx = JSON.parse(read("docs/search.json"));
  const links = idx.find((p) => p.u === "writing/links/");
  assert.deepEqual(links.a, ["hyperlink"]);
  assert.deepEqual(links.h, [{ t: "Add a link", id: "add-a-link" }]);
});
