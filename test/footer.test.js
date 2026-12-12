import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("landing page footer carries the same Spacefast credit as the blog and docs", () => {
  const credit = read("blog-src/spacefast-credit.html").trim();
  assert.ok(read("index.html").includes(credit), "index.html footer credit is out of step with blog-src/spacefast-credit.html");
  assert.match(credit, /href="https:\/\/spacefast\.com\/"/);
});

test("blog and docs builders put the credit in their footers", () => {
  for (const f of ["blog-src/build.mjs", "docs-src/build.mjs"]) {
    assert.match(read(f), /\$\{SPACEFAST_CREDIT\}\n  <\/div>\n<\/footer>/, f);
  }
});
