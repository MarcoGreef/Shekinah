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

  state.presets.forEach(preset => {
    stage.appendChild(createPresetTile(preset));
  });
  fitStageToFixtures();
  constrainPresetTiles();
  expandStageForPresets();
  stage.parentElement.scrollLeft = stageScrollLeft;

}

/* CREATE PAR */

function createPar(
  index,
  par
) {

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


  const head =
    document.createElement("div");

  head.className =
    "fixture-head";


  const name =
    document.createElement("div");

  name.className =
    "fixture-name";

  name.textContent =
    `PAR ${index + 1}`;


  const address =
    document.createElement("div");

  address.className =
    "fixture-address";

  address.textContent =
    `DMX ${par.address}`;


  head.appendChild(name);
  head.appendChild(address);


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
    par.color
  );


  updateLampVisual(
    lamp,
    par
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
      button.setAttribute("aria-label", `PAR ${index + 1}: kleur ${color}`);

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

          par.color =
            color;

          lamp.style.setProperty(
            "--lamp-color",
            color
          );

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

          saveState();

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
    par.dimmer;
  slider.setAttribute("aria-label", `Helderheid PAR ${index + 1}`);


  const value =
    document.createElement("span");

  value.className =
    "fixture-dimmer-value";

  value.textContent =
    `${par.dimmer}%`;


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

  const fixture =
    document.createElement("div");

  fixture.className =
    "fixture";

  fixture.style.left =
    `${dimmer.x}px`;

  fixture.style.top =
    `${dimmer.y}px`;


  const channel = clamp(
    Number(dimmer.address),
    1,
    512
  );


  const head =
    document.createElement("div");

  head.className =
    "fixture-head";

  head.innerHTML = `
    <div class="fixture-name">
      Dimmer ${index + 1}
    </div>

    <div class="fixture-address">
      DMX ${channel}
    </div>
  `;


  const icon =
    document.createElement("div");

  icon.className =
    "dimmer-icon";


  const label =
    document.createElement("div");

  label.className =
    "dimmer-label";

  label.textContent =
    `${dimmer.dimmer}%`;


  updateDimmerVisual(
    icon,
    dimmer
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
    dimmer.dimmer;
  slider.setAttribute("aria-label", `Helderheid dimmer ${index + 1}`);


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

      saveState();

    }
  );


  element.addEventListener(
    "pointercancel",
    () => {

      dragging = false;

      saveState();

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
let audioInputsRequest = 0;

function showAudioInputs(devices, selectedId) {
  audioInput.replaceChildren(new Option("Systeemstandaard", ""));
  let selectedFound = !selectedId;
  devices.filter(device => device.kind === "audioinput").forEach((device, index) => {
    const option = new Option(
      device.label || `Audio-ingang ${index + 1} (toestemming nodig)`,
      device.deviceId
    );
    option.disabled = !device.deviceId;
    audioInput.add(option);
    if (device.deviceId && device.deviceId === selectedId) {
      selectedFound = true;
    }
  });
  if (!selectedFound) {
    const option = new Option("Eerder gekozen ingang (niet zichtbaar)", selectedId);
    option.disabled = true;
    audioInput.add(option);
  }
  audioInput.value = selectedId;
}

async function loadAudioInputs() {
  const request = ++audioInputsRequest;
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    audioInputStatus.textContent = "Audio-ingangen weergeven wordt niet ondersteund.";
    return;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (request !== audioInputsRequest) {
      return;
    }
    const inputs = devices.filter(device => device.kind === "audioinput");
    showAudioInputs(inputs, audioInput.value);
    audioInputStatus.textContent = inputs.some(device => !device.label || !device.deviceId)
      ? "Geef microfoontoegang om alle beschikbare ingangen te zien."
      : inputs.length
        ? "Kies een ingang en klik op Opslaan."
        : "Geen audio-ingangen gevonden. Geef zo nodig microfoontoegang en vernieuw de lijst.";
  } catch (error) {
    if (request !== audioInputsRequest) {
      return;
    }
    console.error("Audio-ingangen ophalen mislukt:", error);
    audioInputStatus.textContent = "Audio-ingangen ophalen mislukt. Controleer de browsertoestemming.";
  }
}

refreshAudioInputsBtn.addEventListener("click", async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    audioInputStatus.textContent = "Microfoontoegang wordt niet ondersteund.";
    return;
  }
  refreshAudioInputsBtn.disabled = true;
  let temporaryStream;
  try {
    if (!partyAudio?.stream || !partyAudio.stream.getAudioTracks().some(track => track.readyState === "live")) {
      temporaryStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    await loadAudioInputs();
  } catch (error) {
    console.error("Microfoontoegang mislukt:", error);
    audioInputStatus.textContent = "Microfoontoegang mislukt. Controleer de browsertoestemming.";
  } finally {
    if (temporaryStream) {
      temporaryStream.getTracks().forEach(track => track.stop());
    }
    refreshAudioInputsBtn.disabled = false;
  }
});

if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    if (settingsModal.classList.contains("open")) {
      loadAudioInputs();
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

    switchColorScheme(
      newScheme,
      false
    );

    state.frameRate =
      newFrameRate;

    const previousPartyMinimum = state.partyMinBrightness;
    state.partyMinBrightness = Number(partyMinBrightnessInput.value);

    state.audioInputId = newAudioInputId;

    setDMXFrameRate(state.frameRate);


    ensureFixtures();

    enforcePartyMinimum(previousPartyMinimum);

    saveState();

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

