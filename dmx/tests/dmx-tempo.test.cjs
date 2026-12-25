const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "dmx-party.js"), "utf8");
let now = 1000;
let intervals = 0;
let cleared = 0;
const beats = [];
const state = {
  partyTempoSource: "manual",
  partyManualBpm: 120,
  partyMinBrightness: 35,
  pars: [],
  partyGroups: [
    { id: "fast", type: "blinder", running: false, lampIds: [], maxBpm: 540 },
    { id: "slow", type: "blinder", running: false, lampIds: [], maxBpm: 60 },
    { id: "ambient", type: "ambient", running: false, lampIds: [], maxBpm: 540, effects: ["pingpongWave"] }
  ]
};
const element = { addEventListener() {} };
const context = vm.createContext({
  state,
  performance: { now: () => now },
  document: {
    addEventListener() {},
    getElementById() { return element; }
  },
  partyGroupsElement: { querySelectorAll: () => [] },
  stage: { querySelectorAll: () => [] },
  beatDot: { classList: { add() {}, remove() {} } },
  setInterval: () => { intervals++; return 1; },
  clearInterval: () => { cleared++; },
  setTimeout: () => 1,
  clearTimeout() {},
  saveState: () => true,
  console
});
vm.runInContext(source, context);
vm.runInContext(`
  startPartyMicrophone = async () => { throw new Error("Microfoon mag niet worden gebruikt"); };
  renderPartyGroups = () => {};
  renderLampVisuals = () => {};
  applyPartyBeat = (group, now) => beats.push([group.id, now]);
`, Object.assign(context, { beats }));

async function run() {
  for (const group of state.partyGroups) {
    await vm.runInContext(`togglePartyGroup("${group.id}")`, context);
    assert.equal(group.running, true);
  }
  assert.equal(intervals, 1);
  for (now of [1000, 1250, 1500, 1990, 2000, 2500, 3800]) {
    vm.runInContext("runPartyBeatLoop()", context);
  }
  const times = id => beats.filter(beat => beat[0] === id).map(beat => beat[1]);
  assert.deepEqual(times("fast"), [1000, 1500, 2000, 2500, 3800]);
  assert.deepEqual(times("slow"), [1000, 2000, 3800]);
  assert.deepEqual(times("ambient"), [1000, 2000, 3800]);

  for (const group of state.partyGroups) {
    await vm.runInContext(`togglePartyGroup("${group.id}")`, context);
  }
  assert.equal(cleared, 1);
  assert.equal(vm.runInContext("partyBeatTimer", context), null);

  for (const bpm of [60, 120, 240, 540]) {
    beats.length = 0;
    state.partyManualBpm = bpm;
    state.partyGroups = [{ id: "bounded", type: "blinder", running: false, lampIds: [], maxBpm: bpm }];
    now = 1000;
    await vm.runInContext('togglePartyGroup("bounded")', context);
    for (now = 1000; now <= 61000; now += 30) {
      vm.runInContext("runPartyBeatLoop()", context);
    }
    assert(Math.abs(beats.length - (bpm + 1)) <= 1, `${bpm} BPM: ${beats.length} beats`);
    await vm.runInContext('togglePartyGroup("bounded")', context);
  }
  console.log("Handmatig tempo, groepslimieten en timer: OK");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
