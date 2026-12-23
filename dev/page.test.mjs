// Tests of the page's scripts on a small imitation of the DOM: node --test dev/page.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = (name) => readFileSync(new URL(`../plugin/page/${name}`, import.meta.url), "utf8");

class El {
  constructor(name) {
    Object.assign(this, { name, children: [], attributes: {}, on: {}, dataset: {}, style: {}, value: "", hidden: false, parentNode: null });
  }
  append(...items) {
    for (const item of items) {
      if (item instanceof El && item.name === "#fragment") this.append(...item.children);
      else {
        if (item instanceof El) item.parentNode = this;
        this.children.push(item);
      }
    }
  }
  replaceChildren(...items) {
    this.children = [];
    this.append(...items);
  }
  setAttribute(key, value) {
    this.attributes[key] = String(value);
  }
  addEventListener(type, act) {
    this.on[type] = act;
  }
  focus() {}
  set textContent(text) {
    this.children = [text];
  }
  get textContent() {
    return this.children.map((c) => (c instanceof El ? c.textContent : c)).join("");
  }
  get html() {
    const inner = this.children.map((c) => (c instanceof El ? c.html : c)).join("");
    const attributes = Object.entries(this.attributes).map(([k, v]) => ` ${k}=${v}`).join("");
    return this.name === "#fragment" ? inner : `<${this.name}${attributes}>${inner}</${this.name}>`;
  }
  all(name) {
    return this.children.flatMap((c) => (c instanceof El ? [...(c.name === name ? [c] : []), ...c.all(name)] : []));
  }
}

const newDocument = () => {
  const byId = {};
  return {
    on: {},
    activeElement: null,
    getElementById: (id) => (byId[id] ??= new El(id)),
    createElement: (name) => new El(name),
    createElementNS: (_, name) => new El(name),
    createDocumentFragment: () => new El("#fragment"),
    querySelectorAll: () => [],
    addEventListener(type, act) {
      this.on[type] = act;
    },
  };
};

// Markdown.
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

// Page.
const settle = () => new Promise((resolve) => setImmediate(resolve));

function openPage() {
  const calls = []; // {tool, args, resolve, reject}
  const timers = [];
  const document = newDocument();
  vm.runInNewContext(source("app.js"), {
    document,
    atlas: { call: (tool, args) => new Promise((resolve, reject) => calls.push({ tool, args, resolve, reject })) },
    createGraph: () => ({ show() {}, select() {}, look: () => ({ slot: 1, shape: "" }) }),
    renderMarkdown: () => new El("#fragment"),
    setTimeout: (act) => timers.push(act),
    clearTimeout: (id) => (timers[id - 1] = null),
  });
  const $ = document.getElementById;
  return {
    $,
    document,
    calls,
    // Runs every timer now, however long it had to wait.
    async elapse() {
      for (const act of timers.splice(0, timers.length, ...timers.map(() => null))) act?.();
      await settle();
    },
    async answer(i, value) {
      calls[i].resolve(value);
      await settle();
    },
    search(query) {
      $("query").value = query;
      $("query").on.keydown({ key: "Enter" });
    },
  };
}

test("a call dropped before the notice never shows it", async () => {
  const page = openPage();
  page.search("a");
  page.$("query").on.keydown({ key: "Escape" });
  await page.elapse();
  await page.answer(0, { results: [] });
  assert.equal(page.$("notice").hidden, true);
  assert.equal(page.$("results").hidden, true);
});

test("a call that lasts shows the notice until its answer", async () => {
  const page = openPage();
  page.search("a");
  await page.elapse();
  assert.equal(page.$("notice").hidden, false);
  await page.answer(0, { results: [] });
  assert.equal(page.$("notice").hidden, true);
});

test("one call at a time, then only the last asked meanwhile", async () => {
  const page = openPage();
  for (const query of ["a", "b", "c"]) page.search(query);
  assert.equal(page.calls.length, 1);
  await page.answer(0, { results: [{ id: "old", title: "old" }] });
  assert.deepEqual(page.calls.map((c) => c.args.query), ["a", "c"]);
  assert.equal(page.$("results").children.length, 0);
  await page.answer(1, { results: [{ id: "new", title: "new" }] });
  assert.match(page.$("results").textContent, /^newnew$/);
  assert.equal(page.calls.length, 2);
});

test("a failed call can be run again", async () => {
  const page = openPage();
  page.search("a");
  page.calls[0].reject(new Error("busy"));
  await settle();
  assert.equal(page.$("retry").hidden, false);
  assert.match(page.$("notice-text").textContent, /busy/);
  page.$("retry").on.click();
  assert.equal(page.calls.length, 2);
  await page.answer(1, { results: [] });
  assert.equal(page.$("notice").hidden, true);
});
