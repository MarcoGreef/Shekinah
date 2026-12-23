let partyAudioContext = null;
const PARTY_BEAT_INTERVAL = 30;
let partyAnalyser = null;
let partySource = null;
let partyStream = null;
let partyMicrophoneStart = null;
let partyFrequencyData = null;
let partyBeatTimer = null;
let partyBeatBaseline = 0;
let partyPreviousEnergy = 0;
let partyLastBeatTime = 0;
let beatDotTimer = null;
const partyGroupBeats = new Map();
const partyOriginals = new Map();
const ambientTransitions = new Map();
const ambientColorSteps = new Map();


function setMicStatus(listening, text) {

  if (micStatus) {
    micStatus.classList.toggle(
      "listening",
      listening
    );
  }

  if (micStatusText) {
    micStatusText.textContent = text;
  }

}


async function startPartyMicrophone() {

  if (!partyMicrophoneStart) {
    partyMicrophoneStart = openPartyMicrophone();
  }

  try {
    await partyMicrophoneStart;
  } finally {
    partyMicrophoneStart = null;
  }

}

function requestPartyAudio(deviceId) {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      autoGainControl: false,
      echoCancellation: false,
      noiseSuppression: false
    }
  });
}

function connectPartyStream(stream) {
  let source;
  try {
    source = partyAudioContext.createMediaStreamSource(stream);
    source.connect(partyAnalyser);
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }

  const oldStream = partyStream;
  const oldSource = partySource;
  partyStream = stream;
  partySource = source;
  partyBeatBaseline = 0;
  partyPreviousEnergy = 0;
  stream.getAudioTracks().forEach(track => {
    track.addEventListener("ended", () => {
      if (partyStream === stream) {
        setMicStatus(false, "Microfoon gestopt; herstart een groep");
      }
    });
  });
  if (oldSource) {
    oldSource.disconnect();
  }
  if (oldStream) {
    oldStream.getTracks().forEach(track => track.stop());
  }
}

async function switchPartyAudioInput(deviceId) {
  if (partyMicrophoneStart) {
    await partyMicrophoneStart;
  }
  if (!partyAudioContext || partyAudioContext.state === "closed") {
    return;
  }

  partyMicrophoneStart = (async () => {
    const stream = await requestPartyAudio(deviceId);
    connectPartyStream(stream);
    if (partyAudioContext.state === "running") {
      setMicStatus(true, "Microfoon luistert");
    }
  })();
  try {
    await partyMicrophoneStart;
  } finally {
    partyMicrophoneStart = null;
  }
}


async function openPartyMicrophone() {

  if (!navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia) {
    setMicStatus(
      false,
      "Microfoon niet ondersteund"
    );
    throw new Error(
      "Microfoon opnemen wordt niet ondersteund."
    );
  }

  if (partyAudioContext && partyStream &&
      partyStream.getAudioTracks().some(track => track.readyState === "live")) {
    await partyAudioContext.resume();
    if (partyBeatTimer === null) {
      partyBeatTimer = setInterval(runPartyBeatLoop, PARTY_BEAT_INTERVAL);
    }
    setMicStatus(
      true,
      "Microfoon luistert"
    );
    return;
  }

  if (partyAudioContext) {
    clearInterval(partyBeatTimer);
    partyBeatTimer = null;
    if (partyAudioContext.state !== "closed") {
      await partyAudioContext.close();
    }
    partyAudioContext = null;
    partySource = null;
    if (partyStream) {
      partyStream.getTracks().forEach(track => track.stop());
      partyStream = null;
    }
  }

  const stream =
    await requestPartyAudio(state.audioInputId);

  try {
    partyAudioContext = new AudioContext();
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }

  const context = partyAudioContext;
  context.addEventListener("statechange", () => {
    if (partyAudioContext !== context) {
      return;
    }
    if (context.state === "running" &&
        partyStream &&
        partyStream.getAudioTracks().some(track => track.readyState === "live")) {
      partyBeatBaseline = 0;
      partyPreviousEnergy = 0;
      setMicStatus(true, "Microfoon luistert");
    } else {
      setMicStatus(false, "Microfoon onderbroken; herstart een groep");
    }
  });
  partyAnalyser =
    partyAudioContext.createAnalyser();

  partyAnalyser.fftSize = 1024;
  partyAnalyser.smoothingTimeConstant = 0.45;

  connectPartyStream(stream);

  partyFrequencyData =
    new Uint8Array(
      partyAnalyser.frequencyBinCount
    );

  setMicStatus(
    true,
    "Microfoon luistert"
  );

  partyBeatTimer = setInterval(runPartyBeatLoop, PARTY_BEAT_INTERVAL);

}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && partyAudioContext &&
      partyAudioContext.state === "suspended") {
    partyAudioContext.resume().catch(error => {
      console.error("Microfoon hervatten mislukt:", error);
      setMicStatus(false, "Microfoon onderbroken; herstart een groep");
    });
  }
});


function getPartyScheme(group) {

  const scheme =
    COLOR_SCHEMES[group.scheme] ||
    LEGACY_SCHEMES[group.scheme] ||
    state.customColorSchemes?.[group.scheme]?.colors;

  return scheme ||
    COLOR_SCHEMES.djParty;

}


function getSafePartyDimmer(value, minimum) {

  return Math.max(
    minimum,
    Math.min(
      100,
      Number(value) || 0
    )
  );

}

function getPartyOwner(index) {
  const groups = state.partyGroups.filter(group =>
    group.running && (group.lampIds || []).includes(index)
  );
  return groups.find(group => group.type === "blinder") || groups[groups.length - 1];
}

function getGroupMinBrightness(group) {
  return group.minBrightness ?? state.partyMinBrightness;
}

function getGroupMaxBrightness(group) {
  return group.maxBrightness ?? 100;
}

function clampGroupBrightness(value, group) {
  return Math.min(
    getGroupMaxBrightness(group),
    getSafePartyDimmer(value, getGroupMinBrightness(group))
  );
}

function transitionKey(group, index) {
  return `${group.id}:${index}`;
}

function clearPartyEffects(index) {
  const par = state.pars[index];
  if (par) {
    delete par._partyFlashUntil;
  }
  state.partyGroups.forEach(group => {
    ambientTransitions.delete(transitionKey(group, index));
  });
}

function reconcilePartyOwner(index, previousOwner) {
  const owner = getPartyOwner(index);
  if (owner === previousOwner) {
    return;
  }
  clearPartyEffects(index);
  if (!owner) {
    restorePartyLamp(index);
  } else if (state.pars[index]) {
    state.pars[index].dimmer = getGroupMinBrightness(owner);
  }
}

function enforcePartyMinimum(previousMinimum, changedGroup) {
  let changed = false;
  state.pars.forEach((par, index) => {
    const group = getPartyOwner(index);
    if (!group) {
      return;
    }
    const dimmer = previousMinimum !== undefined &&
      (changedGroup ? group === changedGroup : group.minBrightness == null) &&
      !par._partyFlashUntil && !ambientTransitions.has(transitionKey(group, index)) &&
      par.dimmer === previousMinimum
      ? getGroupMinBrightness(group)
      : clampGroupBrightness(par.dimmer, group);
    if (dimmer !== par.dimmer) {
      par.dimmer = dimmer;
      changed = true;
    }
  });
  return changed;
}

function getPartyMaxBpm(group) {

  const bpm = Number(group.maxBpm);
  return Number.isFinite(bpm) && bpm >= 30 && bpm <= 540
    ? bpm
    : 540;

}


function triggerPartyGroupBeat(group, now) {

  const previous = partyGroupBeats.get(group.id);
  const minimumInterval = 60000 / getPartyMaxBpm(group);
  const elapsed = previous ? now - previous.time : minimumInterval;
  if (previous && elapsed < minimumInterval) {
    if (minimumInterval - elapsed <= PARTY_BEAT_INTERVAL) {
      previous.pending = true;
    }
    return false;
  }

  const count = previous ? previous.count + 1 : 1;
  partyGroupBeats.set(group.id, { time: now, count });
  applyPartyBeat(group, now, count, elapsed);
  return true;

}

function advanceAmbientTransition(group, index, now) {
  const key = transitionKey(group, index);
  const transition = ambientTransitions.get(key);
  if (!transition) {
    return false;
  }

  const par = state.pars[index];
  const progress = Math.max(0, Math.min(1, (now - transition.start) / transition.duration));
  const eased = progress * progress * (3 - 2 * progress);
  const channels = [1, 3, 5].map(offset => {
    const from = parseInt(transition.fromColor.slice(offset, offset + 2), 16);
    const to = parseInt(transition.toColor.slice(offset, offset + 2), 16);
    return Math.round(from + (to - from) * eased).toString(16).padStart(2, "0");
  });
  const color = `#${channels.join("")}`.toUpperCase();
  const dimmer = clampGroupBrightness(
    Math.round(transition.fromDimmer + (transition.toDimmer - transition.fromDimmer) * eased),
    group
  );
  const changed = par.color.toUpperCase() !== color || par.dimmer !== dimmer;
  par.color = color;
  par.dimmer = dimmer;
  if (progress === 1) {
    ambientTransitions.delete(key);
  }
  return changed;
}


function applyPartyBeat(group, now, beatCount, beatInterval) {

  const lampIds =
    Array.isArray(group.lampIds)
      ? group.lampIds
      : [];

  const colors =
    getPartyScheme(group);

  const ambientStep = ambientColorSteps.get(group.id) || 0;
  let ambientStarted = false;

  lampIds.forEach((lampIndex, position) => {

    const par =
      state.pars[lampIndex];

    if (!par || getPartyOwner(lampIndex) !== group) {
      return;
    }

    if (group.type === "blinder") {
      const blinderPalette =
        ["#FFFFFF"].concat(colors);

      par.color =
        blinderPalette[
          (beatCount +
            position *
            Math.max(
              1,
              Math.floor(
                blinderPalette.length /
                Math.max(
                  1,
                  lampIds.length
                )
              )
            )) %
          blinderPalette.length
        ];

      par.dimmer = getGroupMaxBrightness(group);

      par._partyFlashUntil =
        now + Math.min(110, Math.max(45, beatInterval * 0.25));

    } else {

      advanceAmbientTransition(group, lampIndex, now);
      const key = transitionKey(group, lampIndex);
      if (ambientTransitions.has(key)) {
        return;
      }

      const sideOffset =
        group.id === "ambientRight"
          ? 1
          : 0;

      const stageX =
        Number(par.x) || 0;

      const stageSide =
        stageX > 320 ? 1 : 0;

      const colorIndex =
        (ambientStep +
          position +
          sideOffset +
          stageSide) %
        colors.length;

      const targetColor = colors[colorIndex];
      ambientTransitions.set(key, {
        start: now,
        duration: Math.max(500, Math.min(1600, beatInterval * 1.5)),
        fromColor: /^#[0-9a-f]{6}$/i.test(par.color) ? par.color : targetColor,
        toColor: targetColor,
        fromDimmer: par.dimmer,
        toDimmer: ambientStep % 2 === 0
          ? getGroupMaxBrightness(group)
          : getGroupMinBrightness(group)
      });
      ambientStarted = true;

    }

  });

  if (ambientStarted) {
    ambientColorSteps.set(group.id, ambientStep + 1);
  }

}


function decayPartyEffects(now) {

  let changed = false;

  state.partyGroups
    .filter(group => group.running)
    .forEach(group => {

      (group.lampIds || []).forEach(lampIndex => {

        const par =
          state.pars[lampIndex];

        if (!par || getPartyOwner(lampIndex) !== group) {
          return;
        }

        if (group.type === "blinder") {

          if (
            par._partyFlashUntil &&
            now > par._partyFlashUntil
          ) {

            par.dimmer =
              getGroupMinBrightness(group);

            par._partyFlashUntil =
              0;
            changed = true;

          }

        } else if (group.type !== "blinder") {
          changed = advanceAmbientTransition(group, lampIndex, now) || changed;
        }

      });

    });

  return changed;

}


function runPartyBeatLoop() {

  if (!partyAnalyser ||
      !partyFrequencyData) {
    return;
  }

  partyAnalyser.getByteFrequencyData(
    partyFrequencyData
  );

  let energy = 0;
  const binWidth = partyAudioContext.sampleRate / partyAnalyser.fftSize;
  const firstBassBin = Math.max(1, Math.ceil(40 / binWidth));
  const lastBassBin = Math.min(
    partyFrequencyData.length - 1,
    Math.max(firstBassBin, Math.floor(180 / binWidth))
  );

  for (
    let i = firstBassBin;
    i <= lastBassBin;
    i++
  ) {

    energy +=
      partyFrequencyData[i];

  }

  energy =
    energy / (lastBassBin - firstBassBin + 1);

  const now =
    performance.now();

  const activeGroup =
    state.partyGroups.find(
      group => group.running
    );

  const sensitivity =
    activeGroup
      ? Number(activeGroup.sensitivity)
      : 55;

  const threshold = Math.max(
    2,
    partyBeatBaseline *
      (0.01 + (90 - Math.max(20, Math.min(90, sensitivity))) * 0.0007)
  );

  const isBeat =
    energy >= 20 &&
    energy - partyBeatBaseline > threshold &&
    energy - partyPreviousEnergy >= 0.5 &&
    now - partyLastBeatTime >= 110;

  partyBeatBaseline = partyBeatBaseline
    ? partyBeatBaseline + (energy - partyBeatBaseline) * 0.08
    : energy;
  partyPreviousEnergy = energy;

  let visualChanged = false;
  if (isBeat) {

    partyLastBeatTime = now;
    beatDot.classList.add("active");
    clearTimeout(beatDotTimer);
    beatDotTimer = setTimeout(() => {
      beatDot.classList.remove("active");
    }, 90);

    state.partyGroups
      .filter(group => group.running)
      .forEach(group => {
        visualChanged = triggerPartyGroupBeat(group, now) || visualChanged;
      });

  }

  state.partyGroups
    .filter(group => group.running && partyGroupBeats.get(group.id)?.pending)
    .forEach(group => {
      const previous = partyGroupBeats.get(group.id);
      if (now - previous.time >= 60000 / getPartyMaxBpm(group)) {
        visualChanged = triggerPartyGroupBeat(group, now) || visualChanged;
      }
    });

  visualChanged = decayPartyEffects(now) || visualChanged;
  visualChanged = enforcePartyMinimum() || visualChanged;
  if (visualChanged) renderLampVisuals();

}


function renderLampVisuals() {

  state.pars.forEach((par, index) => {

    const lamp =
      stage.querySelector(
        `[data-par-index="${index}"] .lamp`
      );

    if (lamp) {
      lamp.style.setProperty(
        "--lamp-color",
        par.color
      );
      updateLampVisual(
        lamp,
        par
      );
      const fixture = lamp.closest(".fixture");
      const slider = fixture.querySelector('.fixture-dimmer input[type="range"]');
      const value = fixture.querySelector(".fixture-dimmer-value");
      slider.value = par.dimmer;
      value.textContent = `${par.dimmer}%`;
    }

  });

}


function rememberPartyLamp(index) {

  if (partyOriginals.has(index)) {
    return;
  }

  const par =
    state.pars[index];

  if (!par) {
    return;
  }

  partyOriginals.set(
    index,
    {
      color: par.color,
      dimmer: par.dimmer
    }
  );

}


function restorePartyLamp(index) {

  const original =
    partyOriginals.get(index);

  const par =
    state.pars[index];

  if (!original || !par) {
    return;
  }

  par.color = original.color;
  par.dimmer =
    getSafePartyDimmer(
      original.dimmer,
      12
    );
  delete par._partyFlashUntil;
  partyOriginals.delete(index);

}


async function togglePartyGroup(groupId) {

  const group =
    state.partyGroups.find(
      item => item.id === groupId
    );

  if (!group) {
    return;
  }

  if (group.running) {

    const previousOwners = new Map(
      (group.lampIds || []).map(index => [index, getPartyOwner(index)])
    );
    group.running = false;
    partyGroupBeats.delete(group.id);
    ambientColorSteps.delete(group.id);

    (group.lampIds || []).forEach(lampIndex => {
      ambientTransitions.delete(transitionKey(group, lampIndex));
      reconcilePartyOwner(lampIndex, previousOwners.get(lampIndex));
    });
    enforcePartyMinimum();

  } else {

    try {

      await startPartyMicrophone();

    } catch (error) {

      console.error(error);
      setMicStatus(false, "Audio-ingang niet beschikbaar");
      alert(
        "Audio-ingang openen mislukt. Controleer de microfoontoegang en de gekozen ingang in Instellingen."
      );
      return;

    }

    const previousOwners = new Map(
      (group.lampIds || []).map(index => [index, getPartyOwner(index)])
    );
    (group.lampIds || []).forEach(
      lampIndex => {
        rememberPartyLamp(lampIndex);
      }
    );

    group.running = true;
    (group.lampIds || []).forEach(lampIndex => {
      reconcilePartyOwner(lampIndex, previousOwners.get(lampIndex));
    });
    enforcePartyMinimum();

  }

  saveState();
  renderPartyGroups();
  renderLampVisuals();

}


function renderPartyGroups() {

  if (!partyGroupsElement) {
    return;
  }

  partyGroupsElement.innerHTML =
    "";

  state.partyGroups.forEach(group => {

    const card =
      document.createElement("div");

    card.className =
      "party-group";
    card.dataset.groupId = group.id;

    card.classList.toggle(
      "running",
      Boolean(group.running)
    );

    const head =
      document.createElement("div");

    head.className =
      "party-group-head";

    const identity = document.createElement("div");
    identity.className = "party-group-identity";
    const groupName = document.createElement("input");
    groupName.className = "party-group-name-input";
    groupName.type = "text";
    groupName.maxLength = 40;
    groupName.value = group.name;
    groupName.setAttribute("aria-label", "Groepsnaam");
    groupName.addEventListener("change", () => {
      const name = groupName.value.trim();
      if (!name) {
        groupName.value = group.name;
        return;
      }
      group.name = name;
      saveState();
    });
    const groupType = document.createElement("select");
    groupType.className = "party-group-type-select";
    groupType.setAttribute("aria-label", "Groepstype");
    [
      ["blinder", "Blinder"],
      ["ambient", "Ambient"]
    ].forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      groupType.appendChild(option);
    });
    groupType.value = group.type;
    groupType.disabled = Boolean(group.running);
    groupType.addEventListener("change", () => {
      group.type = groupType.value;
      saveState();
      renderPartyGroups();
    });
    identity.append(groupName, groupType);
    head.appendChild(identity);

    const startButton =
      document.createElement("button");

    startButton.type =
      "button";

    startButton.className =
      group.running
        ? "btn btn-danger"
        : "btn btn-primary";

    startButton.textContent =
      group.running
        ? "Stop"
        : "Start";

    startButton.addEventListener(
      "click",
      () =>
        togglePartyGroup(
          group.id
        )
    );

    head.appendChild(
      startButton
    );

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger";
    deleteButton.textContent = "×";
    deleteButton.title = "Groep verwijderen";
    deleteButton.setAttribute("aria-label", `Groep ${group.name} verwijderen`);
    deleteButton.addEventListener("click", async () => {
      if (!confirm(`Groep "${group.name}" verwijderen?`)) return;
      if (group.running) await togglePartyGroup(group.id);
      state.partyGroups = state.partyGroups.filter(item => item.id !== group.id);
      if (!saveState()) {
        alert("De groep is verwijderd, maar de configuratie kon niet worden opgeslagen.");
      }
      renderPartyGroups();
    });
    head.appendChild(deleteButton);

    card.appendChild(
      head
    );

    const schemeField =
      document.createElement("div");

    schemeField.className =
      "field";

    schemeField.innerHTML =
      '<label>Kleurenschema</label>';

    const schemeSelect =
      document.createElement("select");

    getAllColorSchemes().forEach(
      ({ id: scheme, name }) => {

        const option =
          document.createElement("option");

        option.value =
          scheme;

        option.textContent = name;

        option.selected =
          group.scheme === scheme;

        schemeSelect.appendChild(
          option
        );

      }
    );

    schemeSelect.addEventListener(
      "change",
      () => {

        group.scheme =
          schemeSelect.value;

        updateSchemePreview();
        saveState();

      }
    );

    schemeField.appendChild(
      schemeSelect
    );

    const schemePreview =
      document.createElement("div");
    schemePreview.className = "party-scheme-preview";
    schemePreview.setAttribute("role", "img");

    function updateSchemePreview() {
      const colors = getPartyScheme(group);
      schemePreview.replaceChildren();
      schemePreview.setAttribute("aria-label", `Kleuren: ${colors.join(", ")}`);
      colors.forEach(color => {
        const swatch = document.createElement("span");
        swatch.className = "scheme-swatch";
        swatch.style.backgroundColor = color;
        schemePreview.appendChild(swatch);
      });
    }

    updateSchemePreview();
    schemeField.appendChild(schemePreview);

    card.appendChild(
      schemeField
    );

    const lampList =
      document.createElement("div");

    lampList.className =
      "party-lamps";

    state.pars.forEach((par, lampIndex) => {

      const label =
        document.createElement("label");

      label.className =
        "party-lamp-check";

      const selected =
        (group.lampIds || [])
          .includes(lampIndex);

      label.classList.toggle(
        "selected",
        selected
      );

      const checkbox =
        document.createElement("input");

      checkbox.type =
        "checkbox";

      checkbox.checked =
        selected;

      checkbox.addEventListener(
        "change",
        () => {

          const previousOwner = getPartyOwner(lampIndex);
          const lampIds =
            new Set(
              group.lampIds ||
              []
            );

          if (checkbox.checked) {
            if (group.running) {
              rememberPartyLamp(lampIndex);
            }
            lampIds.add(lampIndex);
          } else {
            lampIds.delete(lampIndex);
          }

          group.lampIds =
            Array.from(lampIds)
              .sort(
                (a, b) => a - b
              );

          if (group.running) {
            reconcilePartyOwner(lampIndex, previousOwner);
            enforcePartyMinimum();
            renderLampVisuals();
          }

          label.classList.toggle(
            "selected",
            checkbox.checked
          );

          saveState();

        }
      );

      label.appendChild(
        checkbox
      );

      label.append(
        `PAR ${lampIndex + 1}`
      );

      lampList.appendChild(
        label
      );

    });

    card.appendChild(
      lampList
    );

    const brightness = document.createElement("div");
    brightness.className = "party-brightness";
    const minLabel = document.createElement("label");
    minLabel.textContent = "Min. helderheid (%)";
    const minInput = document.createElement("input");
    minInput.type = "number";
    minInput.min = "1";
    minInput.max = String(getGroupMaxBrightness(group));
    minInput.step = "1";
    minInput.required = true;
    minInput.value = String(getGroupMinBrightness(group));
    minLabel.appendChild(minInput);
    const maxLabel = document.createElement("label");
    maxLabel.textContent = "Max. helderheid (%)";
    const maxInput = document.createElement("input");
    maxInput.type = "number";
    maxInput.min = String(getGroupMinBrightness(group));
    maxInput.max = "100";
    maxInput.step = "1";
    maxInput.required = true;
    maxInput.value = String(getGroupMaxBrightness(group));
    maxLabel.appendChild(maxInput);

    minInput.addEventListener("change", () => {
      const previousMinimum = getGroupMinBrightness(group);
      if (!minInput.reportValidity()) {
        minInput.value = String(previousMinimum);
        return;
      }
      group.minBrightness = Number(minInput.value);
      maxInput.min = minInput.value;
      if (enforcePartyMinimum(previousMinimum, group)) {
        renderLampVisuals();
      }
      saveState();
    });

    maxInput.addEventListener("change", () => {
      if (!maxInput.reportValidity()) {
        maxInput.value = String(getGroupMaxBrightness(group));
        return;
      }
      group.maxBrightness = Number(maxInput.value);
      minInput.max = maxInput.value;
      if (enforcePartyMinimum()) {
        renderLampVisuals();
      }
      saveState();
    });
    brightness.append(minLabel, maxLabel);
    card.appendChild(brightness);

    const sensitivity =
      document.createElement("div");

    sensitivity.className =
      "party-sensitivity";

    sensitivity.innerHTML =
      "<span>Gevoeligheid</span>";

    const sensitivitySlider =
      document.createElement("input");

    sensitivitySlider.type =
      "range";

    sensitivitySlider.min =
      "20";

    sensitivitySlider.max =
      "90";

    sensitivitySlider.value =
      String(
        group.sensitivity
      );

    sensitivitySlider.addEventListener(
      "input",
      () => {

        group.sensitivity =
          Number(
            sensitivitySlider.value
          );

        saveState();

      }
    );

    sensitivity.appendChild(
      sensitivitySlider
    );

    card.appendChild(
      sensitivity
    );

    const speedLabel = document.createElement("label");
    speedLabel.className = "party-sensitivity";
    const speedText = document.createElement("span");
    speedText.textContent = "Max. snelheid";
    const speedSlider = document.createElement("input");
    speedSlider.type = "range";
    speedSlider.min = "30";
    speedSlider.max = "540";
    speedSlider.step = "10";
    speedSlider.value = String(getPartyMaxBpm(group));
    const speedValue = document.createElement("output");
    speedValue.className = "party-speed-value";
    speedValue.textContent = `${speedSlider.value} BPM`;
    speedSlider.addEventListener("input", () => {
      group.maxBpm = Number(speedSlider.value);
      speedValue.textContent = `${speedSlider.value} BPM`;
      saveState();
    });
    speedLabel.append(speedText, speedSlider, speedValue);
    card.appendChild(speedLabel);

    partyGroupsElement.appendChild(
      card
    );

  });

}

document.getElementById("newPartyGroupBtn").addEventListener("click", () => {
  const group = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: `Groep ${state.partyGroups.length + 1}`,
    type: "ambient",
    lampIds: [],
    scheme: "showFlow",
    sensitivity: 55,
    running: false
  };
  state.partyGroups.push(group);
  if (!saveState()) {
    state.partyGroups.pop();
    alert("De groep kon niet worden opgeslagen.");
    return;
  }
  renderPartyGroups();
  partyGroupsElement.querySelector(`[data-group-id="${group.id}"] .party-group-name-input`)?.focus();
});


