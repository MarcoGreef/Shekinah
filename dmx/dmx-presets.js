function constrainPresetTiles() {
  stage.querySelectorAll(".preset-card").forEach(tile => {
    const preset = state.presets.find(item => item.id === tile.dataset.presetId);
    if (preset) {
      tile.style.left = `${clamp(preset.x, 0, Math.max(0, stage.clientWidth - tile.offsetWidth))}px`;
    }
  });
}

function fitStageToFixtures() {
  const viewport = stage.parentElement;
  const scrollLeft = viewport?.scrollLeft || 0;
  stage.style.minWidth = "";
  stage.style.minHeight = "";
  const fixtures = Array.from(stage.querySelectorAll(".fixture"));
  const right = fixtures.reduce((max, tile) => Math.max(max, tile.offsetLeft + tile.offsetWidth + 12), 0);
  const bottom = fixtures.reduce((max, tile) => Math.max(max, tile.offsetTop + tile.offsetHeight + 12), 0);
  if (right > stage.clientWidth) stage.style.minWidth = `${right + 2}px`;
  if (bottom > stage.clientHeight) stage.style.minHeight = `${bottom + 2}px`;
  if (viewport) viewport.scrollLeft = scrollLeft;
}

window.addEventListener("resize", () => {
  fitStageToFixtures();
  constrainPresetTiles();
});

function expandStageForPresets() {
  const bottom = Array.from(stage.querySelectorAll(".preset-card"))
    .reduce((max, tile) => Math.max(max, tile.offsetTop + tile.offsetHeight + 12), 0);
  if (bottom > stage.clientHeight) {
    stage.style.minHeight = `${bottom + 2}px`;
  }
}

function createPresetTile(preset) {
  const tile = document.createElement("div");
  tile.className = "fixture preset-card";
  tile.dataset.presetId = preset.id;
  tile.style.left = `${preset.x}px`;
  tile.style.top = `${preset.y}px`;

  const head = document.createElement("div");
  head.className = "fixture-head";
  const label = document.createElement("div");
  label.className = "fixture-name";
  label.textContent = "PRESET";
  head.appendChild(label);

  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "btn btn-primary preset-apply";
  apply.textContent = preset.name;
  apply.title = preset.name;
  apply.addEventListener("click", () => applyPreset(preset));

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn-danger preset-delete";
  remove.title = "Preset verwijderen";
  remove.setAttribute("aria-label", `Preset ${preset.name} verwijderen`);
  remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6"/></svg>';
  remove.addEventListener("click", () => {
    if (!confirm(`Preset "${preset.name}" verwijderen?`)) {
      return;
    }
    state.presets = state.presets.filter(item => item.id !== preset.id);
    if (!saveState()) {
      alert("De preset is verwijderd, maar de configuratie kon niet worden opgeslagen.");
    }
    render();
  });

  const feedback = document.createElement("div");
  feedback.className = "preset-feedback";
  feedback.setAttribute("role", "status");

  head.appendChild(remove);
  tile.append(head, apply, feedback);
  makeDraggable(tile, preset);
  return tile;
}

function applyPreset(preset) {
  let applied = 0;
  let partySkipped = 0;
  let missing = 0;

  preset.pars.forEach(saved => {
    const par = state.pars[saved.index];
    if (!par) {
      missing++;
    } else if (getPartyOwner(saved.index)) {
      partySkipped++;
    } else {
      transitionFixture(par, { color: saved.color, dimmer: saved.dimmer });
      applied++;
    }
  });

  preset.dimmers.forEach(saved => {
    const dimmer = state.dimmers[saved.index];
    if (!dimmer) {
      missing++;
    } else {
      transitionFixture(dimmer, { dimmer: saved.dimmer });
      applied++;
    }
  });

  const saved = saveState();
  render();
  const tile = Array.from(stage.querySelectorAll(".preset-card"))
    .find(element => element.dataset.presetId === preset.id);
  const messages = [`${applied} lamp(en) toegepast`];
  if (partySkipped) messages.push(`${partySkipped} partylamp(en) overgeslagen`);
  if (missing) messages.push(`${missing} lamp(en) ontbreken`);
  if (!saved) messages.push("Opslaan mislukt");
  const feedback = tile.querySelector(".preset-feedback");
  feedback.textContent = messages.join(" · ");
  feedback.tabIndex = 0;
  expandStageForPresets();
}

function findPresetPosition(preset) {
  return findFreeFixturePosition(createPresetTile(preset));
}

function findFreeFixturePosition(tile) {
  tile.style.visibility = "hidden";
  stage.appendChild(tile);
  const width = tile.offsetWidth;
  const height = tile.offsetHeight;
  const occupied = Array.from(stage.querySelectorAll(".fixture"))
    .filter(element => element !== tile)
    .map(element => ({
      left: element.offsetLeft,
      top: element.offsetTop,
      right: element.offsetLeft + element.offsetWidth,
      bottom: element.offsetTop + element.offsetHeight
    }));
  tile.remove();

  const maxX = Math.max(0, stage.clientWidth - width - 12);
  for (let y = 12; y + height + 12 <= stage.clientHeight; y += 30) {
    for (let x = 0; x <= maxX; x += 30) {
      if (occupied.every(rect =>
        x + width + 8 <= rect.left || x >= rect.right + 8 ||
        y + height + 8 <= rect.top || y >= rect.bottom + 8
      )) {
        return { x, y };
      }
    }
  }
  return { x: 0, y: stage.clientHeight + 12 };
}

function openPresetModal() {
  presetNameInput.value = "";
  presetNameInput.setCustomValidity("");
  presetError.textContent = "";
  presetLamps.replaceChildren();

  [["par", state.pars], ["dimmer", state.dimmers]].forEach(([kind, fixtures]) => {
    fixtures.forEach((fixture, index) => {
      const label = document.createElement("label");
      label.className = "preset-lamp";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = true;
      checkbox.dataset.kind = kind;
      checkbox.dataset.index = String(index);
      label.append(checkbox, document.createTextNode(getFixtureName(fixture, kind, index)));
      presetLamps.appendChild(label);
    });
  });

  if (!presetLamps.children.length) {
    presetError.textContent = "Er zijn geen lampen beschikbaar.";
  }
  presetModal.classList.add("open");
  presetNameInput.focus();
}

function closePresetModal() {
  presetModal.classList.remove("open");
  document.getElementById("newPresetBtn").focus();
}

document.getElementById("newPresetBtn").addEventListener("click", openPresetModal);
document.getElementById("closePresetBtn").addEventListener("click", closePresetModal);
document.getElementById("cancelPresetBtn").addEventListener("click", closePresetModal);
presetModal.addEventListener("click", event => {
  if (event.target === presetModal) closePresetModal();
});
presetNameInput.addEventListener("input", () => presetNameInput.setCustomValidity(""));

document.getElementById("savePresetBtn").addEventListener("click", () => {
  const name = presetNameInput.value.trim();
  presetNameInput.setCustomValidity(name ? "" : "Vul een naam in.");
  if (!presetNameInput.reportValidity()) return;

  const selected = Array.from(presetLamps.querySelectorAll("input:checked"));
  if (!selected.length) {
    presetError.textContent = "Selecteer minstens één lamp.";
    return;
  }

  const preset = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    pars: [],
    dimmers: [],
    x: 0,
    y: 0
  };
  selected.forEach(checkbox => {
    const index = Number(checkbox.dataset.index);
    if (checkbox.dataset.kind === "par") {
      const par = state.pars[index];
      preset.pars.push({ index, color: par.color, dimmer: par.dimmer });
    } else {
      preset.dimmers.push({ index, dimmer: state.dimmers[index].dimmer });
    }
  });
  Object.assign(preset, findPresetPosition(preset));
  state.presets.push(preset);
  if (!saveState()) {
    presetError.textContent = "De preset kon niet worden opgeslagen.";
    state.presets.pop();
    return;
  }
  closePresetModal();
  render();
});
