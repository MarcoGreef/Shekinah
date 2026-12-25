const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor() {
    this.handlers = {};
    this.children = [];
    this.value = "";
    this.textContent = "";
  }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute() {}
  replaceChildren(...children) { this.children = children; }
  querySelector() { return this.children[0] || null; }
  focus() {}
  select() {}
}

const stateSource = fs.readFileSync(path.join(__dirname, "..", "dmx-state.js"), "utf8");
const uiSource = fs.readFileSync(path.join(__dirname, "..", "dmx-ui.js"), "utf8");
const alerts = [];
let saveSucceeds = true;
const context = vm.createContext({
  document: { createElement: () => new Element() },
  saveState: () => saveSucceeds,
  render() {},
  renderPartyGroups() {},
  alert: message => alerts.push(message)
});
vm.runInContext(stateSource.slice(stateSource.indexOf("function getFixtureName"), stateSource.indexOf("function defaultPartyGroups")), context);
vm.runInContext(uiSource.slice(uiSource.indexOf("function createFixtureName"), uiSource.indexOf("/* CREATE PAR */")), context);

for (const [kind, fallback] of [["par", "PAR 1"], ["dimmer", "Dimmer 1"]]) {
  const fixture = {};
  const name = context.createFixtureName(fixture, kind, 0);
  assert.equal(name.textContent, fallback);
  let stopped = false;
  name.handlers.pointerdown({ stopPropagation() { stopped = true; } });
  assert(stopped);
  name.handlers.dblclick();
  let input = name.children[0];
  input.value = "Voorlicht";
  input.handlers.keydown({ key: "Enter", stopPropagation() {} });
  assert.equal(fixture.name, "Voorlicht");
  input.handlers.blur();
  assert.equal(fixture.name, "Voorlicht");
  name.children = [];
  name.handlers.dblclick();
  input = name.children[0];
  input.value = "Annuleren";
  input.handlers.keydown({ key: "Escape", stopPropagation() {} });
  assert.equal(fixture.name, "Voorlicht");
  name.children = [];
  name.handlers.dblclick();
  input = name.children[0];
  input.value = "  ";
  input.handlers.blur();
  assert.equal(fixture.name, "Voorlicht");
  assert.match(alerts.at(-1), /Vul een naam/);
  name.children = [];
  name.handlers.dblclick();
  input = name.children[0];
  input.value = "Mislukt";
  saveSucceeds = false;
  input.handlers.blur();
  saveSucceeds = true;
  assert.equal(fixture.name, "Voorlicht");
  assert.match(alerts.at(-1), /niet worden opgeslagen/);
}
console.log("Lampnamen wijzigen, annuleren en herstellen: OK");
