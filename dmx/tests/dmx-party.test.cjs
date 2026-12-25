const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "dmx-party.js"), "utf8");
const math = Object.create(Math);
math.random = () => 0;
const group = {
  id: "group",
  type: "blinder",
  running: true,
  lampIds: [0, 1, 2, 3],
  effects: [],
  maxBpm: 540,
  minBrightness: 20,
  maxBrightness: 80
};
const state = {
  partyGroups: [group],
  partyMinBrightness: 35,
  pars: [
    { x: 400, y: 200, color: "#000000", dimmer: 20 },
    { x: 20, y: 0, color: "#000000", dimmer: 20 },
    { x: 24, y: 204, color: "#000000", dimmer: 20 },
    { x: 404, y: 4, color: "#000000", dimmer: 20 }
  ]
};
const context = vm.createContext({
  state,
  Math: math,
  PARTY_EFFECTS: {
    randomFlash: "Random Flash",
    groupFlash: "Groepsflits",
    alternatingFlash: "Alternating Flash",
    pingpongWave: "Pingpong Wave",
    knightRider: "Knight Rider",
    horizontalChaser: "Chaser horizontaal",
    verticalChaser: "Chaser verticaal"
  },
  COLOR_SCHEMES: { djParty: ["#FF0000", "#00FF00", "#0000FF"] },
  LEGACY_SCHEMES: {},
  document: {
    addEventListener() {},
    getElementById() { return { addEventListener() {} }; }
  }
});
vm.runInContext(source, context);

function run(code) {
  return vm.runInContext(code, context);
}

function movement(effect, step) {
  context.testGroup = group;
  context.testEffect = effect;
  context.testStep = step;
  run("applyPartyMovement(testGroup, 0, 200, { effect: testEffect, step: testStep })");
  return state.pars.map(par => par.dimmer);
}

assert.deepEqual(movement("horizontalChaser", 0), [20, 80, 80, 20]);
assert.deepEqual(movement("horizontalChaser", 1), [80, 20, 20, 80]);
assert.deepEqual(movement("verticalChaser", 0), [20, 80, 20, 80]);
assert.deepEqual(movement("pingpongWave", 0), [20, 80, 20, 20]);
assert.deepEqual(movement("pingpongWave", 3), [20, 20, 80, 20]);
assert.deepEqual(movement("pingpongWave", 4), [80, 20, 20, 20]);
assert.deepEqual(movement("knightRider", 2), [80, 35, 20, 50]);
assert.deepEqual(movement("alternatingFlash", 0), [80, 80, 20, 20]);
assert.deepEqual(movement("alternatingFlash", 1), [20, 20, 80, 80]);
assert.deepEqual(movement("randomFlash", 0), [80, 80, 80, 80]);
assert.deepEqual(movement("groupFlash", 0), [80, 80, 80, 80]);
assert.deepEqual(state.pars.map(par => par.color), Array(4).fill("#FF0000"));
assert.deepEqual(movement("groupFlash", 1), [80, 80, 80, 80]);
assert.deepEqual(state.pars.map(par => par.color), Array(4).fill("#00FF00"));
assert(state.pars.every(par => par._partyFlashUntil === 50));
math.random = () => 0.99;
assert.deepEqual(movement("randomFlash", 0), [20, 20, 20, 80]);
math.random = () => 0;

group.effects = ["pingpongWave", "knightRider"];
const effects = Array.from({ length: 17 }, () => {
  const result = run("nextPartyEffect(state.partyGroups[0])");
  return [result.effect, result.step];
});
assert.deepEqual(effects[0], ["pingpongWave", 0]);
assert.deepEqual(effects[7], ["pingpongWave", 7]);
assert.deepEqual(effects[8], ["knightRider", 0]);
assert.deepEqual(effects[16], ["pingpongWave", 8]);
group.effects = ["knightRider"];
assert.equal(run("nextPartyEffect(state.partyGroups[0]).effect"), "knightRider");
group.effects = [];
assert.equal(run("nextPartyEffect(state.partyGroups[0])"), null);
group.effects = ["pingpongWave"];
const singleSteps = Array.from({ length: 10 }, () => run("nextPartyEffect(state.partyGroups[0]).step"));
assert.deepEqual(singleSteps, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
group.effects = [];
run("nextPartyEffect(state.partyGroups[0])");

group.type = "ambient";
state.pars.forEach((par, index) => { par.color = index % 2 ? "#FF0000" : "#0000FF"; });
movement("groupFlash", 0);
run("state.pars.forEach((par, index) => advanceAmbientTransition(state.partyGroups[0], index, 400))");
assert.equal(new Set(state.pars.map(par => par.color)).size, 1);
run("state.pars.forEach((par, index) => advanceAmbientTransition(state.partyGroups[0], index, 800))");
assert.deepEqual(state.pars.map(par => par.color), Array(4).fill("#FF0000"));
movement("groupFlash", 1);
assert(state.pars.every((par, index) =>
  run(`ambientTransitions.get(transitionKey(state.partyGroups[0], ${index})).toDimmer`) === 20));
assert(state.pars.every((par, index) =>
  run(`ambientTransitions.get(transitionKey(state.partyGroups[0], ${index})).toColor`) === "#FF0000"));
movement("groupFlash", 2);
assert(state.pars.every((par, index) =>
  run(`ambientTransitions.get(transitionKey(state.partyGroups[0], ${index})).toColor`) === "#00FF00"));
run("ambientTransitions.clear()");
group.effects = ["horizontalChaser"];
state.pars.forEach(par => { par.dimmer = 20; });
assert.equal(run("getPartyBeatInterval(state.partyGroups[0])"), 1000);
assert.equal(run("triggerPartyGroupBeat(state.partyGroups[0], 1000)"), true);
assert.equal(run("triggerPartyGroupBeat(state.partyGroups[0], 1200)"), false);
assert.equal(run("ambientTransitions.get(transitionKey(state.partyGroups[0], 1)).duration"), 800);
const start = state.pars[1].dimmer;
run("advanceAmbientTransition(state.partyGroups[0], 1, 1400)");
assert(state.pars[1].dimmer > start && state.pars[1].dimmer < 80);
run("advanceAmbientTransition(state.partyGroups[0], 1, 1800)");
assert.equal(state.pars[1].dimmer, 80);
assert.equal(run("triggerPartyGroupBeat(state.partyGroups[0], 2000)"), true);

group.type = "blinder";
assert(run("getPartyBeatInterval(state.partyGroups[0])") < 200);
movement("horizontalChaser", 0);
assert.equal(state.pars[1]._partyFlashUntil, 50);
run("decayPartyEffects(51)");
assert.equal(state.pars[1].dimmer, 20);

const other = { ...group, id: "other", lampIds: [1], type: "blinder" };
state.partyGroups.unshift(other);
state.pars[1].dimmer = 63;
movement("horizontalChaser", 0);
assert.equal(state.pars[1].dimmer, 63);

console.log("Partyeffecten, lichtplanvolgorde en snelheid: OK");
