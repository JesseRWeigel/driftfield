"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const { performance } = require("node:perf_hooks");

const root = __dirname;
const source = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scriptMatch = source.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) {
  throw new Error("Inline application script was not found");
}

const calls = [];

class FakeAudioParam {
  constructor(value = 0) {
    this.value = value;
  }

  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
  exponentialRampToValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
}

class FakeAudioNode {
  connect(target) {
    calls.push(["connect", this.kind, target.kind || "AudioParam"]);
    return target;
  }
}

class FakeGain extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "GainNode";
    this.gain = new FakeAudioParam(1);
  }
}

class FakeOscillator extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "OscillatorNode";
    this.type = "sine";
    this.frequency = new FakeAudioParam(440);
    this.detune = new FakeAudioParam(0);
  }

  start(when) {
    calls.push(["start", "OscillatorNode", when]);
  }

  stop(when) {
    calls.push(["stop", "OscillatorNode", when]);
  }

  addEventListener() {}
}

class FakeBiquad extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "BiquadFilterNode";
    this.type = "lowpass";
    this.frequency = new FakeAudioParam(350);
    this.Q = new FakeAudioParam(1);
  }
}

class FakeStereoPanner extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "StereoPannerNode";
    this.pan = new FakeAudioParam(0);
  }
}

class FakeCompressor extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "DynamicsCompressorNode";
    this.threshold = new FakeAudioParam(-24);
    this.knee = new FakeAudioParam(30);
    this.ratio = new FakeAudioParam(12);
    this.attack = new FakeAudioParam(0.003);
    this.release = new FakeAudioParam(0.25);
  }
}

class FakeConvolver extends FakeAudioNode {
  constructor() {
    super();
    this.kind = "ConvolverNode";
    this.buffer = null;
  }
}

class FakeBuffer {
  constructor(channels, frames, sampleRate) {
    this.numberOfChannels = channels;
    this.length = frames;
    this.sampleRate = sampleRate;
    this.duration = frames / sampleRate;
    this.data = Array.from({ length: channels }, () => new Float32Array(frames));
  }

  getChannelData(channel) {
    return this.data[channel];
  }
}

class FakeAudioContext {
  constructor() {
    this.kind = "AudioContext";
    this.sampleRate = 48000;
    this.state = "suspended";
    this.destination = Object.assign(new FakeAudioNode(), { kind: "AudioDestinationNode" });
    this.startedAt = performance.now();
    this.timeScale = 900;
    calls.push(["create", "AudioContext"]);
  }

  get currentTime() {
    return ((performance.now() - this.startedAt) / 1000) * this.timeScale;
  }

  createGain() { return new FakeGain(); }
  createOscillator() { return new FakeOscillator(); }
  createBiquadFilter() { return new FakeBiquad(); }
  createStereoPanner() { return new FakeStereoPanner(); }
  createDynamicsCompressor() { return new FakeCompressor(); }
  createConvolver() { return new FakeConvolver(); }
  createBuffer(channels, frames, sampleRate) { return new FakeBuffer(channels, frames, sampleRate); }

  async resume() {
    this.state = "running";
    calls.push(["state", "running"]);
  }

  async close() {
    this.state = "closed";
    calls.push(["state", "closed"]);
  }
}

class FakeGradient {
  addColorStop() {}
}

class FakeCanvasContext {
  setTransform() {}
  clearRect() {}
  createRadialGradient() { return new FakeGradient(); }
  fillRect() {}
  beginPath() {}
  arc() {}
  fill() {}
}

class FakeStyle {
  constructor() {
    this.values = new Map();
  }

  setProperty(name, value) {
    this.values.set(name, value);
  }
}

class FakeElement {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.textContent = "";
    this.value = "";
    this.min = "";
    this.max = "";
    this.disabled = false;
    this.dataset = {};
    this.style = new FakeStyle();
    this.attributes = new Map();
    this.children = [];
    this.innerHTML = "";
  }

  addEventListener() {}
  append(child) { this.children.push(child); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getBoundingClientRect() { return { width: 900, height: 700 }; }
  getContext() { return new FakeCanvasContext(); }
  querySelector() { return null; }
}

const controlWord = new FakeElement("span");
controlWord.textContent = "Enter field";
const play = new FakeElement("button");
play.querySelector = selector => selector === ".control-word" ? controlWord : null;
const canvas = new FakeElement("canvas");
const body = new FakeElement("body");
body.dataset.playing = "false";
const heading = new FakeElement("h1");
heading.textContent = "Drift field";
const elements = new Map([
  ["#field-canvas", canvas],
  ["#play", play],
  ["#status-text", new FakeElement("span")],
  ["#elapsed", new FakeElement("span")],
  ["#density", Object.assign(new FakeElement("input"), { value: "52", min: "20", max: "86" })],
  ["#density-value", new FakeElement("output")],
  ["#haze", Object.assign(new FakeElement("input"), { value: "64", min: "20", max: "92" })],
  ["#haze-value", new FakeElement("output")],
  ["#loops", new FakeElement("div")],
  ["#event-count", new FakeElement("span")],
  ["h1", heading]
]);

const document = {
  body,
  activeElement: new FakeElement("div"),
  querySelector(selector) {
    if (selector.startsWith("[data-layer=")) {
      return new FakeElement("span");
    }
    return elements.get(selector) || null;
  },
  createElement(tagName) {
    return new FakeElement(tagName);
  }
};

const sandbox = {
  console,
  crypto: webcrypto,
  document,
  location: { search: "" },
  matchMedia: () => ({ matches: false }),
  performance: {
    now: () => performance.now(),
    getEntriesByType: () => []
  },
  URLSearchParams,
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
  Float32Array,
  Math,
  Map,
  Set,
  Object,
  Number,
  String,
  Array,
  Error
};
sandbox.window = sandbox;
sandbox.window.AudioContext = FakeAudioContext;
sandbox.window.webkitAudioContext = FakeAudioContext;
sandbox.window.devicePixelRatio = 1;
sandbox.window.requestAnimationFrame = () => 1;
sandbox.window.addEventListener = () => {};
sandbox.window.setInterval = setInterval;
sandbox.window.clearInterval = clearInterval;
sandbox.window.setTimeout = setTimeout;

vm.createContext(sandbox);
vm.runInContext(scriptMatch[1], sandbox, { filename: "index.html:inline-script" });

async function verify() {
  const api = sandbox.window.__driftfield;
  if (!api || api.version !== "1.0.0") {
    throw new Error("Runtime API was not initialized");
  }

  await api.start();
  await new Promise(resolve => setTimeout(resolve, 240));
  const running = api.diagnostics();
  const impulseWrites = calls.filter(call => call[0] === "create" && call[1] === "AudioContext").length;
  const oscillatorStarts = calls.filter(call => call[0] === "start" && call[1] === "OscillatorNode").length;
  const connections = calls.filter(call => call[0] === "connect");

  const checks = {
    audioContextRunning: running.audioState === "running",
    generatedStereoImpulse: running.impulseChannels === 2 && running.impulseSeconds >= 5,
    fourIndependentClocks: running.loopPeriods.length === 4 && new Set(running.loopPeriods).size === 4,
    fixedDorianMode: running.mode === "D Dorian" && running.modeSteps.join(",") === "0,2,3,5,7,9,10",
    layeredEventsScheduled: running.activeVoices >= 4 && running.eventCount >= 4,
    oscillatorBankStarted: oscillatorStarts >= 12,
    graphConnected: connections.length >= 30,
    antiRepeatWindowActive: running.antiRepeatWindow === 60 && running.recentUniqueEvents >= 4,
    schedulingPassedTwoMinutes: running.clockHorizon >= 120,
    renderedEventsStayUnique: running.renderedEventsAudited >= 12 && running.duplicateRenderedEvents === 0,
    minuteChronologyNeverLoops: running.chronologyMarkers.length === 3 && new Set(running.chronologyMarkers).size === 3,
    generatedWithoutExternalResources: running.externalResources === 0,
    controlEnteredPlayingState: body.dataset.playing === "true" && play.attributes.get("aria-pressed") === "true",
    singleAudioContext: impulseWrites === 1
  };
  const failed = Object.entries(checks).filter(([, value]) => !value).map(([name]) => name);
  if (failed.length) {
    throw new Error(`Runtime checks failed: ${failed.join(", ")}`);
  }

  await api.stop();
  const stopped = api.diagnostics();
  if (stopped.playing || stopped.audioState !== "absent" || body.dataset.playing !== "false") {
    throw new Error("Audio engine did not shut down cleanly");
  }

  process.stdout.write(`PASS driftfield runtime integration\n${JSON.stringify({ checks, running, stopped }, null, 2)}\n`);
}

verify().catch(error => {
  process.stderr.write(`FAIL driftfield runtime integration\n${error.stack || error.message}\n`);
  process.exitCode = 1;
});
