import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { newDocument, source } from "./dom.mjs";

const renderMarkdown = vm.runInNewContext(`${source("markdown.js")};renderMarkdown`, { document: newDocument() });
const html = (text, concept) => renderMarkdown(text, () => {}, concept).html;
const clicks = (text, concept) => {
  const opened = [];
  for (const b of renderMarkdown(text, (id) => opened.push(id), concept).all("button")) b.on.click();
  return opened;
};

test("a blank line does not restart a numbered list", () => {
  assert.equal(html("1. a\n\n2. b\n\nend"), "<ol><li>a</li><li>b</li></ol><p>end</p>");
});

test("a list goes on with its number after a block", () => {
  assert.equal(html("1. a\n```\nx\n```\n2. b"), "<ol><li>a</li></ol><pre>x</pre><ol start=2><li>b</li></ol>");
});

test("lists nest by indentation and keep their kind", () => {
  assert.equal(html("1. a\n   - x\n     more\n   - y\n2. b"), "<ol><li>a<ul><li>x more</li><li>y</li></ul></li><li>b</li></ol>");
  assert.equal(html("- a\n    - x\n  - y\n- b"), "<ul><li>a<ul><li>x</li></ul><ul><li>y</li></ul></li><li>b</li></ul>");
  assert.equal(html("- a\n1. b"), "<ul><li>a</li></ul><ol><li>b</li></ol>");
});

test("a link in a table may escape its bar", () => {
  assert.deepEqual(clicks("| a |\n|---|\n| [[x/y\\|Name]] |"), ["x/y"]);
});

test("a relative link opens the concept it leads to", () => {
  const links = ["a/two", "b/three", "a/one/part"];
  const text = "[2](two.md) [3](../b/three.md#part) [p](part.md) [no](gone.md) [web](https://example.com/two.md)";
  assert.deepEqual(clicks(text, { id: "a/one", links }), ["a/two", "b/three", "a/one/part"]);
  assert.deepEqual(clicks("[x](two/index.md) [[a/two#s|2]]", { id: "a/one", links }), ["a/two", "a/two"]);
});

test("bold and inline code", () => {
  assert.equal(html("a **bold** and `code **raw**`"), "<p>a <strong>bold</strong> and <code>code **raw**</code></p>");
  assert.equal(html("**with `x`**"), "<p><strong>with <code>x</code></strong></p>");
});

test("headings shift by one level and cap at h6", () => {
  assert.equal(html("# One\n## Two\n##### Five\n###### Six"), "<h2>One</h2><h3>Two</h3><h6>Five</h6><h6>Six</h6>");
});

test("quotes join consecutive lines", () => {
  assert.equal(html("> first\n> second\n\nplain"), "<blockquote>first second</blockquote><p>plain</p>");
});

test("fenced code blocks, closed and unclosed", () => {
  assert.equal(html("```js\nconst a = **1**;\n```\nafter"), "<pre>const a = **1**;</pre><p>after</p>");
  assert.equal(html("```\nline 1\nline 2"), "<pre>line 1\nline 2</pre>");
});

test("table headers and body cells", () => {
  const md = "| Name | Role |\n|---|---|\n| Alice | **Lead** |\n| Bob | Dev |";
  assert.equal(
    html(md),
    "<div class=table><table><tr><th>Name</th><th>Role</th></tr><tr><td>Alice</td><td><strong>Lead</strong></td></tr><tr><td>Bob</td><td>Dev</td></tr></table></div>",
  );
});

test("external and unknown links render as span.outside with title", () => {
  const out = renderMarkdown("[Site](https://example.com/a) and [Missing](gone.md)", () => {}, { id: "a/one", links: [] });
  assert.equal(out.all("button").length, 0);
  const spans = out.querySelectorAll("span.outside");
  assert.equal(spans.length, 2);
  assert.equal(spans[0].textContent, "Site");
  assert.equal(spans[0].title, "https://example.com/a");
  assert.equal(spans[1].textContent, "Missing");
  assert.equal(spans[1].title, "gone.md");
});

test("HTML in text stays plain text", () => {
  const out = renderMarkdown("<script>alert(1)</script> and <b>hi</b>", () => {});
  assert.equal(out.all("script").length, 0);
  assert.equal(out.all("b").length, 0);
  assert.equal(out.textContent, "<script>alert(1)</script> and <b>hi</b>");
});

test("unclosed delimiters take linear time", () => {
  for (const unit of ["[", "[[", "[[a", "[a](", "**", "`a"]) {
    const start = performance.now();
    html(unit.repeat(65536 / unit.length));
    const ms = performance.now() - start;
    assert.ok(ms < 1000, `${unit}: ${Math.round(ms)} ms`);
  }
});

test("a bracket that opens nothing leaves the next link alone", () => {
  assert.equal(html("[ [[a|]] [[b|B]] [c", {}), "<p>[ [[a|]] <button class=link>B</button> [c</p>");
});
