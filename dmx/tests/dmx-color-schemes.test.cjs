const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor(tag = "div") {
    this.tag = tag;
    this.children = [];
    this.handlers = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.style = {};
    this.value = "";
    this.textContent = "";
  }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute() {}
  setCustomValidity() {}
  reportValidity() { return Boolean(this.value.trim()); }
  focus() {}
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  querySelector() { return this.children.find(child => child.tag === "button"); }
  querySelectorAll() { return this.children.flatMap(row => row.children.filter(child => child.type === "color")); }
  click() { this.handlers.click(); }
}

const elements = new Map();
const document = {
  body: new Element(),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  },
  createElement: tag => new Element(tag),
  createTextNode: text => ({ text })
};
let failSave = false;
let saved;
const context = vm.createContext({
  document,
  window: {},
  console,
  localStorage: {
    setItem(key, value) { if (failSave) throw new Error("storage"); saved = JSON.parse(value); },
    getItem() { return JSON.stringify(saved); }
  },
  getPartyOwner: index => index === 1,
  partyOriginals: new Map([[1, { color: "#2457A6" }]]),
  render() {},
  renderPartyGroups() {},
  alert() {},
  confirm: () => true
});
const source = fs.readFileSync(path.join(__dirname, "..", "dmx-state.js"), "utf8");
vm.runInContext(source, context);
const state = context.window.getDMXState();
state.pars = [{ color: "#5B2A86" }, { color: "#123456" }];

state.customColorSchemes.custom1 = { name: "Eigen", colors: ["#abcdef"] };
vm.runInContext("renderSchemePicker()", context);
const items = elements.get("schemePicker").children;
const deepWorship = items[1].children[0];
let prevented = false;
items[0].children[0].handlers.contextmenu({ preventDefault() {} });
assert.equal(state.scheme, "deepWorship");
assert.equal(elements.get("colorSchemeName").value, "DJ Party");
deepWorship.handlers.contextmenu({ preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(state.scheme, "deepWorship");
assert.equal(elements.get("colorSchemeTitle").textContent, "Kleurenschema bewerken");
assert.equal(elements.get("colorSchemeName").value, "Deep Worship");
assert.equal(items[1].children.length, 3);
items[1].children[1].handlers.click();
assert.equal(elements.get("colorSchemeName").value, "Deep Worship");
assert.equal(items[1].children[2].disabled, undefined);
let keyboardPrevented = false;
items[0].children[0].handlers.keydown({
  key: "F10",
  shiftKey: true,
  preventDefault() { keyboardPrevented = true; }
});
assert.equal(keyboardPrevented, true);
assert.equal(elements.get("colorSchemeName").value, "DJ Party");
const customItem = items.find(item => item.children[0]?.title?.startsWith("Eigen -"));
assert.equal(customItem.children.length, 4);
customItem.children[0].handlers.contextmenu({ preventDefault() {} });
assert.equal(elements.get("colorSchemeName").value, "Eigen");
deepWorship.handlers.contextmenu({ preventDefault() {} });
elements.get("colorSchemeName").value = "Eigen Deep";
elements.get("colorSchemeColors").children[0].children[0].value = "#111111";
elements.get("colorSchemeColors").children[1].children[0].value = "#222222";
elements.get("saveColorSchemeBtn").click();
assert.equal(state.customColorSchemes.deepWorship.name, "Eigen Deep");
assert.equal(state.pars[0].color, "#111111");
assert.equal(state.pars[1].color, "#123456");
assert.equal(context.partyOriginals.get(1).color, "#222222");
assert.equal(saved.customColorSchemes.deepWorship.colors[0], "#111111");
assert.equal(vm.runInContext('getAllColorSchemes().filter(s => s.id === "deepWorship").length', context), 1);
assert.equal(vm.runInContext('getSchemeColors("deepWorship")[0]', context), "#111111");

vm.runInContext('openColorSchemeModal("custom1")', context);
elements.get("colorSchemeName").value = "Eigen gewijzigd";
elements.get("colorSchemeColors").children[0].children[0].value = "#fedcba";
elements.get("saveColorSchemeBtn").click();
assert.equal(state.customColorSchemes.custom1.name, "Eigen gewijzigd");
assert.equal(state.customColorSchemes.custom1.colors[0], "#fedcba");
assert.equal(state.scheme, "deepWorship");

vm.runInContext('openColorSchemeModal("custom1")', context);
elements.get("colorSchemeName").value = "Eigen Deep";
elements.get("saveColorSchemeBtn").click();
assert.match(elements.get("colorSchemeError").textContent, /bestaat al/);
assert.equal(state.customColorSchemes.custom1.name, "Eigen gewijzigd");

vm.runInContext('openColorSchemeModal("deepWorship")', context);
elements.get("colorSchemeColors").children[0].children[0].value = "#333333";
failSave = true;
const originalConsoleError = console.error;
console.error = () => {};
try { elements.get("saveColorSchemeBtn").click(); } finally { console.error = originalConsoleError; }
assert.equal(state.pars[0].color, "#111111");
assert.equal(state.customColorSchemes.deepWorship.colors[0], "#111111");
assert.match(elements.get("colorSchemeError").textContent, /niet worden opgeslagen/);

state.schemeShortcuts = [{ schemeId: "custom1", x: 10, y: 20 }, { schemeId: "custom1", x: 30, y: 40 }];
console.error = () => {};
try { vm.runInContext('deleteColorScheme("custom1")', context); } finally { console.error = originalConsoleError; }
assert.equal(state.customColorSchemes.custom1.name, "Eigen gewijzigd");
assert.equal(state.schemeShortcuts.length, 2);
failSave = false;
vm.runInContext('deleteColorScheme("custom1")', context);
assert.equal(state.customColorSchemes.custom1, undefined);
assert.equal(state.schemeShortcuts.length, 0);

const config = JSON.parse(JSON.stringify(state));
config.parCount = 1;
config.pars = [{ address: 1, color: "#111111", dimmer: 50, x: 0, y: 0 }];
config.dimmerCount = 0;
config.dimmers = [];
delete config.schemeShortcuts;
context.validateImportedConfig(config);
config.schemeShortcuts = [{ schemeId: "deepWorship", x: 30, y: 50 }];
context.validateImportedConfig(config);
config.schemeShortcuts.push({ schemeId: "deepWorship", x: 60, y: 80 });
context.validateImportedConfig(config);
saved = config;
vm.runInContext("loadState()", context);
assert.equal(context.window.getDMXState().schemeShortcuts.length, 2);
config.schemeShortcuts = [{ schemeId: "onbekend", x: 0, y: 0 }];
assert.throws(() => context.validateImportedConfig(config), /kleurenschema-snelkoppelingen/);
console.log("Kleurenschema's bewerken, bewaren en herstellen: OK");
