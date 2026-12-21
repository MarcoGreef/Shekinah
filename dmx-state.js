
const STORAGE_KEY =
  "simple-dmx-control-v5";


const COLOR_SCHEMES = {

  djParty: [
    "#FF2BD6",
    "#32F5FF",
    "#FFE600",
    "#32E875",
    "#7C3AED"
  ],

  deepWorship: [
    "#5B2A86",
    "#2457A6",
    "#159A9C",
    "#F2A93B",
    "#FFF1D0"
  ],

  oceanWorship: [
    "#312E81",
    "#2563EB",
    "#06B6D4",
    "#14B8A6",
    "#F8FAFC"
  ],

  purpleGold: [
    "#4C1D95",
    "#7C3AED",
    "#C026D3",
    "#F59E0B",
    "#FFF7E6"
  ],

  earthSky: [
    "#1E3A5F",
    "#3B82C4",
    "#3A8F6B",
    "#D99A2B",
    "#FFF4DC"
  ],

  modernWorship: [
    "#172554",
    "#6D28D9",
    "#DB2777",
    "#F97316",
    "#FFFFFF"
  ]

};


const LEGACY_SCHEMES = {
  purple: [
    "#3c096c",
    "#5a189a",
    "#7b2cbf",
    "#9d4edd",
    "#c77dff"
  ],
  party: [
    "#ff355d",
    "#ff9f1c",
    "#fff133",
    "#32e875",
    "#6c63ff"
  ],
  sunset: [
    "#ff4d6d",
    "#ff7b00",
    "#ffb703",
    "#fb5607",
    "#8338ec"
  ],
  ocean: [
    "#00b4d8",
    "#0077b6",
    "#48cae4",
    "#4361ee",
    "#4cc9f0"
  ],
  forest: [
    "#2d6a4f",
    "#40916c",
    "#52b788",
    "#95d5b2",
    "#b7e4c7"
  ],
  pastel: [
    "#ffadad",
    "#ffd6a5",
    "#fdffb6",
    "#caffbf",
    "#bdb2ff"
  ],
  mono: [
    "#ffffff",
    "#c7c7c7",
    "#929292",
    "#5e5e5e",
    "#303030"
  ]
};


let state = {

  parCount: 4,

  dimmerCount: 4,

  scheme: "deepWorship",

  master: 100,

  frameInterval: 1000,

  partyMinBrightness: 35,

  audioInputId: "",

  pars: [],

  dimmers: [],

  presets: [],

  partyGroups: [
    {
      id: "blinder",
      name: "Blinder",
      type: "Harde beatflits",
      lampIds: [0, 1, 2, 3],
      scheme: "djParty",
      sensitivity: 65,
      running: false
    },
    {
      id: "ambientLeft",
      name: "Ambient links",
      type: "Langzame kleuren",
      lampIds: [0, 2],
      scheme: "oceanWorship",
      sensitivity: 55,
      running: false
    },
    {
      id: "ambientRight",
      name: "Ambient rechts",
      type: "Tegenbewegende kleuren",
      lampIds: [1, 3],
      scheme: "purpleGold",
      sensitivity: 55,
      running: false
    }
  ]

};


/*
  dmx.js gebruikt deze functie.
*/

window.getDMXState =
  () => state;


const stage =
  document.getElementById("stage");

const presetModal =
  document.getElementById("presetModal");

const presetNameInput =
  document.getElementById("presetName");

const presetLamps =
  document.getElementById("presetLamps");

const presetError =
  document.getElementById("presetError");

const masterSlider =
  document.getElementById("masterSlider");

const masterValue =
  document.getElementById("masterValue");

const settingsModal =
  document.getElementById("settingsModal");

const settingsBtn =
  document.getElementById("settingsBtn");

const closeSettingsBtn =
  document.getElementById("closeSettingsBtn");

const cancelSettingsBtn =
  document.getElementById("cancelSettingsBtn");

const saveSettingsBtn =
  document.getElementById("saveSettingsBtn");

const resetBtn =
  document.getElementById("resetBtn");

const parCountInput =
  document.getElementById("parCount");

const dimmerCountInput =
  document.getElementById("dimmerCount");

const frameIntervalInput =
  document.getElementById("frameInterval");

const partyMinBrightnessInput =
  document.getElementById("partyMinBrightness");

const audioInput =
  document.getElementById("audioInput");

const refreshAudioInputsBtn =
  document.getElementById("refreshAudioInputs");

const audioInputStatus =
  document.getElementById("audioInputStatus");

const schemeInput =
  document.getElementById("scheme");

const schemePicker =
  document.getElementById("schemePicker");

const partyGroupsElement =
  document.getElementById("partyGroups");

const micStatus =
  document.getElementById("micStatus");

const micStatusText =
  document.getElementById("micStatusText");

const beatDot =
  document.getElementById("beatDot");

const connectBtn =
  document.getElementById("connectBtn");

const connectionStatus =
  document.getElementById("connectionStatus");

const statusText =
  document.getElementById("statusText");


/* LOAD */

function loadState() {

  try {

    const saved =
      localStorage.getItem(
        STORAGE_KEY
      );

    if (saved) {

      state = {
        ...state,
        ...JSON.parse(saved)
      };

      if (!Array.isArray(state.presets)) {
        console.error("Ongeldige presets in opgeslagen configuratie.");
        state.presets = [];
      }

      if (
        !Array.isArray(state.partyGroups) ||
        state.partyGroups.length !== 3
      ) {
        state.partyGroups =
          [
            {
              id: "blinder",
              name: "Blinder",
              type: "Harde beatflits",
              lampIds: [0, 1, 2, 3],
              scheme: "djParty",
              sensitivity: 65,
              running: false
            },
            {
              id: "ambientLeft",
              name: "Ambient links",
              type: "Langzame kleuren",
              lampIds: [0, 2],
              scheme: "oceanWorship",
              sensitivity: 55,
              running: false
            },
            {
              id: "ambientRight",
              name: "Ambient rechts",
              type: "Tegenbewegende kleuren",
              lampIds: [1, 3],
              scheme: "purpleGold",
              sensitivity: 55,
              running: false
            }
          ];
      }

    }

  } catch (error) {

    console.error(
      "State laden mislukt:",
      error
    );

  }

  if (Array.isArray(state.partyGroups)) {
    state.partyGroups.forEach(group => {
      group.running = false;
    });
  }

  if (!COLOR_SCHEMES[state.scheme]) {

    switchColorScheme(
      "deepWorship",
      false
    );

  }

  document.body.classList.toggle(
    "party-mode",
    state.scheme === "djParty"
  );

  if (window.dmx && typeof window.dmx.setPartyMode === "function") {
    window.dmx.setPartyMode(state.scheme === "djParty");
  }

  ensureFixtures();

  state.frameInterval = clamp(
    Number(state.frameInterval) || 1000,
    25,
    5000
  );

  state.partyMinBrightness = clamp(
    Math.round(Number(state.partyMinBrightness) || 35),
    1,
    100
  );

}


function getSchemeColors(scheme) {

  if (LEGACY_SCHEMES[scheme]) {
    return LEGACY_SCHEMES[scheme];
  }

  return COLOR_SCHEMES[scheme] ||
    COLOR_SCHEMES.deepWorship;

}


function switchColorScheme(newScheme, shouldRender = true) {

  if (!COLOR_SCHEMES[newScheme]) {
    newScheme = "deepWorship";
  }

  const oldColors =
    getSchemeColors(state.scheme);

  const newColors =
    COLOR_SCHEMES[newScheme];

  state.pars.forEach(par => {

    const oldColor =
      String(par.color).toLowerCase();

    let colorIndex =
      oldColors.findIndex(
        color => color.toLowerCase() === oldColor
      );

    if (colorIndex < 0 || colorIndex >= newColors.length) {
      colorIndex = 0;
    }

    par.color = newColors[colorIndex];

  });

  state.scheme = newScheme;
  document.body.classList.toggle(
    "party-mode",
    newScheme === "djParty"
  );

  if (window.dmx && typeof window.dmx.setPartyMode === "function") {
    window.dmx.setPartyMode(newScheme === "djParty");
  }

  if (schemeInput) {
    schemeInput.value = newScheme;
  }

  if (shouldRender) {
    saveState();
    render();
    renderPartyGroups();
  }

}


function renderSchemePicker() {

  const labels = {
    djParty: "DJ Party",
    deepWorship: "Deep Worship",
    oceanWorship: "Ocean Worship",
    purpleGold: "Purple & Gold",
    earthSky: "Earth & Sky",
    modernWorship: "Modern Worship"
  };

  schemePicker.innerHTML = "";

  Object.entries(COLOR_SCHEMES).forEach(
    ([scheme, colors]) => {

      const button =
        document.createElement("button");

      button.type = "button";
      button.className = "scheme-button";
      button.classList.toggle(
        "active",
        scheme === state.scheme
      );
      button.title = labels[scheme];
      button.setAttribute(
        "aria-label",
        labels[scheme]
      );

      const swatches =
        document.createElement("span");

      swatches.className = "scheme-swatches";

      colors.forEach(color => {

        const swatch =
          document.createElement("span");

        swatch.className = "scheme-swatch";
        swatch.style.background = color;
        swatches.appendChild(swatch);

      });

      button.appendChild(swatches);
      button.appendChild(
        document.createTextNode(labels[scheme])
      );

      button.addEventListener("click", () => {
        switchColorScheme(scheme);
      });

      schemePicker.appendChild(button);

    }
  );

}


function setDMXFrameInterval(milliseconds) {

  if (
    window.dmx &&
    typeof window.dmx.setFrameInterval === "function"
  ) {

    window.dmx.setFrameInterval(milliseconds);

  }

}


function startSliderInteraction() {

  setDMXFrameInterval(
    Math.min(
      5000,
      state.frameInterval * 2
    )
  );

}


function stopSliderInteraction() {

  setDMXFrameInterval(
    state.frameInterval
  );

}


function addSliderIntervalHandlers(slider) {

  slider.addEventListener(
    "pointerdown",
    event => {

      event.stopPropagation();

      startSliderInteraction();

    }
  );

  slider.addEventListener(
    "pointerup",
    stopSliderInteraction
  );

  slider.addEventListener(
    "pointercancel",
    stopSliderInteraction
  );

}


/* SAVE */

function saveState() {

  try {

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(state)
    );

    return true;

  } catch (error) {

    console.error(
      "State opslaan mislukt:",
      error
    );

    return false;

  }

}


/* ENSURE FIXTURES */

function ensureFixtures() {

  const colors =
    getSchemeColors(state.scheme);


  for (
    let i = 0;
    i < state.parCount;
    i++
  ) {

    if (!state.pars[i]) {

      state.pars[i] = {

        /*
          Standaard 4 kanalen per PAR.
        */

        address:
          i * 4 + 1,

        color:
          colors[0],

        dimmer:
          100,

        x:
          20 + (i % 6) * 170,

        y:
          25 +
          Math.floor(i / 6) * 210

      };

    }


    /*
      Compatibiliteit met oudere
      opgeslagen instellingen.
    */

    if (
      !Number.isFinite(
        Number(state.pars[i].address)
      )
    ) {

      state.pars[i].address =
        i * 4 + 1;

    }

  }


  state.pars =
    state.pars.slice(
      0,
      state.parCount
    );


  for (
    let i = 0;
    i < state.dimmerCount;
    i++
  ) {

    if (!state.dimmers[i]) {

      state.dimmers[i] = {

        address:
          state.parCount * 4 + i + 1,

        dimmer:
          100,

        x:
          20 + (i % 6) * 180,

        y:
          330 +
          Math.floor(i / 6) * 170

      };

    }

    if (
      !Number.isFinite(
        Number(state.dimmers[i].address)
      )
    ) {

      state.dimmers[i].address =
        state.parCount * 4 + i + 1;

    }

  }


  state.dimmers =
    state.dimmers.slice(
      0,
      state.dimmerCount
    );

}


/* CLAMP */

function clamp(
  value,
  min,
  max
) {

  return Math.max(
    min,
    Math.min(max, value)
  );

}


/* SET MASTER */

function setMaster(value) {

  state.master =
    clamp(
      Number(value),
      0,
      100
    );

  masterSlider.value =
    state.master;

  masterValue.textContent =
    `${state.master}%`;

  saveState();

}


document.getElementById("exportConfigBtn").addEventListener("click", () => {
  let url;
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "dmx-configuratie.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error("Configuratie exporteren mislukt:", error);
    alert("Configuratie exporteren mislukt.");
  } finally {
    if (url) setTimeout(() => URL.revokeObjectURL(url), 0);
  }
});

function validateImportedConfig(config) {
  const requireConfig = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const numberIn = (value, min, max) => typeof value === "number" &&
    Number.isFinite(value) && value >= min && value <= max;
  const integerIn = (value, min, max) => Number.isInteger(value) && numberIn(value, min, max);
  const colorIsValid = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const schemeIsValid = value => typeof value === "string" &&
    (Object.hasOwn(COLOR_SCHEMES, value) || Object.hasOwn(LEGACY_SCHEMES, value));
  const positionIsValid = value => numberIn(value.x, 0, 10000000) && numberIn(value.y, 0, 10000000);
  const brightnessIsValid = value => numberIn(value, 0, 100);

  requireConfig(isObject(config), "De configuratie moet een JSON-object zijn.");
  requireConfig(integerIn(config.parCount, 0, 30) && integerIn(config.dimmerCount, 0, 32),
    "Ongeldige aantallen lampen.");
  requireConfig(Object.hasOwn(COLOR_SCHEMES, config.scheme) &&
    brightnessIsValid(config.master) && numberIn(config.frameInterval, 25, 5000) &&
    integerIn(config.partyMinBrightness, 1, 100) && typeof config.audioInputId === "string",
    "Ongeldige algemene instellingen.");
  requireConfig(Array.isArray(config.pars) && config.pars.length === config.parCount &&
    config.pars.every(par => isObject(par) && numberIn(par.address, 1, 509) &&
      colorIsValid(par.color) && brightnessIsValid(par.dimmer) && positionIsValid(par)),
    "Ongeldige PAR-instellingen.");
  requireConfig(Array.isArray(config.dimmers) && config.dimmers.length === config.dimmerCount &&
    config.dimmers.every(dimmer => isObject(dimmer) && numberIn(dimmer.address, 1, 512) &&
      brightnessIsValid(dimmer.dimmer) && positionIsValid(dimmer)),
    "Ongeldige dimmerinstellingen.");

  const groupIds = ["blinder", "ambientLeft", "ambientRight"];
  requireConfig(Array.isArray(config.partyGroups) && config.partyGroups.length === groupIds.length &&
    groupIds.every(id => config.partyGroups.filter(group => isObject(group) && group.id === id).length === 1) &&
    config.partyGroups.every(group => {
      const minimum = group.minBrightness ?? config.partyMinBrightness;
      const maximum = group.maxBrightness ?? 100;
      return typeof group.name === "string" && typeof group.type === "string" &&
        Array.isArray(group.lampIds) && group.lampIds.every(index => integerIn(index, 0, 29)) &&
        schemeIsValid(group.scheme) && numberIn(group.sensitivity, 20, 90) &&
        (group.maxBpm == null || numberIn(group.maxBpm, 30, 540)) &&
        integerIn(minimum, 1, 100) && integerIn(maximum, 1, 100) && minimum <= maximum &&
        typeof group.running === "boolean";
    }), "Ongeldige Party Mode-groepen.");

  requireConfig(Array.isArray(config.presets) && config.presets.every(preset =>
    isObject(preset) && typeof preset.id === "string" && preset.id.length > 0 &&
    typeof preset.name === "string" && preset.name.trim().length > 0 && positionIsValid(preset) &&
    Array.isArray(preset.pars) && preset.pars.every(par =>
      isObject(par) && integerIn(par.index, 0, 29) && colorIsValid(par.color) && brightnessIsValid(par.dimmer)) &&
    Array.isArray(preset.dimmers) && preset.dimmers.every(dimmer =>
      isObject(dimmer) && integerIn(dimmer.index, 0, 31) && brightnessIsValid(dimmer.dimmer))
  ) && new Set(config.presets.map(preset => preset.id)).size === config.presets.length,
  "Ongeldige presets.");
}

const importConfigFile = document.getElementById("importConfigFile");
const importConfigStatus = document.getElementById("importConfigStatus");

document.getElementById("importConfigBtn").addEventListener("click", () => {
  importConfigStatus.textContent = "";
  importConfigFile.click();
});

importConfigFile.addEventListener("change", async () => {
  const file = importConfigFile.files[0];
  if (!file) return;

  try {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error("Het bestand is groter dan 2 MB.");
    }
    let config;
    try {
      config = JSON.parse(await file.text());
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error("Het bestand bevat geen geldige JSON.");
      }
      throw error;
    }
    validateImportedConfig(config);

    if (!confirm("De huidige configuratie wordt vervangen. De pagina herlaadt en de DMX-verbinding en Party Mode stoppen. Doorgaan?")) {
      importConfigStatus.textContent = "Import geannuleerd; de configuratie is niet gewijzigd.";
      return;
    }

    config.partyGroups.forEach(group => { group.running = false; });
    config.pars.forEach(par => { delete par._partyFlashUntil; });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    location.reload();
  } catch (error) {
    console.error("Configuratie importeren mislukt:", error);
    importConfigStatus.textContent = `Import mislukt: ${error.message}`;
  } finally {
    importConfigFile.value = "";
  }
});


