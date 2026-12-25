const fixtureTransitions = new Map();
let transitionFrame = null;

function interpolateFixtureTransition(track, now, property) {
  const progress = Math.max(0, Math.min(1, (now - track.start) / track.duration));
  if (property === "dimmer") {
    return Math.round(track.from + (track.to - track.from) * progress);
  }
  const components = [1, 3, 5].map(offset => {
    const from = parseInt(track.from.slice(offset, offset + 2), 16);
    const to = parseInt(track.to.slice(offset, offset + 2), 16);
    return Math.round(from + (to - from) * progress).toString(16).padStart(2, "0");
  });
  return `#${components.join("")}`.toUpperCase();
}

function getTransitionFixture(fixture, now = performance.now()) {
  const tracks = fixtureTransitions.get(fixture);
  if (!tracks) return fixture;
  const output = { ...fixture };
  for (const property of ["color", "dimmer"]) {
    if (tracks[property]) output[property] = interpolateFixtureTransition(tracks[property], now, property);
  }
  return output;
}

function updateFixtureTransitions(now) {
  for (const [fixture, tracks] of fixtureTransitions) {
    for (const property of ["color", "dimmer"]) {
      if (tracks[property] && now - tracks[property].start >= tracks[property].duration) delete tracks[property];
    }
    if (!tracks.color && !tracks.dimmer) fixtureTransitions.delete(fixture);
  }
  renderTransitionVisuals(now);
  transitionFrame = fixtureTransitions.size ? requestAnimationFrame(updateFixtureTransitions) : null;
}

function transitionFixture(fixture, target) {
  const now = performance.now();
  const current = { ...getTransitionFixture(fixture, now) };
  const duration = state.manualTransitionMs;
  const tracks = fixtureTransitions.get(fixture) || {};
  for (const property of ["color", "dimmer"]) {
    if (!Object.hasOwn(target, property)) continue;
    const value = target[property];
    fixture[property] = value;
    if (duration > 0 && current[property] !== value) {
      tracks[property] = { from: current[property], to: value, start: now, duration };
    } else {
      delete tracks[property];
    }
  }
  if (tracks.color || tracks.dimmer) {
    fixtureTransitions.set(fixture, tracks);
    if (transitionFrame === null) transitionFrame = requestAnimationFrame(updateFixtureTransitions);
  } else {
    fixtureTransitions.delete(fixture);
  }
}

function cancelFixtureTransitions(fixture, properties = ["color", "dimmer"]) {
  const tracks = fixtureTransitions.get(fixture);
  if (!tracks) return;
  properties.forEach(property => { delete tracks[property]; });
  if (!tracks.color && !tracks.dimmer) fixtureTransitions.delete(fixture);
}

window.getDMXOutputState = () => {
  if (!fixtureTransitions.size) return state;
  const now = performance.now();
  return {
    ...state,
    pars: state.pars.map(fixture => getTransitionFixture(fixture, now)),
    dimmers: state.dimmers.map(fixture => getTransitionFixture(fixture, now))
  };
};
