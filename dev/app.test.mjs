import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { El, newDocument, source } from "./dom.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));

function openPage() {
  const calls = []; // {tool, args, resolve, reject}
  const timers = [];
  const depthButtons = [1, 2, 3].map((d) => {
    const b = new El("button");
    b.dataset.depth = String(d);
    b.setAttribute("data-depth", d);
    return b;
  });
  const document = newDocument({ "[data-depth]": depthButtons });
  for (const b of depthButtons) b.doc = document;

  const shown = [];
  const selected = [];
  const hiddenTypes = [];
  const markdownCalls = [];
  let callbacks = null;

  vm.runInNewContext(source("app.js"), {
    document,
    atlas: { call: (tool, args) => new Promise((resolve, reject) => calls.push({ tool, args, resolve, reject })) },
    createGraph: (_, cb) => {
      callbacks = cb;
      return {
        show: (a) => shown.push(a),
        select: (id) => selected.push(id),
        hideTypes: (set) => hiddenTypes.push(new Set(set)),
        fit() {},
        look: () => ({ slot: 1, shape: "" }),
      };
    },
    renderMarkdown: (text, onLink, concept) => {
      markdownCalls.push({ text, onLink, concept });
      const frag = new El("#fragment", document);
      frag.append(text);
      return frag;
    },
    setTimeout: (act) => timers.push(act),
    clearTimeout: (id) => (timers[id - 1] = null),
  });
  const $ = document.getElementById;

  const page = {
    $,
    document,
    calls,
    depthButtons,
    shown,
    selected,
    hiddenTypes,
    markdownCalls,
    callbacks,
    lastArgs: () => structuredClone(calls.at(-1).args),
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
    async addSeedBySearch(id, title = id) {
      const findIndex = calls.length;
      page.search(id);
      await page.answer(findIndex, { results: [{ id, title }] });
      $("results").querySelector("button").on.click();
    },
  };
  return page;
}

const keyEvent = (key) => {
  let prevented = false;
  return { key, get prevented() { return prevented; }, preventDefault() { prevented = true; } };
};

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

test("add, duplicate, and remove seed", async () => {
  const page = openPage();
  await page.addSeedBySearch("a", "Alpha");
  assert.equal(page.$("seeds").children.length, 1);
  assert.equal(page.calls.at(-1).tool, "subgraph");
  assert.deepEqual(page.lastArgs(), { seeds: ["a"], depth: 1, expand: [] });
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  // Adding the same seed again does not send another subgraph call.
  const beforeDup = page.calls.length;
  await page.addSeedBySearch("a", "Alpha");
  assert.equal(page.$("seeds").children.length, 1);
  assert.equal(page.calls.length, beforeDup + 1); // only find, no subgraph

  await page.addSeedBySearch("b", "Beta");
  assert.equal(page.$("seeds").children.length, 2);
  assert.deepEqual(page.lastArgs(), { seeds: ["a", "b"], depth: 1, expand: [] });
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }, { id: "b", title: "Beta", type: "T" }], edges: [], groups: 2 });

  // Click the remove button on the first seed.
  page.$("seeds").children[0].all("button")[1].on.click();
  assert.equal(page.$("seeds").children.length, 1);
  assert.deepEqual(page.lastArgs(), { seeds: ["b"], depth: 1, expand: [] });
});

test("removing the last seed clears the graph, resets expand and ignores a late answer", async () => {
  const page = openPage();
  await page.addSeedBySearch("a", "Alpha");
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  // Start a subgraph call with an expanded hub, then remove the last seed before it answers.
  page.callbacks.onToggle({ id: "h" });
  const lateIndex = page.calls.length - 1;
  assert.deepEqual(structuredClone(page.calls[lateIndex].args.expand), ["h"]);

  page.$("seeds").children[0].all("button")[1].on.click();
  assert.equal(page.$("empty").hidden, false);
  assert.equal(page.$("legend").hidden, true);
  assert.equal(page.$("fit").hidden, true);
  assert.deepEqual(structuredClone(page.shown.at(-1)), { nodes: [], edges: [], groups: 0 });

  const shownCount = page.shown.length;
  await page.answer(lateIndex, { nodes: [{ id: "a", title: "Alpha", type: "T" }, { id: "h", title: "Hub", type: "T" }], edges: [], groups: 1 });
  assert.equal(page.shown.length, shownCount);
  assert.equal(page.$("empty").hidden, false);

  // Adding a new seed starts with expand cleared.
  await page.addSeedBySearch("b", "Beta");
  assert.deepEqual(page.lastArgs(), { seeds: ["b"], depth: 1, expand: [] });
});

test("depth buttons update aria-pressed and args sent", async () => {
  const page = openPage();
  assert.deepEqual(page.depthButtons.map((b) => b.getAttribute("aria-pressed")), ["true", "false", "false"]);

  await page.addSeedBySearch("a", "Alpha");
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  page.depthButtons[1].on.click();
  assert.deepEqual(page.depthButtons.map((b) => b.getAttribute("aria-pressed")), ["false", "true", "false"]);
  assert.deepEqual(page.lastArgs(), { seeds: ["a"], depth: 2, expand: [] });
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  page.depthButtons[2].on.click();
  assert.deepEqual(page.depthButtons.map((b) => b.getAttribute("aria-pressed")), ["false", "false", "true"]);
  assert.deepEqual(page.lastArgs(), { seeds: ["a"], depth: 3, expand: [] });
});

test("hub toggle expands and collapses through onToggle", async () => {
  const page = openPage();
  await page.addSeedBySearch("a", "Alpha");
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  page.callbacks.onToggle({ id: "h" });
  assert.deepEqual(page.lastArgs(), { seeds: ["a"], depth: 1, expand: ["h"] });
  await page.answer(page.calls.length - 1, { nodes: [{ id: "a", title: "Alpha", type: "T" }], edges: [], groups: 1 });

  page.callbacks.onToggle({ id: "h" });
  assert.deepEqual(page.lastArgs(), { seeds: ["a"], depth: 1, expand: [] });
});

test("type filter via legend calls hideTypes", async () => {
  const page = openPage();
  await page.addSeedBySearch("a", "Alpha");
  await page.answer(page.calls.length - 1, {
    nodes: [
      { id: "a", title: "Alpha", type: "Service" },
      { id: "b", title: "Beta", type: "Concept" },
    ],
    edges: [],
    groups: 1,
  });

  // Legend sorts types alphabetically: Concept, Service.
  const boxes = page.$("legend").all("input");
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].checked, true);

  boxes[0].checked = false;
  boxes[0].on.change();
  assert.deepEqual([...page.hiddenTypes.at(-1)], ["Concept"]);

  boxes[0].checked = true;
  boxes[0].on.change();
  assert.deepEqual([...page.hiddenTypes.at(-1)], []);
});

test("truncated answer shows cut notice", async () => {
  const page = openPage();
  await page.addSeedBySearch("a", "Alpha");
  await page.answer(page.calls.length - 1, {
    nodes: [{ id: "a", title: "Alpha", type: "T" }, { id: "b", title: "Beta", type: "T" }],
    edges: [],
    groups: 1,
    truncated: true,
  });
  assert.equal(page.$("notice").hidden, false);
  assert.equal(page.$("notice").className, "cut");
  assert.equal(page.$("retry").hidden, true);
  assert.match(page.$("notice-text").textContent, /Incomplete graph.*2 nodes/);

  page.depthButtons[0].on.click();
  await page.answer(page.calls.length - 1, {
    nodes: [{ id: "a", title: "Alpha", type: "T" }],
    edges: [],
    groups: 1,
    truncated: false,
  });
  assert.equal(page.$("notice").hidden, true);
});

test("panel shows concept, strips repeated title, and close ignores a late read", async () => {
  const page = openPage();
  page.callbacks.onOpen({ id: "a" });
  assert.equal(page.calls[0].tool, "read");
  assert.deepEqual(structuredClone(page.calls[0].args), { id: "a" });
  await page.answer(0, { id: "a", title: "Alpha", type: "Service", status: "active", body: "# Alpha\n\nBody text", links: ["b"] });

  assert.equal(page.$("panel").hidden, false);
  assert.equal(page.$("panel-meta").textContent, "a · Service · active");
  assert.equal(page.$("panel-title").textContent, "Alpha");
  assert.equal(page.markdownCalls[0].text, "\nBody text");
  assert.equal(page.selected.at(-1), "a");

  // A different heading is kept.
  page.callbacks.onOpen({ id: "b" });
  await page.answer(1, { id: "b", title: "Beta", type: "", status: "", body: "# Other\n\nKeep me", links: [] });
  assert.equal(page.markdownCalls[1].text, "# Other\n\nKeep me");

  // Closing while a read is in flight drops its late answer.
  page.callbacks.onOpen({ id: "c" });
  page.$("close").on.click();
  assert.equal(page.$("panel").hidden, true);
  assert.equal(page.selected.at(-1), null);
  await page.answer(2, { id: "c", title: "Gamma", type: "", status: "", body: "late", links: [] });
  assert.equal(page.$("panel").hidden, true);
  assert.equal(page.$("panel-title").textContent, "Beta");
  assert.equal(page.selected.at(-1), null);
});

test("keyboard Escape and arrows navigate search results", async () => {
  const page = openPage();
  page.search("x");
  await page.answer(0, { results: [{ id: "r1", title: "One" }, { id: "r2", title: "Two" }] });
  const buttons = page.$("results").querySelectorAll("button");

  const down0 = keyEvent("ArrowDown");
  page.$("query").on.keydown(down0);
  assert.equal(down0.prevented, true);
  assert.equal(page.document.activeElement, buttons[0]);

  const down1 = keyEvent("ArrowDown");
  page.$("results").on.keydown(down1);
  assert.equal(down1.prevented, true);
  assert.equal(page.document.activeElement, buttons[1]);

  const up0 = keyEvent("ArrowUp");
  page.$("results").on.keydown(up0);
  assert.equal(up0.prevented, true);
  assert.equal(page.document.activeElement, buttons[0]);

  const upQuery = keyEvent("ArrowUp");
  page.$("results").on.keydown(upQuery);
  assert.equal(page.document.activeElement, page.$("query"));

  page.$("results").on.keydown(keyEvent("Escape"));
  assert.equal(page.$("results").hidden, true);
  assert.equal(page.document.activeElement, page.$("query"));
});
