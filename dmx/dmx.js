/* =========================================================
   DMX CONTROLLER
   DSD TECH SH-RS09B
   DMX: 250000 baud / 8N2

   Belangrijk:
   - 1 vaste DMX-loop
   - geen parallelle writes
   - geen sendFrame() bij iedere sliderbeweging
   - universe wordt opgebouwd vanuit de actuele UI-state
========================================================= */

class DMXController {

  constructor() {

    this.port = null;

    this.writer = null;

    this.connected = false;

    this.transmitting = false;

    this.frameTimer = null;

    this.frameRate = 40;
    this.frameInterval = 1000 / this.frameRate;

    /*
      513 bytes:

      byte 0   = startcode
      byte 1   = kanaal 1
      ...
      byte 512 = kanaal 512
    */

    this.universe =
      new Uint8Array(513);

    this.universe[0] = 0;

    /*
      Voorkom dat meerdere frames
      tegelijkertijd naar USB gaan.
    */

    this.writeBusy = false;

    this.activeFrame = null;
    this.resumeQueued = false;
    this.generation = 0;
    this.nextFrameAt = 0;
    // Een nieuwe taak voorkomt oplopende browser-timervertraging tussen frames.
    this.resumeChannel = new MessageChannel();
    this.resumeChannel.port1.onmessage = event => {
      if (event.data === this.generation) {
        this.resumeQueued = false;
        this.scheduleNextFrame();
      }
    };

    this.lastFrameStart = 0;
    this.rateWindowStart = null;
    this.rateWindowCount = 0;

    this.debug = false;

    this.partyMode = false;

  }


  setPartyMode(enabled) {
    this.partyMode = Boolean(enabled);
  }


  /* =========================================================
     SUPPORT
  ========================================================= */

  isSupported() {

    return (
      "serial" in navigator
    );

  }


  /* =========================================================
     CONNECT
  ========================================================= */

  async connect() {

    if (!this.isSupported()) {

      throw new Error(
        "Web Serial wordt niet ondersteund."
      );

    }


    /*
      Als er al een verbinding is,
      niet opnieuw openen.
    */

    if (
      this.connected &&
      this.port
    ) {

      return true;

    }


    this.port =
      await navigator.serial.requestPort();

    console.info(
      "[DMX] Poort geselecteerd:",
      this.port.getInfo()
    );


    await this.port.open({

      baudRate: 250000,

      dataBits: 8,

      parity: "none",

      stopBits: 2,

      bufferSize: 1024,

      flowControl: "none"

    });


    this.writer =
      this.port.writable.getWriter();


    this.connected = true;

    console.info(
      "[DMX] Verbonden: 250000 baud, 8N2, streefwaarde:",
      `${this.frameRate} Hz`
    );


    this.startTransmission();


    console.log(
      "DMX verbonden"
    );


    return true;

  }


  /* =========================================================
     DISCONNECT
  ========================================================= */

  async disconnect() {

    this.stopTransmission();


    this.connected = false;

    if (this.activeFrame) {
      await this.activeFrame;
    }


    if (this.writer) {

      try {

        this.writer.releaseLock();

      } catch (error) {

        console.warn(
          error
        );

      }

      this.writer = null;

    }


    if (this.port) {

      try {

        await this.port.close();

      } catch (error) {

        console.warn(
          "Poort sluiten:",
          error
        );

      }

    }


    this.port = null;

    const rateStatus = document.getElementById("dmxRateStatus");
    if (rateStatus) rateStatus.textContent = "Niet verbonden.";

  }


  /* =========================================================
     START TRANSMISSION
  ========================================================= */

  startTransmission() {

    if (this.transmitting) {

      return;

    }


    this.transmitting = true;
    this.generation++;
    this.resumeQueued = false;
    this.nextFrameAt = performance.now();
    this.resetRateMeasurement();

    this.requestFrame();

  }


  setFrameRate(rate) {

    if (!Number.isInteger(rate) || rate < 1 || rate > 40) {
      throw new RangeError("De DMX-frequentie moet tussen 1 en 40 Hz liggen.");
    }
    if (rate === this.frameRate) return;

    this.frameRate = rate;
    this.frameInterval = 1000 / rate;
    this.generation++;
    this.resumeQueued = false;
    this.resetRateMeasurement();

    if (this.frameTimer) {
      clearTimeout(this.frameTimer);
      this.frameTimer = null;
    }
    if (this.transmitting) {
      this.nextFrameAt = this.lastFrameStart + this.frameInterval;
      if (!this.writeBusy) this.queueNextFrame();
    }

  }

  resetRateMeasurement() {
    this.rateWindowStart = null;
    this.rateWindowCount = 0;
    const status = document.getElementById("dmxRateStatus");
    if (status) {
      status.textContent = this.connected
        ? `Verzendsnelheid meten (doel ${this.frameRate} Hz)...`
        : "Niet verbonden.";
    }
  }

  recordFrame(start) {
    if (this.rateWindowStart === null) {
      this.rateWindowStart = start;
      this.rateWindowCount = 1;
      return;
    }
    this.rateWindowCount++;
    const elapsed = start - this.rateWindowStart;
    if (elapsed < 2000) return;
    const rate = (this.rateWindowCount - 1) * 1000 / elapsed;
    const status = document.getElementById("dmxRateStatus");
    if (status) {
      status.textContent = `Gemeten verzendstarts: ${rate.toFixed(1)} Hz (doel ${this.frameRate} Hz).` +
        (rate < this.frameRate * 0.95 ? " De streefwaarde wordt niet gehaald." : "");
    }
    this.rateWindowStart = start;
    this.rateWindowCount = 1;
  }


  /* =========================================================
     STOP TRANSMISSION
  ========================================================= */

  stopTransmission() {

    this.transmitting = false;
    this.generation++;
    this.resumeQueued = false;


    if (this.frameTimer) {

      clearTimeout(
        this.frameTimer
      );

      this.frameTimer = null;

    }

  }


  queueNextFrame() {
    if (!this.transmitting || !this.connected || this.resumeQueued) return;
    this.resumeQueued = true;
    this.resumeChannel.port2.postMessage(this.generation);
  }

  scheduleNextFrame() {
    if (!this.transmitting || !this.connected || this.writeBusy || this.frameTimer) return;
    const delay = Math.max(0, this.nextFrameAt - performance.now());
    this.frameTimer = setTimeout(() => {
      this.frameTimer = null;
      this.requestFrame();
    }, delay);
  }

  requestFrame() {
    if (!this.transmitting || !this.connected || this.writeBusy) return;
    const now = performance.now();
    this.nextFrameAt += this.frameInterval;
    if (this.nextFrameAt < now) this.nextFrameAt = now + this.frameInterval;
    this.activeFrame = this.sendFrame();
  }


  /* =========================================================
     BUILD UNIVERSE
  ========================================================= */

  buildUniverse() {

    this.universe.fill(0);

    this.universe[0] = 0;


    const state =
      this.getState();


    if (!state) {

      return;

    }


    /*
      PARs
    */

    if (
      Array.isArray(state.pars)
    ) {

      state.pars.forEach(
        (par) => {

          this.writePar(
            par,
            state.master
          );

        }
      );

    }


    /*
      Dimmers
    */

    if (
      Array.isArray(state.dimmers)
    ) {

      state.dimmers.forEach(
        (dimmer, index) => {

          this.writeDimmer(
            dimmer,
            index,
            state
          );

        }
      );

    }

    this.logStateSummary(state);

  }


  /* =========================================================
     DEBUG LOGGING
  ========================================================= */

  logStateSummary(state) {

    if (!this.debug) {
      return;
    }

    const now = performance.now();

    if (now - this.lastLogTime < 1000) {
      return;
    }

    this.lastLogTime = now;

    const usedChannels = [];

    if (Array.isArray(state.pars)) {

      state.pars.forEach((par, index) => {

        const address = Math.round(Number(par?.address));

        if (Number.isFinite(address)) {

          for (let offset = 0; offset < 4; offset++) {
            usedChannels.push({
              channel: address + offset,
              source: `PAR ${index + 1}`
            });
          }

        }

      });

    }

    if (Array.isArray(state.dimmers)) {

      state.dimmers.forEach((dimmer, index) => {

        usedChannels.push({
          channel: Number(state.parCount) * 4 + index + 1,
          source: `Dimmer ${index + 1}`
        });

      });

    }

    const channelOwners = new Map();

    usedChannels.forEach(({ channel, source }) => {

      if (channelOwners.has(channel)) {

        console.warn(
          `[DMX] Kanaalconflict op kanaal ${channel}:`,
          channelOwners.get(channel),
          "en",
          source
        );

      } else {

        channelOwners.set(channel, source);

      }

    });

    console.debug(
      "[DMX] State:",
      `${state.pars?.length || 0} PAR(s),`,
      `${state.dimmers?.length || 0} dimmer(s),`,
      `master ${state.master}%`
    );

  }


  /* =========================================================
     GET STATE
  ========================================================= */

  getState() {

    if (
      typeof window.getDMXState !==
      "function"
    ) {

      return null;

    }


    return typeof window.getDMXOutputState === "function"
      ? window.getDMXOutputState()
      : window.getDMXState();

  }


  /* =========================================================
     SET CHANNEL
  ========================================================= */

  setChannel(
    channel,
    value
  ) {

    channel =
      Math.round(
        Number(channel)
      );


    value =
      Math.round(
        Number(value)
      );


    if (
      channel < 1 ||
      channel > 512
    ) {

      return;

    }


    value =
      Math.max(
        0,
        Math.min(
          255,
          value
        )
      );


    this.universe[channel] =
      value;

  }


  /* =========================================================
     HEX -> RGB
  ========================================================= */

  hexToRgb(hex) {

    if (
      typeof hex !== "string"
    ) {

      return {
        r: 0,
        g: 0,
        b: 0
      };

    }


    let clean =
      hex.replace(
        "#",
        ""
      );


    if (clean.length === 3) {

      clean =
        clean
          .split("")
          .map(
            char =>
              char + char
          )
          .join("");

    }


    if (clean.length !== 6) {

      return {
        r: 0,
        g: 0,
        b: 0
      };

    }


    return {

      r: parseInt(
        clean.substring(0, 2),
        16
      ),

      g: parseInt(
        clean.substring(2, 4),
        16
      ),

      b: parseInt(
        clean.substring(4, 6),
        16
      )

    };

  }


  getPartyRgb(rgb, address) {

    if (!this.partyMode) {
      return rgb;
    }

    const phase =
      (performance.now() / 900) +
      (address * 0.31);

    const shift =
      Math.sin(phase) * 0.32;

    return {
      r: Math.round(
        Math.max(
          0,
          Math.min(
            255,
            rgb.r + (rgb.b - rgb.g) * shift
          )
        )
      ),
      g: Math.round(
        Math.max(
          0,
          Math.min(
            255,
            rgb.g + (rgb.r - rgb.b) * shift
          )
        )
      ),
      b: Math.round(
        Math.max(
          0,
          Math.min(
            255,
            rgb.b + (rgb.g - rgb.r) * shift
          )
        )
      )
    };

  }


  /* =========================================================
     MASTER
  ========================================================= */

  applyMaster(
    value,
    master
  ) {

    const m =
      Math.max(
        0,
        Math.min(
          100,
          Number(master ?? 100)
        )
      );


    return Math.round(
      Number(value) *
      (m / 100)
    );

  }


  /* =========================================================
     WRITE PAR
     
     4 CHANNEL MODE:

     +0 Dimmer
     +1 Red
     +2 Green
     +3 Blue
  ========================================================= */

  writePar(
    par,
    master
  ) {

    if (!par) {
      return;
    }


    let address =
      Number(par.address);


    /*
      PAR heeft 4 kanalen.

      Hoogste veilige startadres = 509.
    */

    if (
      !Number.isFinite(address)
    ) {

      return;

    }


    address =
      Math.max(
        1,
        Math.min(
          509,
          Math.round(address)
        )
      );


    const rgb =
      this.getPartyRgb(
        this.hexToRgb(
          par.color
        ),
        address
      );


    const dimmer =
      Math.max(
        0,
        Math.min(
          100,
          Number(par.dimmer ?? 0)
        )
      );


    /*
      De master wordt alleen op de
      output toegepast.
    */

    const finalDimmer =
      this.applyMaster(
        dimmer * 2.55,
        master
      );


    const finalRed =
      this.applyMaster(
        rgb.r,
        master
      );


    const finalGreen =
      this.applyMaster(
        rgb.g,
        master
      );


    const finalBlue =
      this.applyMaster(
        rgb.b,
        master
      );


    this.setChannel(
      address,
      finalDimmer
    );


    this.setChannel(
      address + 1,
      finalRed
    );


    this.setChannel(
      address + 2,
      finalGreen
    );


    this.setChannel(
      address + 3,
      finalBlue
    );

  }


  /* =========================================================
     WRITE GENERIC DIMMER
     
     Dimmers blijven na de PAR-kanalen
     volgens de bestaande app-indeling.
  ========================================================= */

  writeDimmer(
    dimmer,
    index,
    state
  ) {

    if (!dimmer) {
      return;
    }


    const fallbackAddress =
      Number(state.parCount) * 4 +
      index +
      1;

    const address =
      Number.isFinite(Number(dimmer.address))
        ? Number(dimmer.address)
        : fallbackAddress;


    const value =
      Math.max(
        0,
        Math.min(
          100,
          Number(dimmer.dimmer ?? 0)
        )
      );


    const finalValue =
      this.applyMaster(
        value * 2.55,
        state.master
      );


    this.setChannel(
      address,
      finalValue
    );

  }


  /* =========================================================
     SEND FRAME
  ========================================================= */

  async sendFrame() {

    if (
      !this.connected ||
      !this.port ||
      !this.writer
    ) {

      return;

    }


    if (this.writeBusy) return;

    this.writeBusy = true;
    this.lastFrameStart = performance.now();
    let failed = false;

    try {

      this.buildUniverse();

      await this.port.setSignals({ break: true });
      this.waitForSignal();
      await this.port.setSignals({ break: false });
      this.waitForSignal();

      await this.writer.write(this.universe);
      // Web Serial kan afronden zodra bytes zijn gebufferd, vóór de UART klaar is.
      const earliestNextBreak = performance.now() + this.universe.length * 11 / 250;
      while (performance.now() < earliestNextBreak) {
        await this.sleep(earliestNextBreak - performance.now());
      }
      this.recordFrame(this.lastFrameStart);

    } catch (error) {

      failed = true;
      console.error(
        "[DMX] Verzending mislukt; verbinding wordt gestopt:",
        error
      );

      this.stopTransmission();
      this.connected = false;
      const status = document.getElementById("connectionStatus");
      const statusText = document.getElementById("statusText");
      const button = document.getElementById("connectBtn");
      if (status) status.classList.remove("connected");
      if (statusText) statusText.textContent = "DMX verzenden mislukt";
      if (button) button.disabled = true;

    } finally {

      this.writeBusy = false;

      if (failed) {
        this.disconnect().then(() => {
          const button = document.getElementById("connectBtn");
          const rateStatus = document.getElementById("dmxRateStatus");
          if (button) {
            button.disabled = false;
            button.textContent = "Verbinden";
          }
          if (rateStatus) rateStatus.textContent = "Verzending mislukt. Controleer de DMX-interface en BREAK-ondersteuning.";
        }).catch(error => console.error("[DMX] Verbinding sluiten mislukt:", error));
      } else {
        this.queueNextFrame();
      }

    }

  }


  /* =========================================================
     SLEEP
  ========================================================= */

  waitForSignal() {
    // Timers zijn te grof voor de minimale BREAK en mark-after-break.
    const until = performance.now() + 0.2;
    while (performance.now() < until) {}
  }

  sleep(milliseconds) {

    return new Promise(
      resolve =>
        setTimeout(
          resolve,
          milliseconds
        )
    );

  }

}


/* =========================================================
   GLOBAL INSTANCE
========================================================= */

window.dmx =
  new DMXController();


/* =========================================================
   USB DISCONNECT
========================================================= */

if (
  "serial" in navigator
) {

  navigator.serial.addEventListener(
    "disconnect",
    async event => {

      if (
        window.dmx &&
        window.dmx.port ===
        event.target
      ) {

        await window.dmx.disconnect();


        const status =
          document.getElementById(
            "connectionStatus"
          );

        const statusText =
          document.getElementById(
            "statusText"
          );

        const connectButton =
          document.getElementById(
            "connectBtn"
          );


        if (status) {

          status.classList.remove(
            "connected"
          );

        }


        if (statusText) {

          statusText.textContent =
            "DMX losgekoppeld";

        }


        if (connectButton) {

          connectButton.disabled =
            false;

          connectButton.textContent =
            "Verbinden";

        }

      }

    }
  );

}
