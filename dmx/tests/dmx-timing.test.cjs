const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(path.join(__dirname, "..", "dmx.js"), "utf8");

function createHarness({ writeDelay = 0, rejectBreak = false } = {}) {
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  const frames = [];
  const signals = [];
  let activeWrites = 0;
  let maxActiveWrites = 0;
  let closed = 0;
  const elements = {
    dmxRateStatus: { textContent: "" },
    statusText: { textContent: "" },
    connectionStatus: { classList: { remove() {} } },
    connectBtn: { disabled: false, textContent: "" }
  };
  const setTimer = (callback, delay = 0) => {
    const id = nextTimer++;
    timers.set(id, { callback, at: now + Math.max(0, delay) });
    return id;
  };
  const clearTimer = id => timers.delete(id);
  const clock = { now: () => (now += 0.01) };

  class FakeMessageChannel {
    constructor() {
      this.port1 = { onmessage: null };
      this.port2 = {
        postMessage: data => setTimer(() => this.port1.onmessage({ data }), 0)
      };
    }
  }

  const writer = {
    async write(bytes) {
      activeWrites++;
      maxActiveWrites = Math.max(maxActiveWrites, activeWrites);
      const frame = { started: now, bytes: Array.from(bytes) };
      frames.push(frame);
      if (writeDelay) await new Promise(resolve => setTimer(resolve, writeDelay));
      frame.completed = now;
      activeWrites--;
    },
    releaseLock() {}
  };
  const port = {
    getInfo: () => ({}),
    open: async () => {},
    close: async () => { closed++; },
    setSignals: async signal => {
      if (rejectBreak) throw new Error("BREAK unsupported");
      signals.push({ time: now, value: signal.break });
    },
    writable: { getWriter: () => writer }
  };
  const state = {
    master: 100,
    parCount: 1,
    pars: [{ address: 1, color: "#123456", dimmer: 50 }],
    dimmers: []
  };
  const window = { getDMXState: () => state };
  vm.runInNewContext(source, {
    window,
    document: { getElementById: id => elements[id] || null },
    navigator: { serial: { requestPort: async () => port, addEventListener() {} } },
    performance: clock,
    MessageChannel: FakeMessageChannel,
    setTimeout: setTimer,
    clearTimeout: clearTimer,
    console: { info() {}, log() {}, warn() {}, error() {}, debug() {} }
  });

  async function advance(milliseconds) {
    const end = now + milliseconds;
    for (let iterations = 0; iterations < 10000; iterations++) {
      for (let i = 0; i < 10; i++) await Promise.resolve();
      const next = Array.from(timers.entries()).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) {
        now = end;
        for (let i = 0; i < 10; i++) await Promise.resolve();
        return;
      }
      timers.delete(next[0]);
      now = Math.max(now, next[1].at);
      next[1].callback();
    }
    throw new Error("Te veel geplande taken");
  }

  return {
    controller: window.dmx, frames, signals, elements, advance, state, window,
    get activeWrites() { return activeWrites; },
    get maxActiveWrites() { return maxActiveWrites; },
    get closed() { return closed; }
  };
}

function frameRate(frames) {
  return (frames.length - 1) * 1000 / (frames[frames.length - 1].started - frames[0].started);
}

async function run() {
  const normal = createHarness();
  await normal.controller.connect();
  await normal.advance(3000);
  assert(Math.abs(frameRate(normal.frames) - 40) < 0.1);
  assert(normal.frames.every(frame => frame.bytes.length === 513 && frame.bytes[0] === 0));
  assert.strictEqual(normal.maxActiveWrites, 1);
  for (let i = 0; i < normal.frames.length - 1; i++) {
    assert(normal.signals[2 * (i + 1)].time - normal.frames[i].completed >= 22.572);
  }
  assert(normal.elements.dmxRateStatus.textContent.includes("doel 40 Hz"));

  normal.state.pars[0].dimmer = 80;
  await normal.advance(26);
  assert.strictEqual(normal.frames[normal.frames.length - 1].bytes[1], 204);
  normal.window.getDMXOutputState = () => ({
    ...normal.state,
    pars: [{ ...normal.state.pars[0], dimmer: 25 }]
  });
  await normal.advance(26);
  assert.strictEqual(normal.frames[normal.frames.length - 1].bytes[1], 64);
  delete normal.window.getDMXOutputState;
  const generation = normal.controller.generation;
  normal.controller.setFrameRate(40);
  assert.strictEqual(normal.controller.generation, generation);
  normal.controller.setFrameRate(20);
  const start = normal.frames.length;
  await normal.advance(2500);
  assert(Math.abs(frameRate(normal.frames.slice(start)) - 20) < 0.1);
  assert.throws(() => normal.controller.setFrameRate(41));
  normal.controller.stopTransmission();
  await normal.advance(100);
  await normal.controller.disconnect();

  const slow = createHarness({ writeDelay: 70 });
  await slow.controller.connect();
  await slow.advance(2500);
  assert.strictEqual(slow.maxActiveWrites, 1);
  assert(slow.frames.length >= 20 && slow.frames.length <= 30);
  assert(slow.elements.dmxRateStatus.textContent.includes("niet gehaald"));
  const disconnect = slow.controller.disconnect();
  await slow.advance(100);
  await disconnect;
  assert.strictEqual(slow.activeWrites, 0);
  assert.strictEqual(slow.closed, 1);
  const stoppedAt = slow.frames.length;
  await slow.advance(100);
  assert.strictEqual(slow.frames.length, stoppedAt);

  const unsupported = createHarness({ rejectBreak: true });
  await unsupported.controller.connect();
  await unsupported.advance(100);
  assert.strictEqual(unsupported.frames.length, 0);
  assert.strictEqual(unsupported.controller.connected, false);
  assert.strictEqual(unsupported.closed, 1);
  assert(unsupported.elements.statusText.textContent.includes("mislukt"));
  assert(unsupported.elements.dmxRateStatus.textContent.includes("BREAK"));

  console.log("DMX-timing, vertraging en foutafhandeling: OK");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
