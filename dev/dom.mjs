// Small imitation of the DOM for the page's tests.
import { readFileSync } from "node:fs";

export const source = (name) => readFileSync(new URL(`../plugin/page/${name}`, import.meta.url), "utf8");

class ClassList {
  constructor(el) {
    this.el = el;
  }
  _list() {
    return (this.el.attributes.class || "").split(/\s+/).filter(Boolean);
  }
  _save(list) {
    if (list.length) this.el.attributes.class = list.join(" ");
    else delete this.el.attributes.class;
  }
  contains(name) {
    return this._list().includes(name);
  }
  add(...names) {
    const list = this._list();
    for (const n of names) if (!list.includes(n)) list.push(n);
    this._save(list);
  }
  remove(...names) {
    this._save(this._list().filter((n) => !names.includes(n)));
  }
  toggle(name, force) {
    const on = force === undefined ? !this.contains(name) : Boolean(force);
    if (on) this.add(name);
    else this.remove(name);
    return on;
  }
}

export class El {
  constructor(name, doc = null) {
    Object.assign(this, {
      name,
      doc,
      children: [],
      attributes: {},
      on: {},
      dataset: {},
      style: {},
      value: "",
      hidden: false,
      checked: false,
      type: "",
      title: "",
      scrollTop: 0,
      clientWidth: 0,
      clientHeight: 0,
      parentNode: null,
    });
    this.classList = new ClassList(this);
  }
  get className() {
    return this.attributes.class || "";
  }
  set className(value) {
    if (value) this.attributes.class = String(value);
    else delete this.attributes.class;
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
  getAttribute(key) {
    return Object.hasOwn(this.attributes, key) ? this.attributes[key] : null;
  }
  setAttribute(key, value) {
    this.attributes[key] = String(value);
  }
  addEventListener(type, act) {
    this.on[type] = act;
  }
  focus() {
    if (this.doc) this.doc.activeElement = this;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0 };
  }
  setPointerCapture() {}
  contains(node) {
    for (let cur = node; cur; cur = cur.parentNode) if (cur === this) return true;
    return false;
  }
  matches(selector) {
    if (selector === ":focus-visible") return false;
    if (selector.startsWith("[") && selector.endsWith("]")) return Object.hasOwn(this.attributes, selector.slice(1, -1));
    const [tag, ...classes] = selector.split(".");
    if (tag && this.name !== tag) return false;
    return classes.every((c) => this.classList.contains(c));
  }
  closest(selector) {
    for (let cur = this; cur; cur = cur.parentNode) if (cur.matches(selector)) return cur;
    return null;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((c) => (c instanceof El ? [...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector)] : []));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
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

export const newDocument = (extra = {}) => {
  const byId = {};
  const doc = {
    on: {},
    activeElement: null,
    documentElement: null,
    getElementById: (id) => (byId[id] ??= new El(id, doc)),
    createElement: (name) => new El(name, doc),
    createElementNS: (_, name) => new El(name, doc),
    createDocumentFragment: () => new El("#fragment", doc),
    querySelectorAll: (selector) => extra[selector] || [],
    addEventListener(type, act) {
      this.on[type] = act;
    },
  };
  doc.documentElement = new El("html", doc);
  return doc;
};
