/* RENDER */

function render() {

  const stageScrollLeft = stage.parentElement.scrollLeft;
  ensureFixtures();

  stage.style.minHeight = "";
  stage.innerHTML = "";

  renderSchemePicker();


  masterSlider.value =
    state.master;

  masterValue.textContent =
    `${state.master}%`;


  state.pars.forEach(
    (par, index) => {

      stage.appendChild(
        createPar(
          index,
          par
        )
      );

    }
  );


  state.dimmers.forEach(
    (dimmer, index) => {

      stage.appendChild(
        createDimmer(
          index,
          dimmer
        )
      );

    }
  );

  state.partyGroups.forEach(group => {
    if (group.stageShortcut) stage.appendChild(createPartyShortcut(group));
  });

  state.schemeShortcuts.forEach(shortcut => {
    const scheme = getAllColorSchemes().find(item => item.id === shortcut.schemeId);
    if (scheme) stage.appendChild(createSchemeShortcut(shortcut, scheme));
  });

  state.presets.forEach(preset => {
    stage.appendChild(createPresetTile(preset));
  });
  fitStageToFixtures();
  constrainPresetTiles();
  expandStageForPresets();
  stage.parentElement.scrollLeft = stageScrollLeft;

}

function addSchemeShortcut(id) {
  const scheme = getAllColorSchemes().find(item => item.id === id);
  if (!scheme) {
    alert("Het kleurenschema bestaat niet meer.");
    return;
  }
  const shortcut = { schemeId: id, x: 0, y: 0 };
  Object.assign(shortcut, findFreeFixturePosition(createSchemeShortcut(shortcut, scheme)));
  state.schemeShortcuts.push(shortcut);
  if (!saveState()) {
    state.schemeShortcuts.pop();
    alert("De kleurenschema-snelkoppeling kon niet worden opgeslagen.");
    return;
  }
  render();
}

function createSchemeShortcut(shortcut, scheme) {
  const tile = document.createElement("div");
  tile.className = "fixture scheme-shortcut";
  tile.dataset.schemeId = scheme.id;
  tile.style.left = `${shortcut.x}px`;
  tile.style.top = `${shortcut.y}px`;
  tile.classList.toggle("active", scheme.id === state.scheme);

  const head = document.createElement("div");
  head.className = "scheme-shortcut-head";
  const handle = document.createElement("span");
  handle.className = "scheme-shortcut-handle";
  handle.textContent = "⋮⋮";
  handle.title = "Versleep het kleurenschema";
  handle.setAttribute("aria-hidden", "true");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "scheme-shortcut-remove";
  remove.textContent = "×";
  remove.title = "Van lichtplan verwijderen";
  remove.setAttribute("aria-label", `Kleurenschema ${scheme.name} van lichtplan verwijderen`);
  remove.addEventListener("click", () => {
    const previous = state.schemeShortcuts;
    state.schemeShortcuts = previous.filter(item => item !== shortcut);
    if (!saveState()) {
      state.schemeShortcuts = previous;
      alert("De kleurenschema-snelkoppeling kon niet worden verwijderd.");
      return;
    }
    render();
  });
  head.append(handle, remove);

  const select = document.createElement("button");
  select.type = "button";
  select.className = "scheme-shortcut-select";
  select.setAttribute("aria-label", `Kleurenschema ${scheme.name} activeren`);
  select.setAttribute("aria-pressed", String(scheme.id === state.scheme));
  select.addEventListener("click", () => switchColorScheme(scheme.id));
  const name = document.createElement("span");
  name.className = "scheme-shortcut-name";
  name.textContent = scheme.name;
  name.title = scheme.name;
  const swatches = document.createElement("div");
  swatches.className = "scheme-shortcut-swatches";
  swatches.setAttribute("role", "img");
  swatches.setAttribute("aria-label", `Kleuren: ${scheme.colors.join(", ")}`);
  scheme.colors.forEach(color => {
    const swatch = document.createElement("span");
    swatch.className = "scheme-swatch";
    swatch.style.background = color;
    swatches.appendChild(swatch);
  });
  select.append(name, swatches);
  tile.append(head, select);
  makeDraggable(tile, shortcut);
  return tile;
}

function removeFixture(kind, index) {
  const key = kind === "par" ? "pars" : "dimmers";
  const countKey = kind === "par" ? "parCount" : "dimmerCount";
  const fixtures = state[key];
  const fixture = fixtures[index];
  if (!fixture) return;
  const name = getFixtureName(fixture, kind, index);
  if (!confirm(`${name} verwijderen? Deze wordt ook uit presets${kind === "par" ? " en partygroepen" : ""} verwijderd.`)) return;

  const previousGroups = state.partyGroups.map(group => group.lampIds);
  const previousPresets = state.presets.map(preset => preset[key]);
  const reindex = oldIndex => oldIndex > index ? oldIndex - 1 : oldIndex;
  state[key] = fixtures.filter((_, fixtureIndex) => fixtureIndex !== index);
  state[countKey] = state[key].length;
  if (kind === "par") {
    state.partyGroups.forEach(group => {
      group.lampIds = group.lampIds.filter(id => id !== index).map(reindex);
    });
  }
  state.presets.forEach(preset => {
    preset[key] = preset[key].filter(item => item.index !== index)
      .map(item => ({ ...item, index: reindex(item.index) }));
  });
  if (!saveState()) {
    state[key] = fixtures;
    state[countKey] = fixtures.length;
    state.partyGroups.forEach((group, groupIndex) => { group.lampIds = previousGroups[groupIndex]; });
    state.presets.forEach((preset, presetIndex) => { preset[key] = previousPresets[presetIndex]; });
    alert(`${name} kon niet worden verwijderd.`);
    return;
  }
  cancelFixtureTransitions(fixture);
  if (kind === "par") removePartyFixture(index);
  render();
  renderPartyGroups();
}

function createFixtureHeader(fixture, kind, index, channel) {
  const head = document.createElement("div");
  head.className = "fixture-head";
  const controls = document.createElement("div");
  controls.className = "fixture-head-controls";
  const address = document.createElement("span");
  address.className = "fixture-address";
  address.textContent = `DMX ${channel}`;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "fixture-remove";
  remove.textContent = "−";
  remove.title = "Van lichtplan verwijderen";
  remove.setAttribute("aria-label", `${getFixtureName(fixture, kind, index)} verwijderen`);
  remove.addEventListener("click", () => removeFixture(kind, index));
  controls.append(address, remove);
  head.append(createFixtureName(fixture, kind, index), controls);
  return head;
}

function createFixtureName(fixtureState, kind, index) {
  const name = document.createElement("div");
  name.className = "fixture-name";
  name.textContent = getFixtureName(fixtureState, kind, index);
  name.title = "Dubbelklik of druk op Enter om de naam te wijzigen";
  name.tabIndex = 0;
  name.setAttribute("role", "button");
  name.setAttribute("aria-label", `${name.textContent}: naam wijzigen`);

  function editName() {
    if (name.querySelector("input")) return;
    const input = document.createElement("input");
    input.className = "fixture-name-input";
    input.type = "text";
    input.maxLength = 40;
    input.value = getFixtureName(fixtureState, kind, index);
    input.setAttribute("aria-label", "Naam van de lamp");
    name.replaceChildren(input);
    let finished = false;
    function finish(save) {
      if (finished) return;
      finished = true;
      const value = input.value.trim();
      if (save && !value) {
        alert("Vul een naam voor de lamp in.");
      } else if (save && value !== getFixtureName(fixtureState, kind, index)) {
        const previous = fixtureState.name;
        fixtureState.name = value;
        if (!saveState()) {
          if (previous === undefined) delete fixtureState.name;
          else fixtureState.name = previous;
          alert("De lampnaam kon niet worden opgeslagen.");
        }
      }
      render();
      renderPartyGroups();
    }
    input.addEventListener("pointerdown", event => event.stopPropagation());
    input.addEventListener("dblclick", event => event.stopPropagation());
    input.addEventListener("keydown", event => {
      event.stopPropagation();
      if (event.key === "Enter") finish(true);
      if (event.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    input.focus();
    input.select();
  }
  name.addEventListener("pointerdown", event => event.stopPropagation());
  name.addEventListener("dblclick", editName);
  name.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      editName();
    }
  });
  return name;
}

/* CREATE PAR */

function createPar(
  index,
  par
) {

  const visualPar = getTransitionFixture(par);
  const fixture =
    document.createElement("div");

  fixture.className =
    "fixture";

  fixture.dataset.parIndex =
    String(index);

  fixture.style.left =
    `${par.x}px`;

  fixture.style.top =
    `${par.y}px`;


  const head = createFixtureHeader(par, "par", index, par.address);
  const address = head.querySelector(".fixture-address");


  /*
    Lamp
  */

  const lampArea =
    document.createElement("div");

  lampArea.className =
    "lamp-area";


  const lamp =
    document.createElement("div");

  lamp.className =
    "lamp";

  lamp.style.setProperty(
    "--lamp-color",
    visualPar.color
  );


  updateLampVisual(
    lamp,
    visualPar
  );


  lampArea.appendChild(
    lamp
  );


  /*
    Colors
  */

  const colorButtons =
    document.createElement("div");

  colorButtons.className =
    "color-buttons";


  const colors =
    getSchemeColors(state.scheme);


  colors.forEach(
    (color) => {

      const button =
        document.createElement(
          "button"
        );

      button.className =
        "color-btn";
      button.type = "button";
      button.setAttribute("aria-label", `${getFixtureName(par, "par", index)}: kleur ${color}`);

      button.style.background =
        color;

      button.style.color =
        color;


      if (
        String(par.color).toLowerCase() ===
        color.toLowerCase()
      ) {

        button.classList.add(
          "active"
        );

      }


      button.addEventListener(
        "pointerdown",
        event => {

          event.stopPropagation();

        }
      );


      button.addEventListener(
        "click",
        event => {

          event.stopPropagation();

          if (getPartyOwner(index)) {
            cancelFixtureTransitions(par, ["color"]);
            par.color = color;
            lamp.style.setProperty("--lamp-color", color);
          } else {
            transitionFixture(par, { color });
            lamp.style.setProperty("--lamp-color", getTransitionFixture(par).color);
          }

          colorButtons
            .querySelectorAll(
              ".color-btn"
            )
            .forEach(
              b =>
                b.classList.remove(
                  "active"
                )
            );

          button.classList.add(
            "active"
          );

          if (!saveState()) alert("De kleur is gewijzigd, maar kon niet worden opgeslagen.");

        }
      );


      colorButtons.appendChild(
        button
      );

    }
  );


  /*
    PAR dimmer
  */

  const dimmer =
    document.createElement("div");

  dimmer.className =
    "fixture-dimmer";


  const dimmerIcon =
    document.createElement("span");

  dimmerIcon.className =
    "fixture-dimmer-icon";

  dimmerIcon.textContent =
    "☀";


  const slider =
    document.createElement("input");

  slider.type =
    "range";

  slider.min =
    "0";

  slider.max =
    "100";

  slider.value =
    visualPar.dimmer;
  slider.setAttribute("aria-label", `Helderheid ${getFixtureName(par, "par", index)}`);


  const value =
    document.createElement("span");

  value.className =
    "fixture-dimmer-value";

  value.textContent =
    `${visualPar.dimmer}%`;


  slider.addEventListener(
    "pointerdown",
    event => {

      event.stopPropagation();

    }
  );

  slider.addEventListener(
    "input",
    event => {

      event.stopPropagation();

      cancelFixtureTransitions(par, ["dimmer"]);
      const owner = getPartyOwner(index);
      par.dimmer = owner
        ? clampGroupBrightness(Number(slider.value), owner)
        : Number(slider.value);
      slider.value = par.dimmer;

      value.textContent =
        `${par.dimmer}%`;

      updateLampVisual(
        lamp,
        par
      );

      saveState();

    }
  );


  dimmer.appendChild(
    dimmerIcon
  );

  dimmer.appendChild(
    slider
  );

  dimmer.appendChild(
    value
  );


  /*
    DMX adres
  */

  const addressRow =
    document.createElement("div");

  addressRow.className =
    "address-row";


  const addressLabel =
    document.createElement("span");

  addressLabel.className =
    "address-label";

  addressLabel.textContent =
    "Adres";


  const addressInput =
    document.createElement("input");

  addressInput.className =
    "address-input";

  addressInput.type =
    "number";

  addressInput.min =
    "1";

  addressInput.max =
    "509";

  addressInput.value =
    par.address;

  addressInput.title =
    "DMX startadres van deze PAR";


  addressInput.addEventListener(
    "pointerdown",
    event => {

      event.stopPropagation();

    }
  );


  addressInput.addEventListener(
    "click",
    event => {

      event.stopPropagation();

    }
  );


  addressInput.addEventListener(
    "input",
    event => {

      event.stopPropagation();

      let newAddress =
        Number(
          addressInput.value
        );


      if (
        !Number.isFinite(newAddress)
      ) {

        return;

      }


      newAddress =
        clamp(
          Math.round(newAddress),
          1,
          509
        );


      par.address =
        newAddress;

      address.textContent =
        `DMX ${newAddress}`;

      saveState();

    }
  );


  addressInput.addEventListener(
    "change",
    event => {

      event.stopPropagation();

      let newAddress =
        clamp(
          Number(addressInput.value),
          1,
          509
        );

      par.address =
        newAddress;

      addressInput.value =
        newAddress;

      address.textContent =
        `DMX ${newAddress}`;

      saveState();

    }
  );


  addressRow.appendChild(
    addressLabel
  );

  addressRow.appendChild(
    addressInput
  );


  fixture.appendChild(head);

  fixture.appendChild(lampArea);

  fixture.appendChild(
    colorButtons
  );

  fixture.appendChild(dimmer);

  fixture.appendChild(
    addressRow
  );


  makeDraggable(
    fixture,
    par
  );


  return fixture;

}


/* LAMP VISUAL */

function updateLampVisual(
  lamp,
  par
) {

  const brightness =
    Math.max(
      0.08,
      Number(par.dimmer) / 100
    );


  lamp.style.filter =
    `brightness(${brightness})`;

}


/* CREATE DIMMER */

function createDimmer(
  index,
  dimmer
) {

  const visualDimmer = getTransitionFixture(dimmer);
  const fixture =
    document.createElement("div");

  fixture.className =
    "fixture";

  fixture.dataset.dimmerIndex = String(index);

  fixture.style.left =
    `${dimmer.x}px`;

  fixture.style.top =
    `${dimmer.y}px`;


  const channel = clamp(
    Number(dimmer.address),
    1,
    512
  );


  const head = createFixtureHeader(dimmer, "dimmer", index, channel);


  const icon =
    document.createElement("div");

  icon.className =
    "dimmer-icon";


  const label =
    document.createElement("div");

  label.className =
    "dimmer-label";

  label.textContent =
    `${visualDimmer.dimmer}%`;


  updateDimmerVisual(
    icon,
    visualDimmer
  );


  const slider =
    document.createElement("input");

  slider.type =
    "range";

  slider.min =
    "0";

  slider.max =
    "100";

  slider.value =
    visualDimmer.dimmer;
  slider.setAttribute("aria-label", `Helderheid ${getFixtureName(dimmer, "dimmer", index)}`);


  slider.addEventListener(
    "pointerdown",
    event => {

      event.stopPropagation();

    }
  );

  const addressRow =
    document.createElement("div");

  addressRow.className =
    "address-row";

  const addressLabel =
    document.createElement("span");

  addressLabel.className =
    "address-label";

  addressLabel.textContent =
    "Adres";

  const addressInput =
    document.createElement("input");

  addressInput.className =
    "address-input";

  addressInput.type =
    "number";

  addressInput.min =
    "1";

  addressInput.max =
    "512";

  addressInput.value =
    channel;

  addressInput.title =
    "DMX-adres van deze dimmer";

  addressInput.addEventListener(
    "pointerdown",
    event => {

      event.stopPropagation();

    }
  );

  addressInput.addEventListener(
    "click",
    event => {

      event.stopPropagation();

    }
  );

  addressInput.addEventListener(
    "input",
    event => {

      event.stopPropagation();

      dimmer.address = clamp(
        Number(addressInput.value),
        1,
        512
      );

      addressInput.value =
        dimmer.address;

      head.querySelector(
        ".fixture-address"
      ).textContent =
        `DMX ${dimmer.address}`;

      saveState();

    }
  );

  addressRow.appendChild(
    addressLabel
  );

  addressRow.appendChild(
    addressInput
  );

  slider.addEventListener(
    "input",
    event => {

      event.stopPropagation();

      cancelFixtureTransitions(dimmer, ["dimmer"]);
      dimmer.dimmer =
        Number(slider.value);

      label.textContent =
        `${dimmer.dimmer}%`;

      updateDimmerVisual(
        icon,
        dimmer
      );

      saveState();

    }
  );


  icon.textContent =
    "☀";


  fixture.appendChild(
    head
  );

  fixture.appendChild(
    icon
  );

  fixture.appendChild(
    label
  );

  fixture.appendChild(
    slider
  );

  fixture.appendChild(
    addressRow
  );


  makeDraggable(
    fixture,
    dimmer
  );


  return fixture;

}

function renderTransitionVisuals(now) {
  state.pars.forEach((par, index) => {
    const fixture = stage.querySelector(`[data-par-index="${index}"]`);
    if (!fixture) return;
    const visual = getTransitionFixture(par, now);
    const lamp = fixture.querySelector(".lamp");
    lamp.style.setProperty("--lamp-color", visual.color);
    updateLampVisual(lamp, visual);
    fixture.querySelector('.fixture-dimmer input[type="range"]').value = visual.dimmer;
    fixture.querySelector(".fixture-dimmer-value").textContent = `${visual.dimmer}%`;
  });
  state.dimmers.forEach((dimmer, index) => {
    const fixture = stage.querySelector(`[data-dimmer-index="${index}"]`);
    if (!fixture) return;
    const visual = getTransitionFixture(dimmer, now);
    updateDimmerVisual(fixture.querySelector(".dimmer-icon"), visual);
    fixture.querySelector('input[type="range"]').value = visual.dimmer;
    fixture.querySelector(".dimmer-label").textContent = `${visual.dimmer}%`;
  });
}


/* DIMMER VISUAL */

function updateDimmerVisual(
  icon,
  dimmer
) {

  const brightness =
    Math.max(
      .2,
      Number(dimmer.dimmer) / 100
    );


  icon.style.filter =
    `brightness(${brightness})`;

}


/* DRAG */

function makeDraggable(
  element,
  fixtureState
) {

  let dragging = false;

  let offsetX = 0;

  let offsetY = 0;


  element.addEventListener(
    "pointerdown",
    event => {

      if (
        event.target.closest(
          "button, input, select"
        )
      ) {

        return;

      }


      dragging = true;


      element.setPointerCapture(
        event.pointerId
      );


      const rect =
        element.getBoundingClientRect();


      offsetX =
        event.clientX -
        rect.left;

      offsetY =
        event.clientY -
        rect.top;

    }
  );


  element.addEventListener(
    "pointermove",
    event => {

      if (!dragging) {
        return;
      }


      const stageRect =
        stage.getBoundingClientRect();


      let x =
        event.clientX -
        stageRect.left -
        offsetX;


      let y =
        event.clientY -
        stageRect.top -
        offsetY;


      x =
        clamp(
          x,
          0,
          stageRect.width -
          element.offsetWidth
        );


      y =
        clamp(
          y,
          0,
          stageRect.height -
          element.offsetHeight
        );


      element.style.left =
        `${x}px`;

      element.style.top =
        `${y}px`;


      fixtureState.x =
        Math.round(x);

      fixtureState.y =
        Math.round(y);

    }
  );


  element.addEventListener(
    "pointerup",
    () => {

      if (!dragging) {
        return;
      }

      dragging = false;

      if (!saveState()) alert("De positie is gewijzigd, maar kon niet worden opgeslagen.");

    }
  );


  element.addEventListener(
    "pointercancel",
    () => {

      dragging = false;

      if (!saveState()) alert("De positie is gewijzigd, maar kon niet worden opgeslagen.");

    }
  );

}


/* MASTER */

masterSlider.addEventListener(
  "input",
  () => {

    setMaster(
      masterSlider.value
    );

  }
);

/* SETTINGS */

let settingsSaving = false;
const audioInputsRequests = new WeakMap();

function selectAudioInput(select, selectedId) {
  if (![...select.options].some(option => option.value === selectedId)) {
    const option = new Option("Eerder gekozen ingang (niet zichtbaar)", selectedId);
    option.disabled = true;
    select.add(option);
  }
  select.value = selectedId;
}

function showAudioInputs(devices, selectedId, select = audioInput) {
  select.replaceChildren(new Option("Systeemstandaard", ""));
  devices.filter(device => device.kind === "audioinput").forEach((device, index) => {
    const option = new Option(
      device.label || `Audio-ingang ${index + 1} (toestemming nodig)`,
      device.deviceId
    );
    option.disabled = !device.deviceId;
    select.add(option);
  });
  selectAudioInput(select, selectedId);
}

async function loadAudioInputs(select = audioInput, status = audioInputStatus) {
  const request = (audioInputsRequests.get(select) || 0) + 1;
  audioInputsRequests.set(select, request);
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    status.textContent = "Audio-ingangen weergeven wordt niet ondersteund.";
    return;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (request !== audioInputsRequests.get(select)) {
      return;
    }
    const inputs = devices.filter(device => device.kind === "audioinput");
    showAudioInputs(inputs, select.value, select);
    status.textContent = inputs.some(device => !device.label || !device.deviceId)
      ? "Geef microfoontoegang om alle beschikbare ingangen te zien."
      : inputs.length
        ? (select === audioInput ? "Kies een ingang en klik op Opslaan." : "Wijzigingen worden direct opgeslagen.")
        : "Geen audio-ingangen gevonden. Geef zo nodig microfoontoegang en vernieuw de lijst.";
  } catch (error) {
    if (request !== audioInputsRequests.get(select)) {
      return;
    }
    console.error("Audio-ingangen ophalen mislukt:", error);
    status.textContent = "Audio-ingangen ophalen mislukt. Controleer de browsertoestemming.";
  }
}

async function refreshAudioInputList(select = audioInput, status = audioInputStatus, button = refreshAudioInputsBtn) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status.textContent = "Microfoontoegang wordt niet ondersteund.";
    return;
  }
  button.disabled = true;
  let temporaryStream;
  try {
    if (!partyAudio?.stream || !partyAudio.stream.getAudioTracks().some(track => track.readyState === "live")) {
      temporaryStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    await loadAudioInputs(select, status);
  } catch (error) {
    console.error("Microfoontoegang mislukt:", error);
    status.textContent = "Microfoontoegang mislukt. Controleer de browsertoestemming.";
  } finally {
    if (temporaryStream) {
      temporaryStream.getTracks().forEach(track => track.stop());
    }
    button.disabled = false;
  }
}

refreshAudioInputsBtn.addEventListener("click", () => refreshAudioInputList());

if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    if (settingsModal.classList.contains("open")) {
      loadAudioInputs();
    }
    if (document.getElementById("audioDebugModal").classList.contains("open")) {
      loadAudioInputs(document.getElementById("audioDebugInput"), document.getElementById("audioDebugInputStatus"));
    }
  });
}

function openSettings() {

  parCountInput.value =
    state.parCount;

  dimmerCountInput.value =
    state.dimmerCount;

  frameRateInput.value =
    state.frameRate;

  manualTransitionInput.value = state.manualTransitionMs;

  partyMinBrightnessInput.value =
    state.partyMinBrightness;
  partyMinBrightnessInput.setCustomValidity("");

  populateSchemeSelect(schemeInput, state.scheme);

  showAudioInputs([], state.audioInputId || "");
  audioInputStatus.textContent = "Audio-ingangen ophalen...";
  loadAudioInputs();

  settingsModal.classList.add(
    "open"
  );

}


function closeSettings() {

  if (settingsSaving) {
    return;
  }
  settingsModal.classList.remove(
    "open"
  );

}


settingsBtn.addEventListener(
  "click",
  openSettings
);

closeSettingsBtn.addEventListener(
  "click",
  closeSettings
);

cancelSettingsBtn.addEventListener(
  "click",
  closeSettings
);


settingsModal.addEventListener(
  "click",
  event => {

    if (
      event.target ===
      settingsModal
    ) {

      closeSettings();

    }

  }
);


/* SAVE SETTINGS */

partyMinBrightnessInput.addEventListener("input", () => {
  partyMinBrightnessInput.setCustomValidity("");
});

saveSettingsBtn.addEventListener(
  "click",
  async () => {

    if (settingsSaving) {
      return;
    }
    if (!frameRateInput.reportValidity()) {
      return;
    }
    if (!manualTransitionInput.reportValidity()) {
      return;
    }
    const conflictingGroup = state.partyGroups.find(group =>
      group.minBrightness == null &&
      Number(partyMinBrightnessInput.value) > getGroupMaxBrightness(group)
    );
    partyMinBrightnessInput.setCustomValidity(conflictingGroup
      ? `Het standaardminimum is hoger dan het maximum van ${conflictingGroup.name}.`
      : "");
    if (!partyMinBrightnessInput.reportValidity()) {
      return;
    }
    settingsSaving = true;
    saveSettingsBtn.disabled = true;
    const newAudioInputId = audioInput.value;
    try {
      if (newAudioInputId !== (state.audioInputId || "")) {
        await switchPartyAudioInput(newAudioInputId);
      }
    } catch (error) {
      console.error("Audio-ingang wijzigen mislukt:", error);
      audioInputStatus.textContent = "Audio-ingang wijzigen mislukt. Controleer de aansluiting en microfoontoegang.";
      return;
    } finally {
      settingsSaving = false;
      saveSettingsBtn.disabled = false;
    }

    const newParCount =
      clamp(
        Number(parCountInput.value) || 0,
        0,
        30
      );


    const newDimmerCount =
      clamp(
        Number(dimmerCountInput.value) || 0,
        0,
        32
      );


    const newScheme =
      schemeInput.value;

    const newFrameRate = Number(frameRateInput.value);


    state.parCount =
      newParCount;

    state.dimmerCount =
      newDimmerCount;

    state.manualTransitionMs = Number(manualTransitionInput.value);
    if (newScheme !== state.scheme) switchColorScheme(newScheme, false, true);

    state.frameRate =
      newFrameRate;

    const previousPartyMinimum = state.partyMinBrightness;
    state.partyMinBrightness = Number(partyMinBrightnessInput.value);

    state.audioInputId = newAudioInputId;

    setDMXFrameRate(state.frameRate);


    ensureFixtures();

    enforcePartyMinimum(previousPartyMinimum);

    if (!saveState()) alert("De instellingen zijn toegepast, maar konden niet worden opgeslagen.");

    render();
    renderPartyGroups();

    closeSettings();

  }
);


/* RESET */

resetBtn.addEventListener(
  "click",
  () => {

    const confirmed =
      confirm(
        "De volledige configuratie wordt gewist: lampen, adressen, posities, groepen, presets en eigen kleurenschema's. De DMX-verbinding en Party Mode stoppen. Standaardinstellingen herstellen?"
      );


    if (!confirmed) {
      return;
    }


    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error("Standaardinstellingen herstellen mislukt:", error);
      alert("De configuratie kon niet worden gewist; de app is niet gereset.");
      return;
    }

    location.reload();

  }
);


/* CONNECT */

connectBtn.addEventListener(
  "click",
  async () => {

    if (
      !window.dmx ||
      typeof window.dmx.connect !==
      "function"
    ) {

      alert(
        "DMX-controller is niet geladen."
      );

      return;

    }


    try {

      await window.dmx.connect();

      if (!window.dmx.connected) {
        return;
      }

      connectionStatus.classList.add(
        "connected"
      );

      statusText.textContent =
        "DMX verbonden";

      connectBtn.textContent =
        "Verbonden";

      connectBtn.disabled =
        true;


    } catch (error) {

      console.error(error);

      alert(
        "Verbinden met de DMX-interface is mislukt."
      );

    }

  }
);


/* INITIALIZE */

loadState();
initializePartyTempoControls();
initializeAudioDebug();

setDMXFrameRate(state.frameRate);

render();
renderPartyGroups();

