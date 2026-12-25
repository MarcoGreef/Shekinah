const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor() {
    this.children = [];
    this.handlers = {};
    this.style = {};
    this.dataset = {};
    this.classList = { toggle: (name, value) => { this[name] = value; } };
  }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
}

const scheme = { id: "deepWorship", name: "Deep Worship", colors: ["#111111", "#222222"] };
const state = { scheme: "deepWorship", schemeShortcuts: [] };
let canSave = true;
let rendered = 0;
let applied;
const alerts = [];
const context = vm.createContext({
  state,
  document: { createElement: () => new Element() },
  getAllColorSchemes: () => [scheme],
  findFreeFixturePosition: () => ({ x: 30, y: 40 }),
  makeDraggable() {},
  saveState: () => canSave,
  render: () => { rendered++; },
  alert: message => alerts.push(message),
  switchColorScheme: id => { applied = id; },
});
const source = fs.readFileSync(path.join(__dirname, "..", "dmx-ui.js"), "utf8");
vm.runInContext(source.slice(source.indexOf("function addSchemeShortcut"), source.indexOf("function createFixtureName")), context);

context.addSchemeShortcut("deepWorship");
assert.equal(state.schemeShortcuts.length, 1);
assert.equal(state.schemeShortcuts[0].x, 30);
assert.equal(state.schemeShortcuts[0].y, 40);
context.addSchemeShortcut("deepWorship");
assert.equal(state.schemeShortcuts.length, 2);
const tile = context.createSchemeShortcut(state.schemeShortcuts[0], scheme);
assert.equal(tile.style.left, "30px");
assert.equal(tile.active, true);
assert.equal(tile.children[1]["aria-pressed"], "true");
assert.equal(tile.children[1].children[1].children.length, 2);
assert.equal(tile.children[1].children[1].children[0].className, "scheme-swatch");
tile.children[1].handlers.click();
assert.equal(applied, scheme.id);
canSave = false;
tile.children[0].children[1].handlers.click();
assert.equal(state.schemeShortcuts.length, 2);
assert.match(alerts.at(-1), /niet worden verwijderd/);
canSave = true;
tile.children[0].children[1].handlers.click();
assert.equal(state.schemeShortcuts.length, 1);
assert.equal(state.schemeShortcuts[0].schemeId, scheme.id);
assert.equal(rendered, 3);
console.log("Kleurenschema op lichtplan toevoegen, bedienen en verwijderen: OK");
