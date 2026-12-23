"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const state = {
    seeds: [], // [{id, title}]
    depth: 1,
    expand: [], // ids of the hubs opened by hand
    hidden: new Set(), // types filtered out
    answer: null,
    open: null, // id in the panel
  };
  const graph = createGraph($("graph"), { onOpen: (n) => openConcept(n.id), onToggle: (n) => toggleHub(n.id) });

  // Calls. Only the last one of each kind counts: a late answer is dropped.
  // The server runs them one at a time, so each kind has one call in flight and
  // sends only the last of those asked meanwhile.
  // While one waits the page stays usable; one that failed can be run again.
  const latest = {}; // kind -> the call that counts, until it is answered
  const running = new Set();
  const failed = new Map(); // kind -> {message, again}
  const slow = new Set();

  function ask(kind, tool, args, done, again) {
    const turn = (latest[kind] = { tool, args, done, again });
    failed.delete(kind);
    slow.delete(kind);
    setTimeout(() => {
      if (latest[kind] !== turn) return;
      slow.add(kind);
      showNotice();
    }, 400);
    showNotice();
    if (!running.has(kind)) send(kind);
  }

  async function send(kind) {
    const turn = latest[kind];
    running.add(kind);
    try {
      const answer = await atlas.call(turn.tool, turn.args);
      if (latest[kind] === turn) turn.done(answer);
    } catch (error) {
      if (latest[kind] === turn) failed.set(kind, { message: error.message, again: turn.again });
    }
    running.delete(kind);
    if (latest[kind] === turn) drop(kind, failed.has(kind));
    else if (latest[kind]) send(kind);
  }

  // Forget a call: its answer has come, or no longer matters.
  function drop(kind, keepError = false) {
    latest[kind] = null;
    if (!keepError) failed.delete(kind);
    slow.delete(kind);
    showNotice();
  }

  function showNotice() {
    const errors = [...failed.values()];
    const cut = state.answer?.truncated;
    let text = "";
    if (errors.length) {
      text = errors.some((e) => /\bbusy\b/.test(e.message))
        ? "The server is busy. Try again in a moment."
        : `The request failed: ${errors[0].message}`;
    } else if (slow.size) text = "Waiting for the server. You can keep using the graph already drawn.";
    else if (cut) text = `Incomplete graph: only the ${state.answer.nodes.length} nodes closest to the seeds are shown.`;
    $("notice").hidden = !text;
    $("notice").className = errors.length ? "error" : slow.size ? "waiting" : "cut";
    $("notice-text").textContent = text;
    $("retry").hidden = !errors.length;
  }
  $("retry").addEventListener("click", () => {
    for (const { again } of [...failed.values()]) again();
  });

  // Graph.
  function refresh() {
    drawControls();
    if (!state.seeds.length) {
      drop("graph");
      state.answer = null;
      drawAnswer();
      return;
    }
    const args = { seeds: state.seeds.map((s) => s.id), depth: state.depth, expand: state.expand };
    ask("graph", "subgraph", args, (answer) => {
      state.answer = answer;
      const titles = new Map(answer.nodes.map((n) => [n.id, n.title]));
      for (const seed of state.seeds) seed.title = titles.get(seed.id) || seed.title;
      drawControls();
      drawAnswer();
    }, refresh);
  }

  function drawAnswer() {
    const answer = state.answer;
    $("empty").hidden = !!answer;
    $("legend").hidden = $("fit").hidden = !answer;
    graph.show(answer || { nodes: [], edges: [], groups: 0 });
    graph.select(state.open);
    drawLegend();
    drawActions();
    showNotice();
  }

  function addSeed(id, title) {
    if (state.seeds.some((s) => s.id === id)) return;
    state.seeds.push({ id, title });
    refresh();
  }

  function removeSeed(id) {
    state.seeds = state.seeds.filter((s) => s.id !== id);
    if (!state.seeds.length) state.expand = [];
    refresh();
  }

  function toggleHub(id) {
    state.expand = state.expand.includes(id) ? state.expand.filter((e) => e !== id) : [...state.expand, id];
    refresh();
  }

  const button = (text, act, parent, className = "") => {
    const b = document.createElement("button");
    b.textContent = text;
    b.className = className;
    b.addEventListener("click", act);
    parent.append(b);
    return b;
  };

  function drawControls() {
    $("seeds").replaceChildren(...state.seeds.map(({ id, title }) => {
      const item = document.createElement("li");
      button(title, () => openConcept(id), item, "name").title = id;
      button("×", () => removeSeed(id), item).setAttribute("aria-label", `Remove ${title}`);
      return item;
    }));
    for (const b of document.querySelectorAll("[data-depth]")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.depth) === state.depth));
    }
  }
  for (const b of document.querySelectorAll("[data-depth]")) {
    b.addEventListener("click", () => {
      state.depth = Number(b.dataset.depth);
      refresh();
    });
  }
  $("fit").addEventListener("click", () => graph.fit());

  function drawLegend() {
    const counts = new Map();
    for (const n of state.answer?.nodes || []) counts.set(n.type, (counts.get(n.type) || 0) + 1);
    $("legend").replaceChildren(...[...counts.keys()].sort().map((type) => {
      const { slot, shape } = graph.look(type);
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !state.hidden.has(type);
      box.addEventListener("change", () => {
        if (box.checked) state.hidden.delete(type);
        else state.hidden.add(type);
        graph.hideTypes(state.hidden);
      });
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "-12 -12 24 24");
      svg.setAttribute("class", `slot-${slot}`);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "mark");
      path.setAttribute("d", shape);
      svg.append(path);
      label.append(box, svg, `${type || "no type"} (${counts.get(type)})`);
      return label;
    }));
  }

  // Search.
  let typing = 0;
  const closeResults = () => {
    clearTimeout(typing);
    drop("find");
    $("results").hidden = true;
  };

  function search() {
    const query = $("query").value.trim();
    if (!query) return closeResults();
    ask("find", "find", { query }, ({ results }) => {
      const list = $("results");
      list.replaceChildren(...results.map(({ id, title, type, status }) => {
        const item = document.createElement("li");
        const b = button("", () => {
          $("query").value = "";
          closeResults();
          addSeed(id, title);
        }, item);
        const name = document.createElement("strong");
        name.textContent = title;
        const about = document.createElement("small");
        about.textContent = [id, type, status].filter(Boolean).join(" · ");
        b.append(name, about);
        return item;
      }));
      if (!results.length) {
        const item = document.createElement("li");
        item.className = "none";
        item.textContent = "No concepts found.";
        list.append(item);
      }
      list.hidden = false;
    }, search);
  }
  $("query").addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(search, 250);
  });
  $("query").addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeResults();
    if (event.key === "Enter") {
      clearTimeout(typing);
      search();
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      $("results").querySelector("button")?.focus();
    }
  });
  $("results").addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === "Escape") {
      closeResults();
      $("query").focus();
    }
    if (!step) return;
    event.preventDefault();
    const buttons = [...$("results").querySelectorAll("button")];
    (buttons[buttons.indexOf(document.activeElement) + step] || $("query")).focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".search")) closeResults();
  });

  // Panel.
  function openConcept(id) {
    ask("read", "read", { id }, (concept) => {
      state.open = id;
      $("panel").hidden = false;
      $("panel-meta").textContent = [concept.id, concept.type, concept.status].filter(Boolean).join(" · ");
      $("panel-title").textContent = concept.title;
      // The body often opens with its own title: do not show it twice.
      const body = concept.body.trimStart().replace(/^# (.*)(\n|$)/, (all, title) => (title.trim() === concept.title ? "" : all));
      $("panel-body").replaceChildren(renderMarkdown(body, openConcept, concept));
      $("panel").scrollTop = 0;
      graph.select(id);
      drawActions();
    }, () => openConcept(id));
  }

  function drawActions() {
    const id = state.open;
    const actions = $("panel-actions");
    const focused = [...actions.children].indexOf(document.activeElement);
    actions.replaceChildren();
    if (!id) return;
    const node = state.answer?.nodes.find((n) => n.id === id);
    if (state.seeds.some((s) => s.id === id)) button("Remove from seeds", () => removeSeed(id), actions);
    else button("Add to seeds", () => addSeed(id, $("panel-title").textContent), actions);
    if (node?.hub && !node.seed) button(node.expanded ? "Collapse" : "Expand", () => toggleHub(id), actions);
    // The buttons are new: whoever uses the keyboard stays where they were.
    if (focused >= 0) (actions.children[focused] || actions.children[0]).focus();
  }

  $("close").addEventListener("click", () => {
    drop("read");
    state.open = null;
    $("panel").hidden = true;
    graph.select(null);
  });

  drawControls();
})();
