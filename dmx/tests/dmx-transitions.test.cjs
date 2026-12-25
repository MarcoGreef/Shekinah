const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

let now = 1000;
let nextFrame;
let renders = 0;
const par = { color: "#000000", dimmer: 0 };
const dimmer = { dimmer: 20 };
const state = { manualTransitionMs: 500, pars: [par], dimmers: [dimmer] };
const context = vm.createContext({
  state,
  window: {},
  performance: { now: () => now },
  requestAnimationFrame: callback => { nextFrame = callback; return 1; },
  renderTransitionVisuals: () => { renders++; }
});
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "dmx-transitions.js"), "utf8"), context);
context.transitionFixture(par, { color: "#FFFFFF", dimmer: 100 });
context.transitionFixture(dimmer, { dimmer: 80 });
assert.equal(par.color, "#FFFFFF");
assert.equal(par.dimmer, 100);
assert.equal(context.window.getDMXOutputState().pars[0].color, "#000000");
now = 1250;
let output = context.window.getDMXOutputState();
assert.equal(output.pars[0].color, "#808080");
assert.equal(output.pars[0].dimmer, 50);
assert.equal(output.dimmers[0].dimmer, 50);

context.transitionFixture(par, { color: "#FF0000" });
assert.equal(context.window.getDMXOutputState().pars[0].color, "#808080");
context.cancelFixtureTransitions(par, ["dimmer"]);
par.dimmer = 35;
now = 1500;
output = context.window.getDMXOutputState();
assert.equal(output.pars[0].color, "#C04040");
assert.equal(output.pars[0].dimmer, 35);
assert.equal(output.dimmers[0].dimmer, 80);
nextFrame(now);
assert.equal(renders, 1);
now = 1750;
nextFrame(now);
assert.equal(context.window.getDMXOutputState(), state);
assert.equal(par.color, "#FF0000");

state.manualTransitionMs = 0;
context.transitionFixture(par, { color: "#0000FF", dimmer: 5 });
assert.equal(context.window.getDMXOutputState().pars[0].color, "#0000FF");
assert.equal(context.window.getDMXOutputState().pars[0].dimmer, 5);
console.log("Handmatige overgangen, onderbreken en directe uitvoer: OK");
