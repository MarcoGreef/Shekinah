(function (root) {
  const BANDS = [
    { id: "subBass", label: "Sub-bass", low: 20, high: 60, type: "bass", cooldown: 140 },
    { id: "bass", label: "Bass / kick", low: 60, high: 150, type: "kick", cooldown: 160 },
    { id: "lowMid", label: "Low-mid", low: 150, high: 500, type: "mid", cooldown: 120 },
    { id: "mid", label: "Mid / snare", low: 500, high: 2000, type: "snare", cooldown: 160 },
    { id: "highMid", label: "High-mid", low: 2000, high: 5000, type: "high", cooldown: 100 },
    { id: "high", label: "High / hi-hat", low: 5000, high: 12000, type: "hihat", cooldown: 80 }
  ];

  class AudioInput {
    constructor(onStatus) {
      this.onStatus = onStatus;
      this.context = null;
      this.analyser = null;
      this.source = null;
      this.stream = null;
    }

    async request(deviceId) {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microfoon opnemen wordt niet ondersteund.");
      }
      return navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          autoGainControl: false,
          echoCancellation: false,
          noiseSuppression: false
        }
      });
    }

    connect(stream) {
      let source;
      try {
        source = this.context.createMediaStreamSource(stream);
        source.connect(this.analyser);
      } catch (error) {
        stream.getTracks().forEach(track => track.stop());
        throw error;
      }
      const oldSource = this.source;
      const oldStream = this.stream;
      this.source = source;
      this.stream = stream;
      stream.getAudioTracks().forEach(track => {
        track.addEventListener("ended", () => {
          if (this.stream === stream) this.onStatus("ended");
        });
      });
      if (oldSource) oldSource.disconnect();
      if (oldStream) oldStream.getTracks().forEach(track => track.stop());
    }

    async start(deviceId) {
      if (this.context && this.stream?.getAudioTracks().some(track => track.readyState === "live")) {
        await this.context.resume();
        return;
      }
      if (this.context) await this.stop();
      const stream = await this.request(deviceId);
      try {
        this.context = new AudioContext();
        const context = this.context;
        context.addEventListener("statechange", () => {
          if (this.context === context) this.onStatus(context.state);
        });
        this.analyser = context.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0;
        this.analyser.minDecibels = -100;
        this.analyser.maxDecibels = -10;
        this.connect(stream);
        if (context.state === "suspended") await context.resume();
      } catch (error) {
        stream.getTracks().forEach(track => track.stop());
        await this.stop();
        throw error;
      }
    }

    async switchDevice(deviceId) {
      if (!this.context || this.context.state === "closed") return;
      const stream = await this.request(deviceId);
      this.connect(stream);
    }

    async stop() {
      const context = this.context;
      const source = this.source;
      const stream = this.stream;
      this.context = null;
      this.analyser = null;
      this.source = null;
      this.stream = null;
      if (source) source.disconnect();
      if (stream) stream.getTracks().forEach(track => track.stop());
      if (context && context.state !== "closed") await context.close();
    }
  }

  class FrequencyAnalyzer {
    constructor(analyser, sampleRate) {
      this.analyser = analyser;
      this.spectrum = new Float32Array(analyser.frequencyBinCount);
      this.previous = new Float32Array(analyser.frequencyBinCount);
      const binWidth = sampleRate / analyser.fftSize;
      this.bands = BANDS.map(band => ({
        ...band,
        first: Math.min(analyser.frequencyBinCount, Math.max(1, Math.ceil(band.low / binWidth))),
        end: Math.min(analyser.frequencyBinCount, Math.ceil(band.high / binWidth)),
        energy: 0,
        maxAmplitude: 0,
        energyDelta: 0,
        flux: 0,
        threshold: 0,
        lastBeatTimestamp: null
      }));
      this.overallEnergy = 0;
    }

    update() {
      this.analyser.getFloatFrequencyData(this.spectrum);
      let overallPower = 0;
      let overallBins = 0;
      for (const band of this.bands) {
        let power = 0;
        let peak = 0;
        let flux = 0;
        const count = Math.max(1, band.end - band.first);
        for (let bin = band.first; bin < band.end; bin++) {
          const db = this.spectrum[bin];
          const amplitude = Number.isFinite(db) ? Math.pow(10, db / 20) : 0;
          power += amplitude * amplitude;
          peak = Math.max(peak, amplitude);
          flux += Math.max(0, amplitude - this.previous[bin]);
          this.previous[bin] = amplitude;
        }
        const energy = Math.sqrt(power / count);
        band.energyDelta = energy - band.energy;
        band.energy = energy;
        band.maxAmplitude = peak;
        band.flux = flux / count;
        overallPower += power;
        overallBins += band.end - band.first;
      }
      this.overallEnergy = Math.sqrt(overallPower / Math.max(1, overallBins));
      return this.bands;
    }
  }

  class OnsetDetector {
    constructor() {
      this.states = BANDS.map(() => ({
        history: new Float32Array(48),
        index: 0,
        count: 0,
        sum: 0,
        sumSquares: 0,
        noise: 0.00004,
        previousFlux: 0,
        beforeFlux: 0,
        previousEnergy: 0,
        previousDelta: 0,
        previousThreshold: 0,
        previousTime: 0,
        lastOnset: -Infinity
      }));
      this.onsets = new Array(BANDS.length).fill(null);
    }

    update(bands, now, sensitivity, thresholdScale) {
      const sensitivityFactor = 1.65 - Math.max(20, Math.min(90, sensitivity)) / 100;
      for (let i = 0; i < bands.length; i++) {
        const band = bands[i];
        const s = this.states[i];
        const mean = s.count ? s.sum / s.count : 0;
        const deviation = s.count ? Math.sqrt(Math.max(0, s.sumSquares / s.count - mean * mean)) : 0;
        const threshold = Math.max(0.000025, (mean * 1.15 + deviation * 0.8) * sensitivityFactor * thresholdScale);
        band.threshold = threshold;
        this.onsets[i] = null;
        if (s.count >= 4 &&
            s.previousFlux > s.beforeFlux && s.previousFlux >= band.flux &&
            s.previousFlux > s.previousThreshold &&
            s.previousEnergy > Math.max(0.00008, s.noise * 1.2) &&
            s.previousDelta > s.previousEnergy * 0.015 &&
            s.previousFlux > s.previousEnergy * 0.045 &&
            s.previousTime - s.lastOnset >= band.cooldown) {
          s.lastOnset = s.previousTime;
          this.onsets[i] = {
            timestamp: s.previousTime,
            energy: s.previousEnergy,
            strength: Math.min(1, s.previousFlux / Math.max(s.previousThreshold * 3, 0.00001))
          };
        }
        s.noise += (band.energy - s.noise) * (band.energy < s.noise ? 0.02 : 0.001);
        const replaced = s.history[s.index];
        if (s.count === s.history.length) {
          s.sum -= replaced;
          s.sumSquares -= replaced * replaced;
        } else {
          s.count++;
        }
        s.history[s.index] = band.flux;
        s.sum += band.flux;
        s.sumSquares += band.flux * band.flux;
        s.index = (s.index + 1) % s.history.length;
        s.beforeFlux = s.previousFlux;
        s.previousFlux = band.flux;
        s.previousEnergy = band.energy;
        s.previousDelta = band.energyDelta;
        s.previousThreshold = threshold;
        s.previousTime = now;
      }
      return this.onsets;
    }
  }

  class BPMTracker {
    constructor() {
      this.intervals = new Float32Array(12);
      this.count = 0;
      this.index = 0;
      this.lastOnset = null;
      this.bpm = null;
      this.confidence = 0;
      this.nextBeatTimestamp = null;
    }

    observe(timestamp) {
      if (this.lastOnset !== null) {
        let interval = timestamp - this.lastOnset;
        if (interval < 120) return;
        if (interval > 2000) {
          this.count = 0;
          this.index = 0;
          this.bpm = null;
          this.confidence = 0;
        } else {
          while (interval < 300) interval *= 2;
          while (interval > 1000) interval /= 2;
          this.intervals[this.index] = 60000 / interval;
          this.index = (this.index + 1) % this.intervals.length;
          this.count = Math.min(this.count + 1, this.intervals.length);
          let bestBpm = 0;
          let bestScore = 0;
          for (let bpm = 60; bpm <= 200; bpm++) {
            let score = 0;
            for (let i = 0; i < this.count; i++) {
              score += Math.max(0, 1 - Math.abs(this.intervals[i] - bpm) / (bpm * 0.08));
            }
            if (score > bestScore) {
              bestScore = score;
              bestBpm = bpm;
            }
          }
          this.confidence = Math.min(1, bestScore / this.count * Math.min(1, this.count / 4));
          this.bpm = this.count >= 2 && this.confidence >= 0.3 ? bestBpm : null;
        }
      }
      this.lastOnset = timestamp;
      this.nextBeatTimestamp = this.bpm ? timestamp + 60000 / this.bpm : null;
    }

    update(now) {
      if (this.lastOnset !== null && now - this.lastOnset > 4000) {
        this.bpm = null;
        this.confidence = 0;
        this.nextBeatTimestamp = null;
      }
    }
  }

  class BeatDetector {
    constructor() {
      this.listeners = new Set();
      this.reset();
    }

    reset() {
      this.analyzer = null;
      this.onsets = new OnsetDetector();
      this.tracker = new BPMTracker();
      this.bpm = null;
      this.bpmConfidence = 0;
      this.overallEnergy = 0;
      this.bands = BANDS.map(band => ({
        ...band,
        energy: 0,
        maxAmplitude: 0,
        energyDelta: 0,
        flux: 0,
        threshold: 0,
        lastBeatTimestamp: null
      }));
      this.beatConfidence = 0;
      this.lastBeatTimestamp = null;
      this.nextBeatTimestamp = null;
    }

    attach(analyser, sampleRate) {
      this.reset();
      this.analyzer = new FrequencyAnalyzer(analyser, sampleRate);
      this.bands = this.analyzer.bands;
    }

    onBeat(listener) {
      if (typeof listener !== "function") throw new TypeError("onBeat verwacht een functie.");
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    process(now, sensitivity = 55, thresholdScale = 1) {
      if (!this.analyzer) return;
      const bands = this.analyzer.update();
      const onsets = this.onsets.update(bands, now, sensitivity, thresholdScale);
      let simultaneous = 0;
      for (const onset of onsets) if (onset) simultaneous++;
      const rhythmic = onsets[1] || onsets[3];
      let rhythmicAligned = true;
      if (rhythmic && this.tracker.lastOnset !== null && this.tracker.bpm && this.tracker.confidence >= 0.5) {
        const elapsed = rhythmic.timestamp - this.tracker.lastOnset;
        const subdivision = 30000 / this.tracker.bpm;
        const nearest = Math.round(elapsed / subdivision) * subdivision;
        rhythmicAligned = elapsed >= 120 && (elapsed > 1500 ||
          Math.abs(elapsed - nearest) <= Math.max(45, subdivision * 0.22));
      }
      if (rhythmic && rhythmicAligned && simultaneous < 5) this.tracker.observe(rhythmic.timestamp);
      this.tracker.update(now);
      this.bpm = this.tracker.bpm;
      this.bpmConfidence = this.tracker.confidence;
      this.nextBeatTimestamp = this.tracker.nextBeatTimestamp;
      this.overallEnergy = this.analyzer.overallEnergy;
      if (this.lastBeatTimestamp !== null && now - this.lastBeatTimestamp > 2000) this.beatConfidence = 0;

      if (simultaneous >= 5 || this.tracker.confidence < 0.3) return;
      for (let i = 0; i < onsets.length; i++) {
        const onset = onsets[i];
        if (!onset || ((i === 1 || i === 3) && !rhythmicAligned)) continue;
        const confidence = Math.min(1, onset.strength * 0.45 + this.tracker.confidence * 0.55);
        if (confidence < 0.4) continue;
        bands[i].lastBeatTimestamp = onset.timestamp;
        this.beatConfidence = confidence;
        this.lastBeatTimestamp = onset.timestamp;
        const event = { type: bands[i].type, energy: onset.energy, confidence, timestamp: onset.timestamp };
        for (const listener of this.listeners) {
          try {
            listener(event);
          } catch (error) {
            console.error("Beatlistener mislukt:", error);
          }
        }
      }
    }
  }

  class AudioVisualizer {
    constructor(detector, canvas, bandElements, stats) {
      this.detector = detector;
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.bandElements = bandElements;
      this.stats = stats;
      this.frame = null;
      this.draw = this.draw.bind(this);
    }

    start() {
      if (this.frame === null) this.frame = requestAnimationFrame(this.draw);
    }

    stop() {
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      this.frame = null;
    }

    draw(now) {
      const ctx = this.context;
      const width = this.canvas.width;
      const height = this.canvas.height;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#0d0a11";
      ctx.fillRect(0, 0, width, height);
      const spectrum = this.detector.analyzer?.spectrum;
      if (spectrum) {
        ctx.fillStyle = "#c77dff";
        const bars = Math.min(128, spectrum.length);
        for (let i = 0; i < bars; i++) {
          const index = Math.floor(Math.pow(i / bars, 2) * (spectrum.length - 1));
          const level = Math.max(0, Math.min(1, (spectrum[index] + 100) / 90));
          ctx.fillRect(i * width / bars, height * (1 - level), Math.max(1, width / bars - 1), height * level);
        }
      }
      this.bandElements.forEach((element, index) => {
        const band = this.detector.bands[index];
        element.meter.value = band?.energy || 0;
        element.value.textContent = band ? `${Math.round(band.energy * 100)}%` : "0%";
        element.indicator.classList.toggle("active", band?.lastBeatTimestamp != null && now - band.lastBeatTimestamp < 180);
      });
      this.stats.bpm.textContent = this.detector.bpm ? `${this.detector.bpm} BPM` : "—";
      this.stats.confidence.textContent = `${Math.round(this.detector.bpmConfidence * 100)}%`;
      this.stats.energy.textContent = `${Math.round(this.detector.overallEnergy * 100)}%`;
      this.stats.beatConfidence.textContent = `${Math.round(this.detector.beatConfidence * 100)}%`;
      this.stats.lastBeat.textContent = this.detector.lastBeatTimestamp == null
        ? "—"
        : `${(this.detector.lastBeatTimestamp / 1000).toFixed(1)} s`;
      this.frame = requestAnimationFrame(this.draw);
    }
  }

  root.DMXAudio = { BANDS, AudioInput, FrequencyAnalyzer, OnsetDetector, BeatDetector, BPMTracker, AudioVisualizer };
})(globalThis);
