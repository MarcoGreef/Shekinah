const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "dmx-presets.js"), "utf8");
let viewportWidth = 320;
const fixtures = [
  { offsetLeft: 20, offsetTop: 25, offsetWidth: 132, offsetHeight: 180 },
  { offsetLeft: 560, offsetTop: 1700, offsetWidth: 132, offsetHeight: 180 }
];
const stage = {
  style: {},
  get clientWidth() { return Math.max(viewportWidth, parseInt(this.style.minWidth, 10) || 0); },
  get clientHeight() { return Math.max(1600, parseInt(this.style.minHeight, 10) || 0); },
  querySelectorAll(selector) { return selector === ".fixture" ? fixtures : []; }
};
const element = { addEventListener() {} };
const context = vm.createContext({
  stage,
  window: { addEventListener() {} },
  document: { getElementById() { return element; } },
  presetModal: element,
  presetNameInput: element
});
vm.runInContext(source, context);

vm.runInContext("fitStageToFixtures()", context);
assert(stage.clientWidth >= fixtures[1].offsetLeft + fixtures[1].offsetWidth);
assert(stage.clientHeight >= fixtures[1].offsetTop + fixtures[1].offsetHeight);

viewportWidth = 1000;
fixtures.pop();
vm.runInContext("fitStageToFixtures()", context);
assert.equal(stage.clientWidth, 1000);
assert.equal(stage.clientHeight, 1600);

console.log("Afmetingen van het lichtplan: OK");
