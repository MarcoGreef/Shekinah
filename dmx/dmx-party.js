const PARTY_BEAT_INTERVAL = 30;
const PARTY_AUDIO_INTERVAL = 20;
let partyAudio = null;
let partyDetector = null;
let partyAnalysisTimer = null;
let partyMicrophoneStart = null;
let partyBeatTimer = null;
let partyLastBeatTime = 0;
let beatDotTimer = null;
let nextManualBeat = null;
let partyTempoBusy = false;
const partyGroupBeats = new Map();
const partyOriginals = new Map();
const ambientTransitions = new Map();
const ambientColorSteps = new Map();
const partyEffectProgress = new Map();
const PARTY_EFFECT_BEATS = 8;
const PARTY_GRID_TOLERANCE = 40;
let editingPartyGroupId = null;

function startPartyBeatTimer() {
  if (partyBeatTimer === null) {
    partyBeatTimer = setInterval(runPartyBeatLoop, PARTY_BEAT_INTERVAL);
  }
}

function setPartyTempoBusy(busy) {
  partyTempoBusy = busy;
  document.getElementById("partyTempoSource").disabled = busy;
  document.getElementById("partyManualBpm").disabled = busy;
  partyGroupsElement.querySelectorAll(".party-start-button").forEach(button => {
    button.disabled = busy;
  });
  stage.querySelectorAll(".party-shortcut-start").forEach(button => {
    button.disabled = busy;
  });
  updateAudioDebugButtons();
}

async function stopPartyMicrophone() {
  if (partyAnalysisTimer !== null) {
    clearInterval(partyAnalysisTimer);
    partyAnalysisTimer = null;
  }
  if (partyDetector) partyDetector.reset();
  if (partyAudio) {
    try {
      await partyAudio.stop();
    } catch (error) {
      console.error("Audioverbinding sluiten mislukt:", error);
      alert("De microfoon is gestopt, maar de audioverbinding kon niet volledig worden gesloten.");
    }
  }
  updateAudioDebugButtons();
}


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
  updateAudioDebugButtons();
}


function getPartyDetector() {
  if (!partyDetector) {
    partyDetector = new DMXAudio.BeatDetector();
    partyDetector.onBeat(event => {
      if (state.partyTempoSource !== "detect" || !["kick", "snare"].includes(event.type)) return;
      const now = performance.now();
      if (now - partyLastBeatTime < 110) return;
      if (publishPartyBeat(now, now)) renderLampVisuals();
    });
  }
  return partyDetector;
}

function getPartyAudio() {
  if (!partyAudio) {
    partyAudio = new DMXAudio.AudioInput(status => {
      if (status === "ended") {
        if (partyAnalysisTimer !== null) clearInterval(partyAnalysisTimer);
        partyAnalysisTimer = null;
        if (partyDetector) partyDetector.reset();
        setMicStatus(false, "Microfoon gestopt; herstart de analyse");
        updateAudioDebugButtons();
      } else if (status === "running" && partyAudio.stream) {
        setMicStatus(true, "Microfoon luistert");
      } else if (status === "suspended" || status === "interrupted") {
        setMicStatus(false, "Microfoon onderbroken; herstart de analyse");
      }
    });
  }
  return partyAudio;
}

function attachPartyAnalyzer() {
  const audio = getPartyAudio();
  getPartyDetector().attach(audio.analyser, audio.context.sampleRate);
  if (partyAnalysisTimer === null) {
    partyAnalysisTimer = setInterval(() => {
      if (!partyAudio?.context || partyAudio.context.state !== "running") return;
      const activeGroup = state.partyGroups.find(group => group.running);
      const sensitivity = Math.max(20, Math.min(90,
        (activeGroup ? Number(activeGroup.sensitivity) : 55) + state.partyDetectionSensitivity - 55
      ));
      partyDetector.process(performance.now(), sensitivity, state.partyDetectionThreshold);
    }, PARTY_AUDIO_INTERVAL);
  }
}

async function startPartyMicrophone() {
  if (!partyMicrophoneStart) {
    partyMicrophoneStart = (async () => {
      const audio = getPartyAudio();
      await audio.start(state.audioInputId);
      if (partyAnalysisTimer === null) attachPartyAnalyzer();
      setMicStatus(true, "Microfoon luistert");
      updateAudioDebugButtons();
    })();
  }
  try {
    await partyMicrophoneStart;
  } finally {
    partyMicrophoneStart = null;
  }
}

async function switchPartyAudioInput(deviceId) {
  if (partyMicrophoneStart) await partyMicrophoneStart;
  if (!partyAudio?.context || partyAudio.context.state === "closed" ||
      !partyAudio.stream?.getAudioTracks().some(track => track.readyState === "live")) return;
  partyMicrophoneStart = (async () => {
    await partyAudio.switchDevice(deviceId);
    setMicStatus(true, "Microfoon luistert");
  })();
  try {
    await partyMicrophoneStart;
  } finally {
    partyMicrophoneStart = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && partyAudio?.context?.state === "suspended") {
    partyAudio.context.resume().catch(error => {
      console.error("Microfoon hervatten mislukt:", error);
      setMicStatus(false, "Microfoon onderbroken; herstart de analyse");
    });
  }
});


function getPartyScheme(group) {

  const scheme =
    state.customColorSchemes?.[group.scheme]?.colors ||
    COLOR_SCHEMES[group.scheme] ||
    LEGACY_SCHEMES[group.scheme] ||
    state.customColorSchemes?.djParty?.colors;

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

function removePartyFixture(index) {
  const originals = [...partyOriginals];
  partyOriginals.clear();
  originals.forEach(([oldIndex, original]) => {
    if (oldIndex !== index) partyOriginals.set(oldIndex > index ? oldIndex - 1 : oldIndex, original);
  });
  const transitions = [...ambientTransitions];
  ambientTransitions.clear();
  transitions.forEach(([key, transition]) => {
    const match = /^([\s\S]*):(\d+)$/.exec(key);
    if (!match) {
      ambientTransitions.set(key, transition);
      return;
    }
    const oldIndex = Number(match[2]);
    if (oldIndex !== index) {
      ambientTransitions.set(`${match[1]}:${oldIndex > index ? oldIndex - 1 : oldIndex}`, transition);
    }
  });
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

function getPartyBeatInterval(group) {
  const interval = 60000 / getPartyMaxBpm(group);
  return group.type === "ambient" && group.effects?.length
    ? Math.max(1000, interval)
    : interval;
}


function triggerPartyGroupBeat(group, now, beatTime = now) {

  const previous = partyGroupBeats.get(group.id);
  const minimumInterval = getPartyBeatInterval(group);
  const elapsed = previous ? beatTime - (previous.beatTime ?? previous.time) : minimumInterval;
  if (previous && elapsed + 0.000001 < minimumInterval) {
    if (state.partyTempoSource !== "manual" && minimumInterval - elapsed <= PARTY_BEAT_INTERVAL) {
      previous.pending = true;
    }
    return false;
  }

  const count = previous ? previous.count + 1 : 1;
  partyGroupBeats.set(group.id, { time: now, beatTime, count });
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

function partyAxisGroups(lampIds, axis) {
  const otherAxis = axis === "x" ? "y" : "x";
  const sorted = lampIds.filter(index => state.pars[index]).slice().sort((a, b) =>
    state.pars[a][axis] - state.pars[b][axis] ||
    state.pars[a][otherAxis] - state.pars[b][otherAxis] || a - b
  );
  const groups = [];
  sorted.forEach(index => {
    const coordinate = Number(state.pars[index][axis]) || 0;
    const last = groups[groups.length - 1];
    if (!last || coordinate - last.coordinate > PARTY_GRID_TOLERANCE) {
      groups.push({ coordinate, lamps: [index] });
    } else {
      last.lamps.push(index);
    }
  });
  return groups.map(group => group.lamps.sort((a, b) =>
    state.pars[a][otherAxis] - state.pars[b][otherAxis] || a - b
  ));
}

function partyBouncePosition(step, length) {
  if (length <= 1) return 0;
  const cycle = 2 * (length - 1);
  const position = step % cycle;
  return position < length ? position : cycle - position;
}

function nextPartyEffect(group) {
  const enabled = (group.effects || []).filter(effect => Object.hasOwn(PARTY_EFFECTS, effect));
  if (!enabled.length) {
    partyEffectProgress.delete(group.id);
    return null;
  }
  let progress = partyEffectProgress.get(group.id);
  if (!progress) {
    progress = { effect: null, beats: 0, steps: {} };
    partyEffectProgress.set(group.id, progress);
  }
  if (!enabled.includes(progress.effect) || progress.beats >= PARTY_EFFECT_BEATS) {
    const alternatives = enabled.filter(effect => effect !== progress?.effect);
    const choices = alternatives.length ? alternatives : enabled;
    progress.effect = choices[Math.floor(Math.random() * choices.length)];
    progress.beats = 0;
  }
  const step = progress.steps[progress.effect] || 0;
  progress.steps[progress.effect] = step + 1;
  progress.beats++;
  return { effect: progress.effect, step };
}

function applyPartyMovement(group, now, beatInterval, movement) {
  const lampIds = [...new Set(group.lampIds || [])].filter(index =>
    state.pars[index] && getPartyOwner(index) === group
  );
  if (!lampIds.length) return;

  const rows = partyAxisGroups(lampIds, "y");
  const ordered = rows.flatMap((row, index) => index % 2 ? row.slice().reverse() : row);
  const { effect, step } = movement;
  const levels = new Map();
  const activate = (index, level = 1) => levels.set(index, level);

  if (effect === "groupFlash") {
    lampIds.forEach(index => activate(index, group.type === "ambient" && step % 2 ? 0 : 1));
  } else if (effect === "randomFlash") {
    lampIds.forEach(index => { if (Math.random() < 0.5) activate(index); });
    if (!levels.size) activate(lampIds[Math.floor(Math.random() * lampIds.length)]);
  } else if (effect === "alternatingFlash") {
    ordered.forEach((index, position) => {
      if (position % 2 === step % 2) activate(index);
    });
  } else if (effect === "pingpongWave") {
    activate(ordered[partyBouncePosition(step, ordered.length)]);
  } else if (effect === "knightRider") {
    const head = partyBouncePosition(step, ordered.length);
    activate(ordered[head]);
    if (step > 0) activate(ordered[partyBouncePosition(step - 1, ordered.length)], 0.5);
    if (step > 1) {
      const tail = ordered[partyBouncePosition(step - 2, ordered.length)];
      if (!levels.has(tail)) activate(tail, 0.25);
    }
  } else {
    const bands = partyAxisGroups(lampIds, effect === "horizontalChaser" ? "x" : "y");
    bands[step % bands.length].forEach(index => activate(index));
  }

  const colors = getPartyScheme(group);
  const minimum = getGroupMinBrightness(group);
  const maximum = getGroupMaxBrightness(group);
  let sharedColor;
  if (effect === "groupFlash" && group.type === "ambient") {
    advanceAmbientTransition(group, ordered[0], now);
    sharedColor = state.pars[ordered[0]].color;
  }
  ordered.forEach((index, position) => {
    const par = state.pars[index];
    const level = levels.get(index) || 0;
    const colorStep = effect === "groupFlash" && group.type === "ambient" ? Math.floor(step / 2) : step;
    const color = colors[(colorStep + (effect === "groupFlash" ? 0 : position)) % colors.length];
    const dimmer = Math.round(minimum + (maximum - minimum) * level);
    if (group.type === "ambient") {
      advanceAmbientTransition(group, index, now);
      if (sharedColor !== undefined) par.color = sharedColor;
      ambientTransitions.set(transitionKey(group, index), {
        start: now,
        duration: Math.max(800, Math.min(1600, beatInterval * 0.8)),
        fromColor: /^#[0-9a-f]{6}$/i.test(par.color) ? par.color : color,
        toColor: color,
        fromDimmer: par.dimmer,
        toDimmer: dimmer
      });
      delete par._partyFlashUntil;
    } else {
      ambientTransitions.delete(transitionKey(group, index));
      par.color = color;
      par.dimmer = dimmer;
      if (level) {
        par._partyFlashUntil = now + Math.min(110, Math.max(45, beatInterval * 0.25));
      } else {
        delete par._partyFlashUntil;
      }
    }
  });
}

function applyPartyBeat(group, now, beatCount, beatInterval) {

  const movement = nextPartyEffect(group);
  if (movement) {
    applyPartyMovement(group, now, beatInterval, movement);
    return;
  }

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

  const now = performance.now();
  let beatTime = now;
  let isBeat = false;
  if (state.partyTempoSource === "manual") {
    const interval = 60000 / state.partyManualBpm;
    if (nextManualBeat === null) nextManualBeat = now;
    if (now >= nextManualBeat) {
      isBeat = true;
      // Houd de geplande tel aan zodat timervertraging niet steeds beats laat vervallen.
      beatTime = nextManualBeat + Math.floor((now - nextManualBeat) / interval) * interval;
      nextManualBeat = beatTime + interval;
    }
  }

  let visualChanged = isBeat ? publishPartyBeat(now, beatTime) : false;

  state.partyGroups
    .filter(group => group.running && partyGroupBeats.get(group.id)?.pending)
    .forEach(group => {
      const previous = partyGroupBeats.get(group.id);
      if (now - previous.time >= getPartyBeatInterval(group)) {
        visualChanged = triggerPartyGroupBeat(group, now) || visualChanged;
      }
    });

  visualChanged = decayPartyEffects(now) || visualChanged;
  visualChanged = enforcePartyMinimum() || visualChanged;
  if (visualChanged) renderLampVisuals();

}

function publishPartyBeat(now, beatTime) {
  partyLastBeatTime = now;
  beatDot.classList.add("active");
  clearTimeout(beatDotTimer);
  beatDotTimer = setTimeout(() => {
    beatDot.classList.remove("active");
  }, 90);
  let changed = false;
  state.partyGroups.filter(group => group.running).forEach(group => {
    changed = triggerPartyGroupBeat(group, now, beatTime) || changed;
  });
  return changed;
}


function renderLampVisuals() {

  state.pars.forEach((par, index) => {

    const visualPar = getTransitionFixture(par);
    const lamp =
      stage.querySelector(
        `[data-par-index="${index}"] .lamp`
      );

    if (lamp) {
      lamp.style.setProperty(
        "--lamp-color",
        visualPar.color
      );
      updateLampVisual(
        lamp,
        visualPar
      );
      const fixture = lamp.closest(".fixture");
      const slider = fixture.querySelector('.fixture-dimmer input[type="range"]');
      const value = fixture.querySelector(".fixture-dimmer-value");
      slider.value = visualPar.dimmer;
      value.textContent = `${visualPar.dimmer}%`;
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

  cancelFixtureTransitions(par);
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

  if (partyTempoBusy) return;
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
    partyEffectProgress.delete(group.id);
    ambientColorSteps.delete(group.id);

    (group.lampIds || []).forEach(lampIndex => {
      ambientTransitions.delete(transitionKey(group, lampIndex));
      reconcilePartyOwner(lampIndex, previousOwners.get(lampIndex));
    });
    enforcePartyMinimum();

    if (state.partyTempoSource === "manual" && !state.partyGroups.some(item => item.running)) {
      clearInterval(partyBeatTimer);
      partyBeatTimer = null;
      nextManualBeat = null;
    }

  } else {

    setPartyTempoBusy(true);
    try {

      if (state.partyTempoSource !== "manual") {
        await startPartyMicrophone();
      }

    } catch (error) {

      console.error(error);
      await stopPartyMicrophone();
      setMicStatus(false, "Audio-ingang niet beschikbaar");
      alert(
        "Audio-ingang openen mislukt. Controleer de microfoontoegang en de gekozen ingang in Instellingen."
      );
      return;

    } finally {
      setPartyTempoBusy(false);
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
    startPartyBeatTimer();

  }

  saveState();
  renderPartyGroups();
  renderLampVisuals();

}

function initializePartyTempoControls() {
  const sourceSelect = document.getElementById("partyTempoSource");
  const bpmInput = document.getElementById("partyManualBpm");
  const bpmLabel = document.getElementById("partyManualBpmLabel");

  function showTempo() {
    sourceSelect.value = state.partyTempoSource;
    bpmInput.value = String(state.partyManualBpm);
    bpmLabel.hidden = state.partyTempoSource !== "manual";
    if (state.partyTempoSource === "manual") setMicStatus(false, "Handmatig tempo");
  }

  showTempo();
  sourceSelect.addEventListener("change", async () => {
    if (partyTempoBusy) return;
    const previous = state.partyTempoSource;
    const next = sourceSelect.value;
    const hasRunningGroups = state.partyGroups.some(group => group.running);
    setPartyTempoBusy(true);
    try {
      if (next === "detect" && hasRunningGroups) {
        try {
          await startPartyMicrophone();
        } catch (error) {
          console.error("Beatdetectie starten mislukt:", error);
          await stopPartyMicrophone();
          setMicStatus(false, "Handmatig tempo");
          alert("Beatdetectie starten mislukt. Controleer de microfoontoegang en de gekozen audio-ingang.");
          showTempo();
          return;
        }
      }

      state.partyTempoSource = next;
      if (!saveState()) {
        state.partyTempoSource = previous;
        if (next === "detect" && hasRunningGroups) await stopPartyMicrophone();
        alert("De tempobron kon niet worden opgeslagen.");
        showTempo();
        return;
      }

      nextManualBeat = null;
      partyLastBeatTime = 0;
      partyGroupBeats.forEach(beat => { delete beat.pending; });
      if (next === "manual") {
        await stopPartyMicrophone();
        setMicStatus(false, "Handmatig tempo");
        if (!hasRunningGroups && partyBeatTimer !== null) {
          clearInterval(partyBeatTimer);
          partyBeatTimer = null;
        }
      } else if (!hasRunningGroups) {
        setMicStatus(false, "Microfoon niet actief");
      }
      if (hasRunningGroups) startPartyBeatTimer();
      showTempo();
    } finally {
      setPartyTempoBusy(false);
    }
  });

  bpmInput.addEventListener("change", () => {
    if (!bpmInput.reportValidity()) {
      bpmInput.value = String(state.partyManualBpm);
      return;
    }
    const previous = state.partyManualBpm;
    state.partyManualBpm = Number(bpmInput.value);
    if (!saveState()) {
      state.partyManualBpm = previous;
      bpmInput.value = String(previous);
      alert("Het handmatige BPM kon niet worden opgeslagen.");
      return;
    }
    nextManualBeat = null;
    partyGroupBeats.forEach(beat => { delete beat.pending; });
  });
}

function updateAudioDebugButtons() {
  const start = document.getElementById("startAudioDebugBtn");
  const stop = document.getElementById("stopAudioDebugBtn");
  const status = document.getElementById("audioDebugStatus");
  if (!start || !stop || !status) return;
  const live = Boolean(partyAudio?.stream?.getAudioTracks().some(track => track.readyState === "live"));
  start.disabled = partyTempoBusy || (live && partyAudio.context?.state === "running");
  stop.disabled = partyTempoBusy || !live;
  document.getElementById("audioDebugInput").disabled = partyTempoBusy;
  document.getElementById("refreshAudioDebugInputs").disabled = partyTempoBusy;
  status.textContent = document.getElementById("micStatusText")?.textContent || "Microfoon niet actief";
}

function initializeAudioDebug() {
  const modal = document.getElementById("audioDebugModal");
  const bandContainer = document.getElementById("audioBands");
  const detector = getPartyDetector();
  const bandElements = DMXAudio.BANDS.map(band => {
    const row = document.createElement("div");
    row.className = "audio-band";
    const label = document.createElement("span");
    label.textContent = `${band.label} (${band.low}–${band.high} Hz)`;
    const meter = document.createElement("progress");
    meter.max = 1;
    meter.value = 0;
    meter.setAttribute("aria-label", `Energie ${band.label}`);
    const value = document.createElement("span");
    const indicator = document.createElement("span");
    indicator.className = "audio-band-beat";
    indicator.setAttribute("aria-hidden", "true");
    row.append(label, meter, value, indicator);
    bandContainer.appendChild(row);
    return { meter, value, indicator };
  });
  const visualizer = new DMXAudio.AudioVisualizer(
    detector,
    document.getElementById("audioSpectrum"),
    bandElements,
    {
      bpm: document.getElementById("audioBpm"),
      confidence: document.getElementById("audioBpmConfidence"),
      energy: document.getElementById("audioEnergy"),
      beatConfidence: document.getElementById("audioBeatConfidence"),
      lastBeat: document.getElementById("audioLastBeat")
    }
  );
  const sensitivity = document.getElementById("audioSensitivity");
  const debugInput = document.getElementById("audioDebugInput");
  const debugInputStatus = document.getElementById("audioDebugInputStatus");
  const threshold = document.getElementById("audioThreshold");
  const sensitivityValue = document.getElementById("audioSensitivityValue");
  const thresholdValue = document.getElementById("audioThresholdValue");
  sensitivity.value = String(state.partyDetectionSensitivity);
  threshold.value = String(state.partyDetectionThreshold);
  sensitivityValue.textContent = sensitivity.value;
  thresholdValue.textContent = `${threshold.value}×`;

  function bindSlider(input, output, key, suffix) {
    input.addEventListener("input", () => {
      const previous = state[key];
      state[key] = Number(input.value);
      if (!saveState()) {
        state[key] = previous;
        input.value = String(previous);
        alert("De detectie-instelling kon niet worden opgeslagen.");
      }
      output.textContent = `${input.value}${suffix}`;
    });
  }
  bindSlider(sensitivity, sensitivityValue, "partyDetectionSensitivity", "");
  bindSlider(threshold, thresholdValue, "partyDetectionThreshold", "×");

  function closeDebug() {
    modal.classList.remove("open");
    visualizer.stop();
    document.getElementById("openAudioDebugBtn").focus();
  }
  document.getElementById("openAudioDebugBtn").addEventListener("click", () => {
    updateAudioDebugButtons();
    showAudioInputs([], state.audioInputId, debugInput);
    debugInputStatus.textContent = "Audio-ingangen ophalen...";
    loadAudioInputs(debugInput, debugInputStatus);
    modal.classList.add("open");
    visualizer.start();
    document.getElementById("closeAudioDebugBtn").focus();
  });
  document.getElementById("closeAudioDebugBtn").addEventListener("click", closeDebug);
  modal.addEventListener("click", event => {
    if (event.target === modal) closeDebug();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal.classList.contains("open")) closeDebug();
  });
  document.getElementById("startAudioDebugBtn").addEventListener("click", async () => {
    if (partyTempoBusy) return;
    setPartyTempoBusy(true);
    try {
      await startPartyMicrophone();
      await loadAudioInputs(debugInput, debugInputStatus);
    } catch (error) {
      console.error("Audioanalyse starten mislukt:", error);
      await stopPartyMicrophone();
      setMicStatus(false, "Audio-ingang niet beschikbaar");
      alert("Audioanalyse starten mislukt. Controleer de microfoontoegang en de gekozen audio-ingang.");
    } finally {
      setPartyTempoBusy(false);
    }
  });
  const refreshInputs = document.getElementById("refreshAudioDebugInputs");
  refreshInputs.addEventListener("click", async () => {
    if (partyTempoBusy) return;
    setPartyTempoBusy(true);
    try {
      await refreshAudioInputList(debugInput, debugInputStatus, refreshInputs);
    } finally {
      setPartyTempoBusy(false);
    }
  });
  debugInput.addEventListener("change", async () => {
    if (partyTempoBusy) return;
    const previous = state.audioInputId;
    const next = debugInput.value;
    if (previous === next) return;
    setPartyTempoBusy(true);
    try {
      state.audioInputId = next;
      if (!saveState()) {
        state.audioInputId = previous;
        selectAudioInput(debugInput, previous);
        debugInputStatus.textContent = "De audio-ingang kon niet worden opgeslagen.";
        return;
      }
      try {
        await switchPartyAudioInput(next);
      } catch (error) {
        console.error("Audio-ingang wijzigen mislukt:", error);
        state.audioInputId = previous;
        selectAudioInput(debugInput, previous);
        debugInputStatus.textContent = saveState()
          ? "Audio-ingang wijzigen mislukt; de vorige ingang blijft geselecteerd."
          : "Audio-ingang wijzigen mislukt en de vorige keuze kon niet worden opgeslagen.";
        return;
      }
      debugInputStatus.textContent = "Audio-ingang opgeslagen.";
    } finally {
      setPartyTempoBusy(false);
    }
  });
  document.getElementById("stopAudioDebugBtn").addEventListener("click", async () => {
    if (partyTempoBusy) return;
    if (state.partyTempoSource === "detect" && state.partyGroups.some(group => group.running) &&
        !confirm("Actieve partygroepen ontvangen geen beats meer totdat de microfoon opnieuw wordt gestart. Stoppen?")) return;
    setPartyTempoBusy(true);
    try {
      await stopPartyMicrophone();
      setMicStatus(false, state.partyTempoSource === "manual" ? "Handmatig tempo" : "Microfoon niet actief");
    } finally {
      setPartyTempoBusy(false);
    }
  });

  window.partyBeatDetection = {
    onBeat: listener => detector.onBeat(listener),
    getState: () => ({
      bpm: detector.bpm,
      bpmConfidence: detector.bpmConfidence,
      overallEnergy: detector.overallEnergy,
      bands: detector.bands.map(band => ({ ...band })),
      beatConfidence: detector.beatConfidence,
      lastBeatTimestamp: detector.lastBeatTimestamp,
      nextBeatTimestamp: detector.nextBeatTimestamp
    })
  };
}


function createPartyShortcut(group) {
  const tile = document.createElement("div");
  tile.className = "fixture party-shortcut";
  tile.dataset.groupId = group.id;
  tile.style.left = `${group.stageShortcut.x}px`;
  tile.style.top = `${group.stageShortcut.y}px`;
  const head = document.createElement("div");
  head.className = "party-shortcut-head";
  const name = document.createElement("span");
  name.className = "party-shortcut-name";
  name.textContent = group.name;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "party-shortcut-remove";
  remove.textContent = "×";
  remove.title = "Van lichtplan verwijderen";
  remove.setAttribute("aria-label", `${group.name} van lichtplan verwijderen`);
  remove.addEventListener("click", () => {
    const previous = group.stageShortcut;
    delete group.stageShortcut;
    if (!saveState()) {
      group.stageShortcut = previous;
      alert("De snelkoppeling kon niet worden verwijderd.");
      return;
    }
    render();
    renderPartyGroups();
  });
  head.append(name, remove);
  const start = document.createElement("button");
  start.type = "button";
  start.className = `btn ${group.running ? "btn-danger" : "btn-primary"} party-shortcut-start`;
  start.textContent = group.running ? "Stop" : "Start";
  start.disabled = partyTempoBusy;
  start.setAttribute("aria-label", `${group.name} ${group.running ? "stoppen" : "starten"}`);
  start.addEventListener("click", () => togglePartyGroup(group.id));
  tile.append(head, start);
  makeDraggable(tile, group.stageShortcut);
  return tile;
}

function updatePartyShortcuts() {
  stage.querySelectorAll(".party-shortcut").forEach(tile => {
    const group = state.partyGroups.find(item => item.id === tile.dataset.groupId);
    if (!group || !group.stageShortcut) return;
    const start = tile.querySelector(".party-shortcut-start");
    tile.querySelector(".party-shortcut-name").textContent = group.name;
    tile.querySelector(".party-shortcut-remove").setAttribute("aria-label", `${group.name} van lichtplan verwijderen`);
    start.textContent = group.running ? "Stop" : "Start";
    start.setAttribute("aria-label", `${group.name} ${group.running ? "stoppen" : "starten"}`);
    start.classList.toggle("btn-danger", Boolean(group.running));
    start.classList.toggle("btn-primary", !group.running);
    start.disabled = partyTempoBusy;
  });
}

function renderPartyGroups() {

  if (!partyGroupsElement) {
    return;
  }

  partyGroupsElement.innerHTML =
    "";
  updatePartyShortcuts();
  const settingsContent = document.getElementById("partyGroupSettingsContent");
  settingsContent.replaceChildren();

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
    const summary = document.createElement("div");
    summary.className = "party-group-name";
    summary.textContent = group.name;
    const details = document.createElement("span");
    details.className = "party-group-type";
    details.textContent = `${group.type === "blinder" ? "Blinder" : "Ambient"} · ${(group.lampIds || []).length} lampen`;
    identity.append(summary, details);
    head.appendChild(identity);

    const settings = document.createElement("div");
    const nameField = document.createElement("div");
    nameField.className = "field";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Groepsnaam";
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
      summary.textContent = name;
      settingsButton.setAttribute("aria-label", `Instellingen voor ${name}`);
      speedSlider.setAttribute("aria-label", `Maximale snelheid voor ${name}`);
      deleteButton.setAttribute("aria-label", `Groep ${name} verwijderen`);
      addShortcut.setAttribute("aria-label", `${name} aan lichtplan toevoegen`);
      updatePartyShortcuts();
      document.getElementById("partyGroupSettingsTitle").textContent = `Instellingen: ${name}`;
      saveState();
    });
    nameLabel.appendChild(groupName);
    nameField.appendChild(nameLabel);
    settings.appendChild(nameField);
    const typeField = document.createElement("div");
    typeField.className = "field";
    const typeLabel = document.createElement("label");
    typeLabel.textContent = "Groepstype";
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
    typeLabel.appendChild(groupType);
    typeField.appendChild(typeLabel);
    settings.appendChild(typeField);

    const startButton =
      document.createElement("button");

    startButton.type =
      "button";

    startButton.className =
      group.running
        ? "btn btn-danger party-start-button"
        : "btn btn-primary party-start-button";
    startButton.disabled = partyTempoBusy;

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

    const addShortcut = document.createElement("button");
    addShortcut.type = "button";
    addShortcut.className = "btn party-add-shortcut";
    addShortcut.textContent = "+";
    addShortcut.disabled = Boolean(group.stageShortcut);
    addShortcut.title = group.stageShortcut ? "Staat al op het lichtplan" : "Toevoegen aan lichtplan";
    addShortcut.setAttribute("aria-label", `${group.name} aan lichtplan toevoegen`);
    addShortcut.addEventListener("click", () => {
      group.stageShortcut = { x: 0, y: 0 };
      group.stageShortcut = findFreeFixturePosition(createPartyShortcut(group));
      if (!saveState()) {
        delete group.stageShortcut;
        alert("De snelkoppeling kon niet worden opgeslagen.");
        return;
      }
      render();
      renderPartyGroups();
    });
    head.appendChild(addShortcut);

    const settingsButton = document.createElement("button");
    settingsButton.type = "button";
    settingsButton.className = "btn party-settings-button";
    settingsButton.textContent = "Instellingen";
    settingsButton.setAttribute("aria-label", `Instellingen voor ${group.name}`);
    settingsButton.addEventListener("click", () => openPartyGroupSettings(group.id));
    head.appendChild(settingsButton);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger";
    deleteButton.textContent = "Groep verwijderen";
    deleteButton.title = "Groep verwijderen";
    deleteButton.setAttribute("aria-label", `Groep ${group.name} verwijderen`);
    deleteButton.addEventListener("click", async () => {
      if (!confirm(`Groep "${group.name}" verwijderen?`)) return;
      if (group.running) await togglePartyGroup(group.id);
      state.partyGroups = state.partyGroups.filter(item => item.id !== group.id);
      closePartyGroupSettings();
      if (!saveState()) {
        alert("De groep is verwijderd, maar de configuratie kon niet worden opgeslagen.");
      }
      render();
      renderPartyGroups();
    });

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
    schemeSelect.setAttribute("aria-label", "Kleurenschema");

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

    settings.appendChild(
      schemeField
    );

    const effectsField = document.createElement("div");
    effectsField.className = "party-effects-field";
    const effectsTitle = document.createElement("div");
    effectsTitle.className = "party-effects-title";
    effectsTitle.textContent = "Effecten";
    const effectsHint = document.createElement("div");
    effectsHint.className = "master-subtitle";
    effectsHint.textContent = "Wisselt willekeurig na 8 beats. Blinder flitst snel; Ambient beweegt vloeiend met maximaal 60 BPM. Zonder selectie blijft het standaardgedrag actief.";
    const effectsList = document.createElement("div");
    effectsList.className = "party-effects";
    effectsList.setAttribute("role", "group");
    effectsList.setAttribute("aria-label", "Effecten voor deze groep");
    Object.entries(PARTY_EFFECTS).forEach(([id, name]) => {
      const label = document.createElement("label");
      label.className = "party-lamp-check";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = (group.effects || []).includes(id);
      label.classList.toggle("selected", checkbox.checked);
      checkbox.addEventListener("change", () => {
        const previous = group.effects || [];
        group.effects = checkbox.checked
          ? [...previous, id]
          : previous.filter(effect => effect !== id);
        if (!saveState()) {
          group.effects = previous;
          checkbox.checked = !checkbox.checked;
          alert("De effecten konden niet worden opgeslagen.");
        }
        label.classList.toggle("selected", checkbox.checked);
        ambientLimitHint.hidden = group.type !== "ambient" || !group.effects.length;
      });
      label.append(checkbox, document.createTextNode(name));
      effectsList.appendChild(label);
    });
    effectsField.append(effectsTitle, effectsHint, effectsList);
    settings.appendChild(effectsField);

    const lampsTitle = document.createElement("div");
    lampsTitle.className = "party-effects-title";
    lampsTitle.textContent = "Lampen";
    settings.appendChild(lampsTitle);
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
          details.textContent = `${group.type === "blinder" ? "Blinder" : "Ambient"} · ${group.lampIds.length} lampen`;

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
        getFixtureName(state.pars[lampIndex], "par", lampIndex)
      );

      lampList.appendChild(
        label
      );

    });

    settings.appendChild(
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
    settings.appendChild(brightness);

    const sensitivity =
      document.createElement("label");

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

    settings.appendChild(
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
    speedSlider.setAttribute("aria-label", `Maximale snelheid voor ${group.name}`);
    const speedValue = document.createElement("output");
    speedValue.className = "party-speed-value";
    speedValue.textContent = `${speedSlider.value} BPM`;
    speedSlider.addEventListener("input", () => {
      const previous = getPartyMaxBpm(group);
      group.maxBpm = Number(speedSlider.value);
      if (!saveState()) {
        group.maxBpm = previous;
        speedSlider.value = String(previous);
        alert("De maximale snelheid kon niet worden opgeslagen.");
      }
      speedValue.textContent = `${speedSlider.value} BPM`;
    });
    speedLabel.append(speedText, speedSlider, speedValue);
    card.appendChild(speedLabel);
    const ambientLimitHint = document.createElement("div");
    ambientLimitHint.className = "master-subtitle";
    ambientLimitHint.textContent = "Ambient-effecten gaan maximaal 60 BPM.";
    ambientLimitHint.hidden = group.type !== "ambient" || !(group.effects || []).length;
    card.appendChild(ambientLimitHint);
    settings.appendChild(deleteButton);

    if (editingPartyGroupId === group.id) {
      document.getElementById("partyGroupSettingsTitle").textContent = `Instellingen: ${group.name}`;
      settingsContent.appendChild(settings);
    }

    partyGroupsElement.appendChild(
      card
    );

  });

}

function openPartyGroupSettings(groupId) {
  editingPartyGroupId = groupId;
  renderPartyGroups();
  document.getElementById("partyGroupSettingsModal").classList.add("open");
  document.querySelector("#partyGroupSettingsContent .party-group-name-input")?.focus();
}

function closePartyGroupSettings() {
  document.getElementById("partyGroupSettingsModal").classList.remove("open");
  const groupId = editingPartyGroupId;
  editingPartyGroupId = null;
  if (groupId) {
    const card = Array.from(partyGroupsElement.children).find(item => item.dataset.groupId === groupId);
    card?.querySelector(".party-settings-button")?.focus();
  }
}

document.getElementById("closePartyGroupSettingsBtn").addEventListener("click", closePartyGroupSettings);
document.getElementById("partyGroupSettingsModal").addEventListener("click", event => {
  if (event.target.id === "partyGroupSettingsModal") closePartyGroupSettings();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && editingPartyGroupId) closePartyGroupSettings();
});

document.getElementById("newPartyGroupBtn").addEventListener("click", () => {
  const group = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: `Groep ${state.partyGroups.length + 1}`,
    type: "ambient",
    lampIds: [],
    scheme: "showFlow",
    effects: [],
    sensitivity: 55,
    running: false
  };
  state.partyGroups.push(group);
  if (!saveState()) {
    state.partyGroups.pop();
    alert("De groep kon niet worden opgeslagen.");
    return;
  }
  openPartyGroupSettings(group.id);
});


