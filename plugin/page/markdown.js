"use strict";

// The small part of Markdown that concepts use, built as DOM nodes: KB text is
// data and never becomes HTML. onLink(id) opens a link to a concept: a
// [[wiki link]], or a [relative link](page.md) that is among the concept's links.
const renderMarkdown = (text, onLink, { id: from = "", links = [] } = {}) => {
  // The concept a relative href leads to. An expanded concept's file is inside
  // its own folder, any other beside it: the server's links tell which it is.
  function target(href) {
    const path = href.replace(/#.*$/, "");
    if (!path || /^([a-z][a-z0-9+.-]*:|\/)/i.test(path)) return null;
    for (const base of [from.split("/").slice(0, -1), from.split("/")]) {
      const parts = [...base];
      for (const part of path.split("/")) {
        if (part === "..") parts.pop();
        else if (part && part !== ".") parts.push(part);
      }
      const id = parts.join("/").replace(/\.md$/, "");
      const found = [id, id.replace(/\/index$/, "")].find((i) => links.includes(i));
      if (found) return found;
    }
    return null;
  }

  const make = (name, parent, content = null) => {
    const node = document.createElement(name);
    if (content !== null) inline(content, node);
    parent.append(node);
    return node;
  };

  function link(parent, { label, id, href }) {
    if (id === null) {
      // The sandbox opens no page: show where the link goes.
      const span = make("span", parent);
      span.className = "outside";
      span.textContent = label;
      span.title = href;
    } else {
      const button = make("button", parent);
      button.className = "link";
      button.textContent = label;
      button.addEventListener("click", () => onLink(id));
    }
  }

  function inline(source, parent) {
    // Bold ends at the first ** after one character, so its body cannot nest bold.
    const token = /`([^`]+)`|\*\*(.+?)\*\*|\[/g;
    const wiki = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/y;
    const stop = /[)\s]/g;
    let close = -1, end = -1, canWiki = false;

    function linkAt(i) {
      // All openers before the next ] share the same closing delimiters.
      if (i > close) {
        close = source.indexOf("]", i + 1);
        if (close < 0) close = source.length;
        canWiki = source[close + 1] === "]";
      }
      if (canWiki && source[i + 1] === "[" && !"]|#".includes(source[i + 2])) {
        // With a nonempty id only an empty label can fail, for all later openers too.
        canWiki = false;
        wiki.lastIndex = i;
        const m = wiki.exec(source);
        if (m) return { label: m[2] || m[1], id: m[1].trim(), next: wiki.lastIndex };
      }
      if (close <= i + 1 || source[close + 1] !== "(") return null;

      // Several ]( can share the same ) or whitespace.
      const start = close + 2;
      if (end < start) {
        stop.lastIndex = start;
        end = stop.exec(source)?.index ?? source.length;
      }
      if (end === start || source[end] !== ")") return null;
      const href = source.slice(start, end);
      return { label: source.slice(i + 1, close), id: target(href), href, next: end + 1 };
    }

    let start = 0;
    for (let m = token.exec(source); m; m = token.exec(source)) {
      const match = m[0] === "[" ? linkAt(m.index) : null;
      if (m[0] === "[" && !match) continue;
      parent.append(source.slice(start, m.index));
      if (match) {
        link(parent, match);
        token.lastIndex = match.next;
      } else if (m[1] !== undefined) make("code", parent).textContent = m[1];
      else make("strong", parent, m[2]);
      start = token.lastIndex;
    }
    parent.append(source.slice(start));
  }

  const out = document.createDocumentFragment();
  const lines = text.split(/\r?\n/);
  const BLOCK = /^(#{1,6}\s|\s*([-*]|\d+\.)\s|\s*```|\s*\||>)/;
  const ITEM = /^(\s*)(?:[-*]|(\d+)\.)\s+(.*)/;
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    let m;
    if (!line.trim()) i++;
    else if (/^\s*```/.test(line)) {
      const code = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      make("pre", out).textContent = code.join("\n");
    } else if ((m = /^(#{1,6})\s+(.*)/.exec(line))) {
      make(`h${Math.min(6, m[1].length + 1)}`, out, m[2]);
      i++;
    } else if (/^\s*\|/.test(line)) {
      const table = make("table", make("div", out));
      table.parentNode.className = "table";
      for (let first = true; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        if (/^[\s|:-]+$/.test(lines[i])) continue;
        const row = make("tr", table);
        for (const cell of lines[i].trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/)) make(first ? "th" : "td", row, cell.trim().replace(/\\\|/g, "|"));
        first = false;
      }
    } else if (ITEM.test(line)) {
      const open = []; // the lists around the current item, outermost first
      while (i < lines.length && (m = ITEM.exec(lines[i]))) {
        const indent = m[1].replace(/\t/g, "    ").length;
        const name = m[2] ? "ol" : "ul";
        let item = m[3];
        // Lines indented under the item belong to it.
        for (i++; i < lines.length && /^\s+\S/.test(lines[i]) && !BLOCK.test(lines[i]); i++) item += " " + lines[i].trim();
        while (open.length > 1 && indent < open.at(-1).indent) open.pop();
        let last = open.at(-1);
        const nested = last && indent >= last.indent + 2;
        if (!last || nested || last.name !== name) {
          if (last && !nested) open.pop();
          const list = make(name, nested ? last.item : last ? last.list.parentNode || out : out);
          if (m[2] && m[2] !== "1") list.setAttribute("start", m[2]);
          open.push((last = { indent, name, list }));
        }
        last.item = make("li", last.list, item);
        // A blank line between two items does not end the list.
        let next = i;
        while (next < lines.length && !lines[next].trim()) next++;
        if (next < lines.length && ITEM.test(lines[next])) i = next;
      }
    } else {
      const quote = line.startsWith(">");
      let paragraph = line.replace(/^>\s?/, "");
      for (i++; i < lines.length && lines[i].trim() && (quote ? lines[i].startsWith(">") : !BLOCK.test(lines[i])); i++) {
        paragraph += " " + lines[i].replace(/^>\s?/, "").trim();
      }
      make(quote ? "blockquote" : "p", out, paragraph);
    }
  }
  return out;
};
