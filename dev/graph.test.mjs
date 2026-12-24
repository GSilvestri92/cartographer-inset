import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { newDocument, source } from "./dom.mjs";

const D3 = ["vendor/d3-dispatch.js", "vendor/d3-quadtree.js", "vendor/d3-timer.js", "vendor/d3-force.js"];

function openGraph({ width = 800, height = 600, onOpen = () => {}, onToggle = () => {} } = {}) {
  const document = newDocument();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.clientWidth = width;
  svg.clientHeight = height;
  const ctx = vm.createContext({
    document,
    ResizeObserver: class { observe() {} },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  });
  for (const file of D3) vm.runInContext(source(file), ctx);
  const createGraph = vm.runInContext(`${source("graph.js")};createGraph`, ctx);
  const view = createGraph(svg, { onOpen, onToggle });
  return { view, svg, world: svg.children[0], document };
}

const node = (id, extra = {}) => ({
  id,
  title: extra.title ?? id,
  type: extra.type ?? "Service",
  distance: extra.distance ?? 0,
  degree: extra.degree ?? 1,
  group: extra.group ?? 0,
  seed: extra.seed ?? false,
  hub: extra.hub ?? false,
  expanded: extra.expanded ?? false,
});

const parseTranslate = (s) => {
  const m = /^translate\(([-\d.eE]+),([-\d.eE]+)\)$/.exec(s);
  assert.ok(m, `unexpected translate: ${s}`);
  return { x: Number(m[1]), y: Number(m[2]) };
};

const parseTransform = (s) => {
  const m = /^translate\(([-\d.eE]+),([-\d.eE]+)\) scale\(([-\d.eE]+)\)$/.exec(s);
  assert.ok(m, `unexpected transform: ${s}`);
  return { x: Number(m[1]), y: Number(m[2]), k: Number(m[3]) };
};

test("renders nodes and edges with coordinates from d3-force", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [node("a", { title: "Alpha", seed: true }), node("b", { title: "Beta", distance: 1 })],
    edges: [{ source: "a", target: "b" }],
    groups: 1,
  });

  const nodes = world.querySelectorAll("g.node");
  const edges = world.querySelectorAll("line.edge");
  assert.equal(nodes.length, 2);
  assert.equal(edges.length, 1);

  const a = parseTranslate(nodes[0].getAttribute("transform"));
  const b = parseTranslate(nodes[1].getAttribute("transform"));
  assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(b.x) && Number.isFinite(b.y));
  assert.equal(Number(edges[0].getAttribute("x1")), a.x);
  assert.equal(Number(edges[0].getAttribute("y1")), a.y);
  assert.equal(Number(edges[0].getAttribute("x2")), b.x);
  assert.equal(Number(edges[0].getAttribute("y2")), b.y);
  assert.equal(nodes[0].querySelector(".label").textContent, "Alpha");
});

test("group boxes and names appear only when there is more than one group", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [node("a", { title: "Alpha", seed: true, group: 0 })],
    edges: [],
    groups: 1,
  });
  assert.equal(world.querySelectorAll("rect.group").length, 0);
  assert.equal(world.querySelectorAll("text.group-name").length, 0);

  view.show({
    nodes: [
      node("a", { title: "Alpha", seed: true, group: 0 }),
      node("b", { title: "Beta", seed: true, group: 0 }),
      node("c", { title: "Gamma", seed: true, group: 1 }),
    ],
    edges: [{ source: "a", target: "b" }],
    groups: 2,
  });
  assert.equal(world.querySelectorAll("rect.group").length, 2);
  const names = world.querySelectorAll("text.group-name").map((t) => t.querySelector("title").textContent);
  assert.deepEqual(names, ["Alpha · Beta", "Gamma"]);
});

test("seed ring appears only on seeds", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [node("a", { seed: true }), node("b", { seed: false })],
    edges: [{ source: "a", target: "b" }],
    groups: 1,
  });
  const [seedEl, plainEl] = world.querySelectorAll("g.node");
  assert.equal(seedEl.classList.contains("seed"), true);
  assert.ok(seedEl.querySelector("circle.ring"));
  assert.equal(plainEl.classList.contains("seed"), false);
  assert.equal(plainEl.querySelector("circle.ring"), null);
});

test("hub badge and its verb appear only on non-seed hubs", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [
      node("plain", { hub: false }),
      node("closed", { title: "Closed", hub: true, expanded: false, degree: 9 }),
      node("open", { title: "Open", hub: true, expanded: true, degree: 9 }),
      node("seedhub", { title: "SeedHub", seed: true, hub: true, degree: 9 }),
    ],
    edges: [],
    groups: 1,
  });
  const [plain, closed, open, seedhub] = world.querySelectorAll("g.node");
  assert.equal(plain.querySelector(".badge"), null);
  assert.equal(seedhub.querySelector(".badge"), null);

  const closedBadge = closed.querySelector(".badge");
  assert.equal(closedBadge.getAttribute("aria-label"), "Expand Closed");
  assert.match(closedBadge.querySelector("title").textContent, /^Expand: 9/);
  assert.equal(closedBadge.querySelector("path").getAttribute("d"), "M-4,0H4M0,-4V4");

  const openBadge = open.querySelector(".badge");
  assert.equal(openBadge.getAttribute("aria-label"), "Collapse Open");
  assert.match(openBadge.querySelector("title").textContent, /^Collapse: 9/);
  assert.equal(openBadge.querySelector("path").getAttribute("d"), "M-4,0H4");
});

test("click, Enter and Space fire onOpen and onToggle separately", () => {
  const opened = [];
  const toggled = [];
  const { view, world } = openGraph({ onOpen: (n) => opened.push(n.id), onToggle: (n) => toggled.push(n.id) });
  view.show({
    nodes: [node("h", { hub: true, degree: 8 })],
    edges: [],
    groups: 1,
  });
  const g = world.querySelector("g.node");
  const open = g.querySelector(".open");
  const badge = g.querySelector(".badge");

  const key = (k) => {
    let prevented = false;
    return { key: k, get prevented() { return prevented; }, preventDefault() { prevented = true; } };
  };

  open.on.click();
  const e1 = key("Enter");
  open.on.keydown(e1);
  const e2 = key(" ");
  open.on.keydown(e2);
  open.on.keydown(key("a"));
  assert.deepEqual(opened, ["h", "h", "h"]);
  assert.deepEqual(toggled, []);
  assert.equal(e1.prevented, true);
  assert.equal(e2.prevented, true);

  badge.on.click();
  const e3 = key("Enter");
  badge.on.keydown(e3);
  const e4 = key(" ");
  badge.on.keydown(e4);
  badge.on.keydown(key("a"));
  assert.deepEqual(toggled, ["h", "h", "h"]);
  assert.equal(opened.length, 3);
  assert.equal(e3.prevented, true);
  assert.equal(e4.prevented, true);
});

test("hideTypes toggles off on matching nodes and incident edges", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [node("a", { type: "A" }), node("b", { type: "B" }), node("c", { type: "B" })],
    edges: [{ source: "a", target: "b" }, { source: "b", target: "c" }],
    groups: 1,
  });
  const [a, b, c] = world.querySelectorAll("g.node");
  const [ab, bc] = world.querySelectorAll("line.edge");

  view.hideTypes(new Set(["A"]));
  assert.equal(a.classList.contains("off"), true);
  assert.equal(b.classList.contains("off"), false);
  assert.equal(c.classList.contains("off"), false);
  assert.equal(ab.classList.contains("off"), true);
  assert.equal(bc.classList.contains("off"), false);

  view.hideTypes(new Set());
  assert.equal(a.classList.contains("off"), false);
  assert.equal(ab.classList.contains("off"), false);
});

test("select marks only the selected node", () => {
  const { view, world } = openGraph();
  view.show({
    nodes: [node("a"), node("b")],
    edges: [],
    groups: 1,
  });
  const [a, b] = world.querySelectorAll("g.node");

  view.select("a");
  assert.equal(a.classList.contains("selected"), true);
  assert.equal(b.classList.contains("selected"), false);

  view.select("b");
  assert.equal(a.classList.contains("selected"), false);
  assert.equal(b.classList.contains("selected"), true);

  view.select(null);
  assert.equal(a.classList.contains("selected"), false);
  assert.equal(b.classList.contains("selected"), false);
});

test("look assigns slots 1 to 8 and slot 0 from the ninth type", () => {
  const { view } = openGraph();
  const seen = [];
  for (let i = 1; i <= 8; i++) seen.push(view.look(`T${i}`));
  assert.deepEqual(seen.map((l) => l.slot), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(seen.map((l) => l.shape)).size, 8);
  assert.deepEqual(view.look("T3"), seen[2]);

  const ninth = view.look("T9");
  assert.equal(ninth.slot, 0);
  assert.equal(ninth.shape, seen[0].shape);
  assert.equal(view.look("T10").slot, 0);
});

test("show of an empty graph clears previous elements", () => {
  const { view, world } = openGraph();
  view.show({ nodes: [node("a", { seed: true })], edges: [], groups: 1 });
  assert.ok(world.children.length > 0);
  view.show({ nodes: [], edges: [], groups: 0 });
  assert.equal(world.children.length, 0);
});

test("fit computes a bounded transform and restores it after zooming", () => {
  const { view, svg, world } = openGraph({ width: 800, height: 600 });
  view.show({
    nodes: [node("a", { seed: true }), node("b"), node("c")],
    edges: [{ source: "a", target: "b" }, { source: "b", target: "c" }],
    groups: 1,
  });
  const fitted = world.getAttribute("transform");
  const t = parseTransform(fitted);
  assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y) && t.k > 0 && t.k <= 1.4);

  svg.on.wheel({ clientX: 400, clientY: 300, deltaY: -200, preventDefault() {} });
  assert.notEqual(world.getAttribute("transform"), fitted);

  view.fit();
  assert.equal(world.getAttribute("transform"), fitted);
});
