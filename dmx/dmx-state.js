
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
  ],

  showFlow: [
    "#0B1F4D",
    "#1D4ED8",
    "#0F9D9A",
    "#F59E0B",
    "#FFF1D0"
  ]

};

const PARTY_EFFECTS = {
  randomFlash: "Random Flash",
  groupFlash: "Groepsflits (zelfde kleur)",
  alternatingFlash: "Alternating Flash",
  pingpongWave: "Pingpong Wave",
  knightRider: "Knight Rider",
  horizontalChaser: "Chaser horizontaal",
  verticalChaser: "Chaser verticaal"
};

function getFixtureName(fixture, kind, index) {
  return typeof fixture?.name === "string" && fixture.name.trim()
    ? fixture.name.trim()
    : `${kind === "par" ? "PAR" : "Dimmer"} ${index + 1}`;
}

function defaultPartyGroups() {
  return [
    {
      id: "blinder",
      name: "Blinder",
      type: "blinder",
      lampIds: [0, 1, 2, 3],
      scheme: "djParty",
      sensitivity: 65,
      running: false
    },
    {
      id: "ambientLeft",
      name: "Ambient links",
      type: "ambient",
      lampIds: [0, 2],
      scheme: "oceanWorship",
      sensitivity: 55,
      running: false
    },
    {
      id: "ambientRight",
      name: "Ambient rechts",
      type: "ambient",
      lampIds: [1, 3],
      scheme: "purpleGold",
      sensitivity: 55,
      running: false
    }
  ];
}

function normalizePartyGroupType(group) {
  if (group.type === "blinder" || group.type === "ambient") {
    return group.type;
  }
  return group.id === "blinder" ? "blinder" : "ambient";
}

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

  frameRate: 40,

  partyMinBrightness: 35,

  audioInputId: "",

  partyTempoSource: "detect",

  partyManualBpm: 120,

  partyDetectionSensitivity: 55,

  partyDetectionThreshold: 1,

  manualTransitionMs: 500,

  pars: [],

  dimmers: [],

  presets: [],

  customColorSchemes: {},

  schemeShortcuts: [],

  partyGroups: defaultPartyGroups()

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

const frameRateInput =
  document.getElementById("frameRate");

const manualTransitionInput =
  document.getElementById("manualTransitionMs");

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

      if (!Number.isInteger(state.manualTransitionMs) || state.manualTransitionMs < 0 || state.manualTransitionMs > 30000) {
        console.error("Ongeldige overgangstijd in opgeslagen configuratie.");
        state.manualTransitionMs = 500;
      }

      if (!Array.isArray(state.presets)) {
        console.error("Ongeldige presets in opgeslagen configuratie.");
        state.presets = [];
      }

      if (!Array.isArray(state.partyGroups)) {
        console.error("Ongeldige Party Mode-groepen in opgeslagen configuratie.");
        state.partyGroups = defaultPartyGroups();
      }

      const savedGroups = state.partyGroups;
      state.partyGroups = savedGroups
        .filter(group => group && typeof group === "object");
      if (state.partyGroups.length !== savedGroups.length) {
        console.error("Ongeldige Party Mode-groepen overgeslagen.");
      }
      state.partyGroups = state.partyGroups
        .map(group => {
          if (group.effects !== undefined &&
              (!Array.isArray(group.effects) ||
               group.effects.some(effect => !Object.hasOwn(PARTY_EFFECTS, effect)))) {
            console.error("Ongeldige partyeffecten in opgeslagen groep:", group.id);
          }
          if (group.stageShortcut !== undefined && (!group.stageShortcut || Array.isArray(group.stageShortcut) ||
              !Number.isFinite(group.stageShortcut.x) || group.stageShortcut.x < 0 || group.stageShortcut.x > 10000000 ||
              !Number.isFinite(group.stageShortcut.y) || group.stageShortcut.y < 0 || group.stageShortcut.y > 10000000)) {
            console.error("Ongeldige snelkoppelingspositie in opgeslagen groep:", group.id);
            delete group.stageShortcut;
          }
          return {
            ...group,
            type: normalizePartyGroupType(group),
            effects: Array.isArray(group.effects)
              ? [...new Set(group.effects.filter(effect => Object.hasOwn(PARTY_EFFECTS, effect)))]
              : [],
            running: false
          };
        });

      if (!state.customColorSchemes || typeof state.customColorSchemes !== "object" ||
        Array.isArray(state.customColorSchemes)) {
        console.error("Ongeldige eigen kleurenschema's in opgeslagen configuratie.");
        state.customColorSchemes = {};
      }

      const savedColorSchemes = Object.entries(state.customColorSchemes);
      const validColorSchemes = savedColorSchemes.filter(([, scheme]) =>
          scheme && typeof scheme.name === "string" && scheme.name.trim() &&
          Array.isArray(scheme.colors) && scheme.colors.length > 0 &&
          scheme.colors.every(color => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color))
      );
      if (validColorSchemes.length !== savedColorSchemes.length) {
        console.error("Ongeldige eigen kleurenschema's overgeslagen.");
      }
      state.customColorSchemes = Object.fromEntries(validColorSchemes);

      const savedShortcuts = state.schemeShortcuts;
      if (!Array.isArray(savedShortcuts)) {
        console.error("Ongeldige kleurenschema-snelkoppelingen in opgeslagen configuratie.");
        state.schemeShortcuts = [];
      } else {
        state.schemeShortcuts = savedShortcuts.filter(shortcut => {
          if (!shortcut || typeof shortcut !== "object" || Array.isArray(shortcut) ||
              typeof shortcut.schemeId !== "string" ||
              !(Object.hasOwn(COLOR_SCHEMES, shortcut.schemeId) || Object.hasOwn(state.customColorSchemes, shortcut.schemeId)) ||
              !Number.isFinite(shortcut.x) || shortcut.x < 0 || shortcut.x > 10000000 ||
              !Number.isFinite(shortcut.y) || shortcut.y < 0 || shortcut.y > 10000000) return false;
          return true;
        });
        if (state.schemeShortcuts.length !== savedShortcuts.length) {
          console.error("Ongeldige kleurenschema-snelkoppelingen overgeslagen.");
        }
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

  if (!COLOR_SCHEMES[state.scheme] && !state.customColorSchemes?.[state.scheme]) {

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

  if (!Number.isInteger(state.frameRate) || state.frameRate < 1 || state.frameRate > 40) {
    console.error("Ongeldige opgeslagen DMX-frequentie; 40 Hz wordt gebruikt.");
    state.frameRate = 40;
  }
  delete state.frameInterval;

  if (!["detect", "manual"].includes(state.partyTempoSource)) {
    console.error("Ongeldige opgeslagen tempobron; beatdetectie wordt gebruikt.");
    state.partyTempoSource = "detect";
  }
  if (!Number.isInteger(state.partyManualBpm) || state.partyManualBpm < 30 || state.partyManualBpm > 540) {
    console.error("Ongeldige opgeslagen handmatige BPM; 120 BPM wordt gebruikt.");
    state.partyManualBpm = 120;
  }
  if (!Number.isInteger(state.partyDetectionSensitivity) ||
      state.partyDetectionSensitivity < 20 || state.partyDetectionSensitivity > 90) {
    console.error("Ongeldige opgeslagen detectiegevoeligheid; 55 wordt gebruikt.");
    state.partyDetectionSensitivity = 55;
  }
  if (typeof state.partyDetectionThreshold !== "number" || !Number.isFinite(state.partyDetectionThreshold) ||
      state.partyDetectionThreshold < 0.5 || state.partyDetectionThreshold > 3) {
    console.error("Ongeldige opgeslagen detectiedrempel; 1 wordt gebruikt.");
    state.partyDetectionThreshold = 1;
  }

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

  return state.customColorSchemes?.[scheme]?.colors ||
    COLOR_SCHEMES[scheme] ||
    COLOR_SCHEMES.deepWorship;

}

function getAllColorSchemes() {
  const labels = {
    djParty: "DJ Party",
    deepWorship: "Deep Worship",
    oceanWorship: "Ocean Worship",
    purpleGold: "Purple & Gold",
    earthSky: "Earth & Sky",
    modernWorship: "Modern Worship",
    showFlow: "Show Flow"
  };
  const schemes = Object.entries(COLOR_SCHEMES).map(([id, colors]) => ({
    id,
    name: state.customColorSchemes?.[id]?.name || labels[id] || id.replace(/([A-Z])/g, " $1"),
    colors: state.customColorSchemes?.[id]?.colors || colors
  }));
  Object.entries(state.customColorSchemes || {}).forEach(([id, scheme]) => {
    if (!Object.hasOwn(COLOR_SCHEMES, id)) schemes.push({ id, name: scheme.name, colors: scheme.colors });
  });
  return schemes;
}


function switchColorScheme(newScheme, shouldRender = true, animate = shouldRender) {

  if (!COLOR_SCHEMES[newScheme] && !state.customColorSchemes?.[newScheme]) {
    newScheme = "deepWorship";
  }

  const oldColors =
    getSchemeColors(state.scheme);

  const selectedColors = getSchemeColors(newScheme);

  state.pars.forEach((par, index) => {

    const oldColor =
      String(par.color).toLowerCase();

    let colorIndex =
      oldColors.findIndex(
        color => color.toLowerCase() === oldColor
      );

    if (colorIndex < 0 || colorIndex >= selectedColors.length) {
      colorIndex = 0;
    }

    if (animate && !getPartyOwner(index)) transitionFixture(par, { color: selectedColors[colorIndex] });
    else par.color = selectedColors[colorIndex];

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
    if (!saveState()) alert("Het kleurenschema is gewijzigd, maar kon niet worden opgeslagen.");
    render();
    renderPartyGroups();
  }

}


function renderSchemePicker() {

  schemePicker.innerHTML = "";

  getAllColorSchemes().forEach(
    ({ id: scheme, name, colors }) => {

      const button =
        document.createElement("button");

      button.type = "button";
      button.className = "scheme-button";
      button.classList.toggle(
        "active",
        scheme === state.scheme
      );
      button.title = `${name} - rechtermuisklik om te bewerken`;
      button.setAttribute(
        "aria-label",
        name
      );
      button.setAttribute("aria-description", "Rechtermuisklik of Shift+F10 om te bewerken.");
      button.setAttribute("aria-keyshortcuts", "Shift+F10");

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
      button.appendChild(document.createTextNode(name));

      button.addEventListener("click", () => {
        switchColorScheme(scheme);
      });
      button.addEventListener("contextmenu", event => {
        event.preventDefault();
        openColorSchemeModal(scheme);
      });
      button.addEventListener("keydown", event => {
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
          event.preventDefault();
          openColorSchemeModal(scheme);
        }
      });

      const item = document.createElement("span");
      item.className = "scheme-item";
      item.classList.toggle("active", scheme === state.scheme);
      item.appendChild(button);
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "scheme-edit";
      edit.title = "Kleurenschema bewerken";
      edit.setAttribute("aria-label", `Kleurenschema ${name} bewerken`);
      edit.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5l5 5M3 21l4-1 13-13a2.8 2.8 0 0 0-4-4L3 16l-1 5z"/></svg>';
      edit.addEventListener("click", () => openColorSchemeModal(scheme));
      item.appendChild(edit);
      const addShortcut = document.createElement("button");
      addShortcut.type = "button";
      addShortcut.className = "scheme-add-shortcut";
      addShortcut.textContent = "+";
      addShortcut.title = "Toevoegen aan lichtplan";
      addShortcut.setAttribute("aria-label", `Kleurenschema ${name} aan lichtplan toevoegen`);
      addShortcut.addEventListener("click", () => addSchemeShortcut(scheme));
      item.appendChild(addShortcut);
      if (Object.hasOwn(state.customColorSchemes, scheme) && !Object.hasOwn(COLOR_SCHEMES, scheme)) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "scheme-remove";
        remove.textContent = "×";
        remove.title = "Kleurenschema verwijderen";
        remove.setAttribute("aria-label", `Kleurenschema ${name} verwijderen`);
        remove.addEventListener("click", () => deleteColorScheme(scheme));
        item.appendChild(remove);
      }
      schemePicker.appendChild(item);

    }
  );

  const createButton = document.createElement("button");
  createButton.type = "button";
  createButton.className = "scheme-button";
  createButton.textContent = "+ Nieuw kleurenschema";
  createButton.addEventListener("click", () => openColorSchemeModal());
  schemePicker.appendChild(createButton);

}

function deleteColorScheme(id) {
  const scheme = state.customColorSchemes[id];
  if (!scheme || !confirm(`Kleurenschema "${scheme.name}" verwijderen? Groepen gebruiken daarna DJ Party en het actieve schema wordt zo nodig Deep Worship.`)) return;

  const wasActive = state.scheme === id;
  const originalColors = state.pars.map(par => par.color);
  const affectedGroups = state.partyGroups.filter(group => group.scheme === id);
  const previousShortcuts = state.schemeShortcuts;
  state.schemeShortcuts = previousShortcuts.filter(shortcut => shortcut.schemeId !== id);
  if (wasActive) {
    switchColorScheme("deepWorship", false);
    state.pars.forEach((par, index) => {
      if (getPartyOwner(index)) par.color = originalColors[index];
    });
  }
  affectedGroups.forEach(group => { group.scheme = "djParty"; });
  delete state.customColorSchemes[id];

  if (!saveState()) {
    state.customColorSchemes[id] = scheme;
    state.schemeShortcuts = previousShortcuts;
    affectedGroups.forEach(group => { group.scheme = id; });
    if (wasActive) {
      switchColorScheme(id, false);
      state.pars.forEach((par, index) => { par.color = originalColors[index]; });
    }
    alert("Het kleurenschema kon niet worden verwijderd.");
    return;
  }
  render();
  renderPartyGroups();
}

const colorSchemeModal = document.getElementById("colorSchemeModal");
const colorSchemeNameInput = document.getElementById("colorSchemeName");
const colorSchemeColors = document.getElementById("colorSchemeColors");
const colorSchemeError = document.getElementById("colorSchemeError");
let editingColorSchemeId = null;

function updateColorRemoveButtons() {
  const rows = Array.from(colorSchemeColors.children);
  rows.forEach(row => {
    row.querySelector("button").disabled = rows.length === 1;
  });
}

function addColorInput(color = "#1D4ED8") {
  const row = document.createElement("div");
  row.className = "color-scheme-row";
  const input = document.createElement("input");
  input.type = "color";
  input.value = color;
  input.setAttribute("aria-label", "Kleur");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn-danger";
  remove.textContent = "Verwijderen";
  remove.addEventListener("click", () => {
    row.remove();
    updateColorRemoveButtons();
  });
  row.append(input, remove);
  colorSchemeColors.appendChild(row);
  updateColorRemoveButtons();
}

function openColorSchemeModal(id = null) {
  const scheme = id === null ? null : getAllColorSchemes().find(item => item.id === id);
  if (id !== null && !scheme) {
    alert("Het kleurenschema bestaat niet meer.");
    return;
  }
  editingColorSchemeId = id;
  document.getElementById("colorSchemeTitle").textContent = scheme ? "Kleurenschema bewerken" : "Kleurenschema maken";
  colorSchemeNameInput.value = scheme?.name || "";
  colorSchemeNameInput.setCustomValidity("");
  colorSchemeError.textContent = "";
  colorSchemeColors.replaceChildren();
  (scheme?.colors || ["#0B1F4D", "#1D4ED8", "#0F9D9A", "#F59E0B", "#FFF1D0"]).forEach(addColorInput);
  colorSchemeModal.classList.add("open");
  colorSchemeNameInput.focus();
}

function closeColorSchemeModal() {
  colorSchemeModal.classList.remove("open");
}

document.getElementById("closeColorSchemeBtn").addEventListener("click", closeColorSchemeModal);
document.getElementById("cancelColorSchemeBtn").addEventListener("click", closeColorSchemeModal);
document.getElementById("addColorBtn").addEventListener("click", () => addColorInput());
colorSchemeModal.addEventListener("click", event => {
  if (event.target === colorSchemeModal) closeColorSchemeModal();
});
colorSchemeNameInput.addEventListener("input", () => {
  colorSchemeNameInput.setCustomValidity("");
  colorSchemeError.textContent = "";
});
document.getElementById("saveColorSchemeBtn").addEventListener("click", () => {
  const name = colorSchemeNameInput.value.trim();
  colorSchemeNameInput.setCustomValidity(name ? "" : "Vul een naam in.");
  if (!colorSchemeNameInput.reportValidity()) return;
  if (!colorSchemeColors.children.length) {
    colorSchemeError.textContent = "Voeg minstens één kleur toe.";
    return;
  }
  if (getAllColorSchemes().some(scheme => scheme.id !== editingColorSchemeId && scheme.name.toLowerCase() === name.toLowerCase())) {
    colorSchemeError.textContent = "Er bestaat al een kleurenschema met deze naam.";
    return;
  }

  const id = editingColorSchemeId || `custom-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const colors = Array.from(colorSchemeColors.querySelectorAll('input[type="color"]'))
    .map(input => input.value);
  const previous = state.customColorSchemes[id];
  const oldColors = getSchemeColors(id).slice();
  const previousParColors = state.pars.map(par => par.color);
  const previousOriginalColors = new Map();
  if (editingColorSchemeId && state.scheme === id) {
    const remap = color => {
      const index = oldColors.findIndex(old => old.toLowerCase() === String(color).toLowerCase());
      return index < 0 ? color : colors[index] || colors[0];
    };
    state.pars.forEach((par, index) => {
      if (getPartyOwner(index)) {
        const original = partyOriginals.get(index);
        if (original) {
          previousOriginalColors.set(index, original.color);
          original.color = remap(original.color);
        }
      } else {
        par.color = remap(par.color);
      }
    });
  }
  state.customColorSchemes[id] = { name, colors };
  if (!saveState()) {
    if (previous) state.customColorSchemes[id] = previous;
    else delete state.customColorSchemes[id];
    state.pars.forEach((par, index) => { par.color = previousParColors[index]; });
    previousOriginalColors.forEach((color, index) => { partyOriginals.get(index).color = color; });
    colorSchemeError.textContent = "Het kleurenschema kon niet worden opgeslagen.";
    return;
  }
  closeColorSchemeModal();
  if (editingColorSchemeId) {
    render();
    renderPartyGroups();
  } else {
    switchColorScheme(id);
  }
});

function populateSchemeSelect(select, selected) {
  select.replaceChildren();
  getAllColorSchemes().forEach(({ id, name }) => {
    select.add(new Option(name, id));
  });
  select.value = selected;
}


function setDMXFrameRate(rate) {
  if (!window.dmx || typeof window.dmx.setFrameRate !== "function") {
    console.error("DMX-controller is niet geladen; frequentie kan niet worden ingesteld.");
    return;
  }
  window.dmx.setFrameRate(rate);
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

function findAvailableFixtureAddress(preferred, channels) {
  const occupied = [
    ...state.pars.slice(0, state.parCount).filter(Boolean).map(par => [Number(par.address), 4]),
    ...state.dimmers.slice(0, state.dimmerCount).filter(Boolean).map(dimmer => [Number(dimmer.address), 1])
  ];
  const available = address => address >= 1 && address + channels - 1 <= 512 &&
    occupied.every(([start, length]) => !Number.isFinite(start) ||
      address + channels <= start || address >= start + length);
  if (available(preferred)) return preferred;
  for (let address = 1; address + channels - 1 <= 512; address++) {
    if (available(address)) return address;
  }
  throw new Error("Geen vrij DMX-adres voor de nieuwe lamp beschikbaar.");
}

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
          findAvailableFixtureAddress(i * 4 + 1, 4),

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
          findAvailableFixtureAddress(state.parCount * 4 + i + 1, 1),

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
  requireConfig(isObject(config), "De configuratie moet een JSON-object zijn.");
  const customSchemes = config.customColorSchemes ?? {};
  const customSchemesAreValid = isObject(customSchemes) &&
    Object.entries(customSchemes).every(([id, scheme]) =>
      id.length > 0 && isObject(scheme) && typeof scheme.name === "string" &&
      scheme.name.trim().length > 0 && Array.isArray(scheme.colors) &&
      scheme.colors.length > 0 && scheme.colors.every(colorIsValid)
    );
  const schemeIsValid = value => typeof value === "string" &&
    (Object.hasOwn(COLOR_SCHEMES, value) || Object.hasOwn(LEGACY_SCHEMES, value) ||
      Object.hasOwn(customSchemes, value));
  const positionIsValid = value => numberIn(value.x, 0, 10000000) && numberIn(value.y, 0, 10000000);
  const brightnessIsValid = value => numberIn(value, 0, 100);
  const fixtureNameIsValid = fixture => fixture.name === undefined ||
    (typeof fixture.name === "string" && fixture.name.trim().length > 0 && fixture.name.length <= 40);
  const shortcuts = config.schemeShortcuts ?? [];

  requireConfig(integerIn(config.parCount, 0, 30) && integerIn(config.dimmerCount, 0, 32),
    "Ongeldige aantallen lampen.");
  requireConfig(customSchemesAreValid && (Object.hasOwn(COLOR_SCHEMES, config.scheme) ||
    Object.hasOwn(customSchemes, config.scheme)) &&
    brightnessIsValid(config.master) &&
    (integerIn(config.frameRate, 1, 40) ||
      (config.frameRate === undefined && numberIn(config.frameInterval, 25, 5000))) &&
    integerIn(config.partyMinBrightness, 1, 100) && typeof config.audioInputId === "string" &&
    (config.partyTempoSource === undefined || ["detect", "manual"].includes(config.partyTempoSource)) &&
    (config.partyManualBpm === undefined || integerIn(config.partyManualBpm, 30, 540)) &&
    (config.partyDetectionSensitivity === undefined || integerIn(config.partyDetectionSensitivity, 20, 90)) &&
    (config.partyDetectionThreshold === undefined || numberIn(config.partyDetectionThreshold, 0.5, 3)) &&
    (config.manualTransitionMs === undefined || integerIn(config.manualTransitionMs, 0, 30000)),
    "Ongeldige algemene instellingen.");
  requireConfig(Array.isArray(shortcuts) && shortcuts.every(shortcut =>
    isObject(shortcut) && typeof shortcut.schemeId === "string" &&
    (Object.hasOwn(COLOR_SCHEMES, shortcut.schemeId) || Object.hasOwn(customSchemes, shortcut.schemeId)) &&
    positionIsValid(shortcut)
  ),
  "Ongeldige kleurenschema-snelkoppelingen.");
  requireConfig(Array.isArray(config.pars) && config.pars.length === config.parCount &&
    config.pars.every(par => isObject(par) && fixtureNameIsValid(par) && numberIn(par.address, 1, 509) &&
      colorIsValid(par.color) && brightnessIsValid(par.dimmer) && positionIsValid(par)),
    "Ongeldige PAR-instellingen.");
  requireConfig(Array.isArray(config.dimmers) && config.dimmers.length === config.dimmerCount &&
    config.dimmers.every(dimmer => isObject(dimmer) && fixtureNameIsValid(dimmer) && numberIn(dimmer.address, 1, 512) &&
      brightnessIsValid(dimmer.dimmer) && positionIsValid(dimmer)),
    "Ongeldige dimmerinstellingen.");

  requireConfig(Array.isArray(config.partyGroups) &&
    config.partyGroups.every(group => {
      if (!isObject(group)) return false;
      const type = group.type === "blinder" || group.type === "ambient"
        ? group.type
        : group.id === "blinder" ? "blinder" : "ambient";
      const minimum = group.minBrightness ?? config.partyMinBrightness;
      const maximum = group.maxBrightness ?? 100;
      return typeof group.id === "string" && group.id.length > 0 &&
        typeof group.name === "string" && group.name.trim().length > 0 &&
        (type === "blinder" || type === "ambient") &&
        Array.isArray(group.lampIds) && group.lampIds.every(index => integerIn(index, 0, 29)) &&
        schemeIsValid(group.scheme) && numberIn(group.sensitivity, 20, 90) &&
        (group.effects === undefined || (Array.isArray(group.effects) &&
          group.effects.every(effect => typeof effect === "string" && Object.hasOwn(PARTY_EFFECTS, effect)) &&
          new Set(group.effects).size === group.effects.length)) &&
        (group.maxBpm == null || numberIn(group.maxBpm, 30, 540)) &&
        (group.stageShortcut === undefined || (isObject(group.stageShortcut) && positionIsValid(group.stageShortcut))) &&
        integerIn(minimum, 1, 100) && integerIn(maximum, 1, 100) && minimum <= maximum &&
        typeof group.running === "boolean";
    }) && new Set(config.partyGroups.map(group => group.id)).size === config.partyGroups.length,
    "Ongeldige Party Mode-groepen.");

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

    if (config.frameRate === undefined) config.frameRate = 40;
    delete config.frameInterval;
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


