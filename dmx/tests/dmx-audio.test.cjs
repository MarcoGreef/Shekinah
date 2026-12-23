const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "dmx-audio.js"), "utf8");
const context = vm.createContext({ console });
vm.runInContext(source, context);
const { FrequencyAnalyzer, BeatDetector, BPMTracker, AudioInput } = context.DMXAudio;

const spectrum = new Float32Array(1024);
const analyser = {
  fftSize: 2048,
  frequencyBinCount: spectrum.length,
  getFloatFrequencyData(target) { target.set(spectrum); }
};

function frame(detector, time, kind) {
  spectrum.fill(-100);
  const fill = (low, high, db) => {
    for (let bin = Math.ceil(low / (48000 / 2048)); bin < Math.ceil(high / (48000 / 2048)); bin++) {
      spectrum[bin] = db;
    }
  };
  if (kind === "kick") fill(60, 150, -15);
  if (kind === "snare") fill(500, 2000, -18);
  if (kind === "hihat") fill(5000, 12000, -20);
  if (kind === "broadband") fill(20, 12000, -10);
  detector.process(time, 55, 1);
}

const analyzer = new FrequencyAnalyzer(analyser, 48000);
spectrum.fill(-100);
for (let i = 3; i < 7; i++) spectrum[i] = -20;
analyzer.update();
assert(analyzer.bands[1].energy > analyzer.bands[3].energy * 100);
assert(analyzer.bands[1].maxAmplitude > 0.09);
assert(analyzer.bands[1].flux > 0);
analyzer.update();
assert.equal(analyzer.bands[1].flux, 0);
assert.equal(analyzer.bands[1].energyDelta, 0);
const lowRateAnalyzer = new FrequencyAnalyzer(analyser, 4000);
lowRateAnalyzer.update();
assert(lowRateAnalyzer.bands.every(band => band.first <= band.end));
assert(Number.isFinite(lowRateAnalyzer.overallEnergy));
assert.equal(lowRateAnalyzer.bands[5].energy, 0);

const tracker = new BPMTracker();
for (let i = 0; i < 8; i++) tracker.observe(i * 500);
assert.equal(tracker.bpm, 120);
assert(tracker.confidence > 0.9);
tracker.update(8000);
assert.equal(tracker.bpm, null);
assert.equal(tracker.confidence, 0);

const detector = new BeatDetector();
assert.equal(detector.bands.length, 6);
detector.attach(analyser, 48000);
const events = [];
detector.onBeat(event => events.push(event));
for (let time = 0; time <= 10000; time += 20) {
  let kind;
  if (time >= 400 && (time - 400) % 500 === 0) kind = "kick";
  else if (time >= 650 && (time - 650) % 500 < 20) kind = "snare";
  else if (time >= 520 && (time - 520) % 250 < 20) kind = "hihat";
  frame(detector, time, kind);
}
assert(events.some(event => event.type === "kick"), "geen kickdetectie");
assert(events.some(event => event.type === "snare"), "geen snaredetectie");
assert(events.some(event => event.type === "hihat"), "geen hi-hatdetectie");
assert(Math.abs(detector.bpm - 120) <= 5, `onverwachte BPM: ${detector.bpm}`);
assert(detector.bpmConfidence >= 0.5);
assert(events.every(event => event.energy >= 0 && event.confidence >= 0 && event.confidence <= 1));
const beforeImpulse = events.length;
frame(detector, 10020, "kick");
frame(detector, 10040);
assert.equal(events.length, beforeImpulse, "onregelmatige impuls mag geen kick zijn");
frame(detector, 10400, "broadband");
frame(detector, 10420);
assert.equal(events.length, beforeImpulse, "brede impuls mag geen beat zijn");
for (let time = 10440; time < 15000; time += 20) frame(detector, time);
assert.equal(detector.bpm, null);
assert.equal(detector.beatConfidence, 0);

const isolated = new BeatDetector();
isolated.attach(analyser, 48000);
let isolatedBeats = 0;
isolated.onBeat(() => { isolatedBeats++; });
for (let time = 0; time < 1000; time += 20) frame(isolated, time, time === 500 ? "broadband" : undefined);
assert.equal(isolatedBeats, 0);
const beforeReset = events.length;
detector.attach(analyser, 48000);
for (let time = 0; time <= 4000; time += 20) {
  frame(detector, time, time >= 400 && (time - 400) % 500 === 0 ? "kick" : undefined);
}
assert(events.length > beforeReset, "listeners moeten na reset actief blijven");

const constantNoise = new BeatDetector();
constantNoise.attach(analyser, 48000);
let noiseBeats = 0;
constantNoise.onBeat(() => { noiseBeats++; });
for (let time = 0; time < 4000; time += 20) {
  spectrum.fill(-60);
  constantNoise.process(time, 55, 1);
}
assert.equal(noiseBeats, 0);

async function testAudioInput() {
  const statuses = [];
  let stopped = 0;
  let closed = 0;
  const track = { readyState: "live", addEventListener() {}, stop() { stopped++; this.readyState = "ended"; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  context.navigator = { mediaDevices: { getUserMedia: async () => stream } };
  context.AudioContext = class {
    constructor() { this.state = "running"; }
    addEventListener() {}
    createAnalyser() { return {}; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    async close() { closed++; this.state = "closed"; }
  };
  const input = new AudioInput(status => statuses.push(status));
  await input.start("");
  assert.equal(input.stream, stream);
  assert.equal(input.analyser.fftSize, 2048);
  await input.stop();
  assert.equal(stopped, 1);
  assert.equal(closed, 1);
  assert.equal(input.stream, null);
  context.navigator.mediaDevices.getUserMedia = async () => { throw new Error("geen toestemming"); };
  await assert.rejects(input.start(""), /geen toestemming/);
  assert.equal(input.context, null);
}

testAudioInput().then(() => {
  console.log("Audioanalyse, ritme, stilte en microfoonbeheer: OK");
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
