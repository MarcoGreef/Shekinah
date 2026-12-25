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
    this.classList = { toggle() {} };
  }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  querySelector(selector) {
    return this.children.flatMap(child => [child, ...child.children])
      .find(child => child.className?.split(" ").includes(selector.slice(1)));
  }
}
const group = { id: "g1", name: "Blinder", running: false, stageShortcut: { x: 10, y: 20 } };
const state = { pars: [], dimmers: [{}, {}], presets: [], schemeShortcuts: [], partyGroups: [group], master: 100 };
const stage = new Element();
stage.parentElement = { scrollLeft: 0 };
stage.querySelectorAll = () => stage.children.filter(child => child.className === "fixture party-shortcut");
let saveSucceeds = true;
let toggles = 0;
const context = vm.createContext({
  state,
  stage,
  document: { createElement: () => new Element() },
  partyTempoBusy: false,
  makeDraggable() {},
  saveState: () => saveSucceeds,
  togglePartyGroup: () => { toggles++; },
  alert() {},
  ensureFixtures() {},
  renderSchemePicker() {},
  masterSlider: {},
  masterValue: {},
  createDimmer: () => new Element(),
  fitStageToFixtures() {},
  constrainPresetTiles() {},
  expandStageForPresets() {},
  renderPartyGroups() {}
});
const party = fs.readFileSync(path.join(__dirname, "..", "dmx-party.js"), "utf8");
const ui = fs.readFileSync(path.join(__dirname, "..", "dmx-ui.js"), "utf8");
vm.runInContext(party.slice(party.indexOf("function createPartyShortcut"), party.indexOf("function renderPartyGroups")), context);
vm.runInContext(ui.slice(ui.indexOf("function render()"), ui.indexOf("function createFixtureName")), context);
vm.runInContext("render()", context);
assert.equal(stage.children.filter(child => child.className === "fixture party-shortcut").length, 1);
let tile = stage.children.find(child => child.className === "fixture party-shortcut");
assert.equal(tile.style.left, "10px");
tile.querySelector(".party-shortcut-start").handlers.click();
assert.equal(toggles, 1);
group.running = true;
vm.runInContext("updatePartyShortcuts()", context);
assert.equal(tile.querySelector(".party-shortcut-start").textContent, "Stop");
saveSucceeds = false;
tile.querySelector(".party-shortcut-remove").handlers.click();
assert.deepEqual(group.stageShortcut, { x: 10, y: 20 });
saveSucceeds = true;
tile.querySelector(".party-shortcut-remove").handlers.click();
assert.equal(group.stageShortcut, undefined);
console.log("Partysnelkoppeling weergeven, bedienen en verwijderen: OK");
