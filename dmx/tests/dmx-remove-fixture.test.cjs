const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor() {
    this.children = [];
    this.handlers = {};
    this.attributes = {};
  }
  append(...children) { this.children.push(...children); }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute(name, value) { this.attributes[name] = value; }
}

const state = {
  parCount: 3,
  dimmerCount: 3,
  pars: [1, 5, 9].map(address => ({ address, color: "#ffffff", dimmer: 50 })),
  dimmers: [13, 14, 15].map(address => ({ address, dimmer: 50 })),
  partyGroups: [{ id: "group:one", running: true, lampIds: [0, 1, 2] }],
  presets: [{
    pars: [{ index: 0 }, { index: 1 }, { index: 2 }],
    dimmers: [{ index: 0 }, { index: 1 }, { index: 2 }]
  }]
};
let saveSucceeds = true;
let confirmed = true;
let saved;
const cancelled = [];
const alerts = [];
const context = vm.createContext({
  state,
  document: { createElement: () => new Element() },
  getFixtureName: (_, kind, index) => `${kind} ${index + 1}`,
  createFixtureName: () => new Element(),
  getSchemeColors: () => ["#ffffff"],
  confirm: () => confirmed,
  alert: message => alerts.push(message),
  saveState() { if (saveSucceeds) saved = JSON.stringify(state); return saveSucceeds; },
  cancelFixtureTransitions: fixture => cancelled.push(fixture),
  render() {},
  renderPartyGroups() {}
});
const ui = fs.readFileSync(path.join(__dirname, "..", "dmx-ui.js"), "utf8");
const party = fs.readFileSync(path.join(__dirname, "..", "dmx-party.js"), "utf8");
const stateSource = fs.readFileSync(path.join(__dirname, "..", "dmx-state.js"), "utf8");
vm.runInContext("const partyOriginals = new Map(); const ambientTransitions = new Map();", context);
vm.runInContext(party.slice(party.indexOf("function transitionKey"), party.indexOf("function clearPartyEffects")), context);
vm.runInContext(ui.slice(ui.indexOf("function removeFixture"), ui.indexOf("function createFixtureName")), context);
vm.runInContext(stateSource.slice(stateSource.indexOf("function findAvailableFixtureAddress"), stateSource.indexOf("/* CLAMP */")), context);
vm.runInContext(`
  partyOriginals.set(0, { color: "first" });
  partyOriginals.set(1, { color: "removed" });
  partyOriginals.set(2, { color: "last" });
  ambientTransitions.set("group:one:1", { color: "removed" });
  ambientTransitions.set("group:one:2", { color: "last" });
`, context);

const removedPar = state.pars[1];
const header = context.createFixtureHeader(removedPar, "par", 1, 5);
const remove = header.children[1].children[1];
assert.equal(remove.attributes["aria-label"], "par 2 verwijderen");
confirmed = false;
remove.handlers.click();
assert.equal(state.parCount, 3);

confirmed = true;
saveSucceeds = false;
const before = JSON.stringify(state);
remove.handlers.click();
assert.equal(JSON.stringify(state), before);
assert.equal(cancelled.length, 0);
assert.match(alerts.at(-1), /niet worden verwijderd/);

saveSucceeds = true;
remove.handlers.click();
assert.equal(state.parCount, 2);
assert.deepEqual(state.pars.map(par => par.address), [1, 9]);
assert.equal(JSON.stringify(state.partyGroups[0].lampIds), "[0,1]");
assert.equal(JSON.stringify(state.presets[0].pars), '[{"index":0},{"index":1}]');
assert.equal(JSON.parse(saved).parCount, 2);
assert.equal(cancelled[0], removedPar);
assert.equal(vm.runInContext("partyOriginals.get(1).color", context), "last");
assert.equal(vm.runInContext('ambientTransitions.get("group:one:1").color', context), "last");
assert.equal(vm.runInContext("partyOriginals.size", context), 2);
assert.equal(vm.runInContext("ambientTransitions.size", context), 1);

const removedDimmer = state.dimmers[1];
context.removeFixture("dimmer", 1);
assert.equal(state.dimmerCount, 2);
assert.deepEqual(state.dimmers.map(dimmer => dimmer.address), [13, 15]);
assert.equal(JSON.stringify(state.presets[0].dimmers), '[{"index":0},{"index":1}]');
assert.equal(cancelled[1], removedDimmer);

state.parCount = 3;
state.dimmerCount = 3;
context.ensureFixtures();
assert.deepEqual(state.pars.map(par => par.address), [1, 9, 5]);
assert.deepEqual(state.dimmers.map(dimmer => dimmer.address), [13, 15, 14]);
console.log("Lampen verwijderen, verwijzingen en DMX-adressen behouden: OK");
