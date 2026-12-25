const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor() {
    this.handlers = {};
    this.children = [];
    this.value = "";
    this.classList = { add() {}, remove() {}, contains() { return false; } };
  }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  add(option) { this.children.push(option); }
  get options() { return this.children; }
  setAttribute() {}
  focus() {}
}

const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  },
  createElement: () => new Element(),
  addEventListener() {}
};
let devices = [];
let saveResults = [];
let saveCalls = [];
let switchCalls = [];
let switchError = false;
let releaseSwitch;
let waitForSwitch = false;
let permissionRequests = 0;
let temporaryStops = 0;
let permissionError = false;
const context = vm.createContext({
  document,
  window: {},
  console: { error() {} },
  navigator: { mediaDevices: {
    enumerateDevices: async () => devices,
    getUserMedia: async () => {
      permissionRequests++;
      if (permissionError) throw new Error("permission");
      return { getTracks: () => [{ stop() { temporaryStops++; } }] };
    }
  } },
  Option: function(text, value) { this.text = text; this.value = value; },
  audioInput: document.getElementById("audioInput"),
  audioInputStatus: document.getElementById("audioInputStatus"),
  state: { audioInputId: "", partyDetectionSensitivity: 55, partyDetectionThreshold: 1 },
  DMXAudio: { BANDS: [], AudioVisualizer: class { start() {} stop() {} } },
  getPartyDetector: () => ({ onBeat() {} }),
  showAudioInputs: undefined,
  partyAudio: null,
  partyTempoBusy: false,
  saveState() {
    saveCalls.push(context.state.audioInputId);
    return saveResults.length ? saveResults.shift() : true;
  },
  setPartyTempoBusy(value) { context.partyTempoBusy = value; },
  async switchPartyAudioInput(value) {
    switchCalls.push(value);
    if (waitForSwitch) await new Promise(resolve => { releaseSwitch = resolve; });
    if (switchError) throw new Error("device");
  }
});
const ui = fs.readFileSync(path.join(__dirname, "..", "dmx-ui.js"), "utf8");
vm.runInContext(ui.slice(ui.indexOf("const audioInputsRequests"), ui.indexOf("refreshAudioInputsBtn.addEventListener")), context);
const party = fs.readFileSync(path.join(__dirname, "..", "dmx-party.js"), "utf8");
vm.runInContext(party.slice(party.indexOf("function updateAudioDebugButtons"), party.indexOf("function createPartyShortcut")), context);
context.initializeAudioDebug();

async function main() {
  const input = elements.get("audioDebugInput");
  const status = elements.get("audioDebugInputStatus");
  devices = [
    { kind: "audioinput", deviceId: "mic1", label: "Microfoon 1" },
    { kind: "audioinput", deviceId: "mic2", label: "Microfoon 2" }
  ];
  await context.loadAudioInputs(input, status);
  assert.equal(input.children.length, 3);
  await elements.get("refreshAudioDebugInputs").handlers.click();
  assert.equal(permissionRequests, 1);
  assert.equal(temporaryStops, 1);
  context.partyAudio = { stream: { getAudioTracks: () => [{ readyState: "live" }] } };
  await elements.get("refreshAudioDebugInputs").handlers.click();
  assert.equal(permissionRequests, 1);
  context.partyAudio = null;
  permissionError = true;
  await elements.get("refreshAudioDebugInputs").handlers.click();
  assert.match(status.textContent, /Microfoontoegang mislukt/);
  assert.equal(context.partyTempoBusy, false);
  permissionError = false;

  input.value = "mic1";
  await input.handlers.change();
  assert.equal(context.state.audioInputId, "mic1");
  assert.deepEqual(saveCalls, ["mic1"]);
  assert.deepEqual(switchCalls, ["mic1"]);

  waitForSwitch = true;
  input.value = "mic2";
  const pending = input.handlers.change();
  assert.equal(context.partyTempoBusy, true);
  releaseSwitch();
  await pending;
  assert.equal(context.state.audioInputId, "mic2");
  assert.equal(context.partyTempoBusy, false);

  waitForSwitch = false;
  switchError = true;
  input.value = "mic1";
  await input.handlers.change();
  assert.equal(context.state.audioInputId, "mic2");
  assert.equal(input.value, "mic2");
  assert.deepEqual(saveCalls.slice(-2), ["mic1", "mic2"]);
  assert.match(status.textContent, /vorige ingang/);

  waitForSwitch = true;
  input.value = "mic1";
  const interrupted = input.handlers.change();
  input.replaceChildren({ value: "" }, { value: "mic1" });
  releaseSwitch();
  await interrupted;
  assert.equal(input.value, "mic2");
  assert.equal(input.children.at(-1).disabled, true);
  waitForSwitch = false;

  saveResults = [false];
  const switchesBefore = switchCalls.length;
  input.value = "mic1";
  await input.handlers.change();
  assert.equal(input.value, "mic2");
  assert.equal(switchCalls.length, switchesBefore);
  assert.match(status.textContent, /niet worden opgeslagen/);

  saveResults = [true, false];
  input.value = "mic1";
  await input.handlers.change();
  assert.equal(input.value, "mic2");
  assert.match(status.textContent, /vorige keuze kon niet worden opgeslagen/);

  devices = [];
  await context.loadAudioInputs(input, status);
  assert.equal(input.value, "mic2");
  assert.match(input.children.at(-1).text, /niet zichtbaar/);
  console.log("Microfoonselectie, wisselen en foutafhandeling: OK");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
