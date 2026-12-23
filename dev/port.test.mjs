import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { newDocument, source } from "./dom.mjs";

function loadPort() {
  const document = newDocument();
  const posted = [];
  const listeners = {};
  const parent = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
  const window = { parent, addEventListener: (type, act) => (listeners[type] = act) };
  const atlas = vm.runInNewContext(`${source("port.js")};atlas`, { window, document });
  const fakePort = () => {
    const sent = [];
    return { sent, onmessage: null, postMessage: (msg) => sent.push(msg) };
  };
  const deliver = (data, { src = parent, ports = [] } = {}) => listeners.message({ source: src, data, ports });
  return { atlas, document, posted, fakePort, deliver };
}

test("sends the ready message on load", () => {
  const { posted } = loadPort();
  assert.deepEqual(structuredClone(posted), [{ msg: { type: "cartographer:ready", version: 2 }, origin: "*" }]);
});

test("ignores messages from another source or type and a second init", () => {
  const { atlas, document, fakePort, deliver } = loadPort();
  const wrong = fakePort();
  deliver({ type: "cartographer:init", theme: "dark" }, { src: {}, ports: [wrong] });
  deliver({ type: "other", theme: "dark" }, { ports: [wrong] });
  assert.equal(wrong.onmessage, null);
  assert.equal(document.documentElement.dataset.theme, undefined);

  const first = fakePort();
  deliver({ type: "cartographer:init", theme: "dark" }, { ports: [first] });
  assert.equal(typeof first.onmessage, "function");
  assert.equal(document.documentElement.dataset.theme, "dark");

  const second = fakePort();
  deliver({ type: "cartographer:init", theme: "light" }, { ports: [second] });
  assert.equal(second.onmessage, null);
  assert.equal(document.documentElement.dataset.theme, "dark");

  atlas.call("find", { query: "a" });
  assert.equal(first.sent.length, 1);
  assert.equal(second.sent.length, 0);
});

test("queues calls made before the port exists", () => {
  const { atlas, fakePort, deliver } = loadPort();
  atlas.call("find", { query: "a" });
  atlas.call("read", { id: "x" });
  const port = fakePort();
  deliver({ type: "cartographer:init", theme: "light" }, { ports: [port] });
  assert.deepEqual(structuredClone(port.sent), [
    { id: 1, tool: "find", args: { query: "a" } },
    { id: 2, tool: "read", args: { id: "x" } },
  ]);
});

test("resolves JSON, rejects on error and rejects on invalid JSON", async () => {
  const { atlas, fakePort, deliver } = loadPort();
  const port = fakePort();
  deliver({ type: "cartographer:init", theme: "light" }, { ports: [port] });

  const ok = atlas.call("find", { query: "a" });
  const fail = assert.rejects(atlas.call("read", { id: "x" }), { message: "boom" });
  const bad = assert.rejects(atlas.call("subgraph", { seeds: ["a"] }), { name: "SyntaxError" });

  port.onmessage({ data: { id: 1, result: '{"results":[1]}' } });
  port.onmessage({ data: { id: 2, error: { message: "boom" } } });
  port.onmessage({ data: { id: 3, result: "{bad" } });

  assert.deepEqual(structuredClone(await ok), { results: [1] });
  await fail;
  await bad;
});

test("applies theme from init and from port messages", () => {
  const { document, fakePort, deliver } = loadPort();
  const port = fakePort();
  deliver({ type: "cartographer:init", theme: "dark" }, { ports: [port] });
  assert.equal(document.documentElement.dataset.theme, "dark");

  port.onmessage({ data: { type: "cartographer:theme", theme: "light" } });
  assert.equal(document.documentElement.dataset.theme, "light");

  port.onmessage({ data: { type: "cartographer:theme", theme: "dark" } });
  assert.equal(document.documentElement.dataset.theme, "dark");
});
