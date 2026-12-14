const { STORAGE_KEY, createRace } = require('./race');
const { clamp } = require('./track');
const { drawWorld } = require('./world');
const { drawInterface, findAction } = require('./interface');

const MUTE_KEY = 'nightline.mute.v1';
const STEP = 1 / 120;

function createGame(platform) {
  const { canvas } = platform;
  const ctx = canvas.getContext('2d');
  let muted = platform.read(MUTE_KEY) === true;
  let view;
  let activeInput = null;
  let hidden = false;
  let frameId = null;
  let lastTime = null;
  let lag = 0;
  let displayedMode = '';
  const camera = { x: 0, y: -120 };

  const race = createRace({
    loadBest: () => platform.read(STORAGE_KEY),
    saveBest: (value) => platform.write(STORAGE_KEY, value),
    event: (name) => {
      if (!muted) platform.sound(name);
    },
  });

  function resize() {
    const { width, height, pixelRatio, safeTop = 0, safeBottom = 0, capsuleBottom = 0 } = platform.measure();
    const scale = Math.min(width / 390, height / 625);
    const density = clamp(pixelRatio || 1, 1, 2.5);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    view = {
      width: width / scale,
      height: height / scale,
      safeTop: safeTop / scale,
      safeBottom: safeBottom / scale,
      capsuleBottom: capsuleBottom / scale,
      scale,
      transform: scale * density,
    };
    paint(1);
  }

  function paint(cameraMix) {
    const { state } = race;
    const cover = state.mode === 'menu';
    const car = state.car;
    const targetX = cover ? 12 : car.x + Math.cos(car.heading) * 28;
    const targetY = cover ? -143 : car.y - 53;
    camera.x += (targetX - camera.x) * cameraMix;
    camera.y += (targetY - camera.y) * cameraMix;
    ctx.setTransform(view.transform, 0, 0, view.transform, 0, 0);
    drawWorld(ctx, race, view, camera, state.time);
    drawInterface(ctx, race, view, muted);
    if (displayedMode !== state.mode) {
      displayedMode = state.mode;
      platform.modeChanged?.(state.mode, state.score);
    }
  }

  function drawFrame() {
    if (hidden) return;
    const now = platform.now();
    const dt = lastTime === null ? 0 : clamp((now - lastTime) / 1000, 0, 0.075);
    lastTime = now;
    lag += dt;
    while (lag >= STEP) {
      race.tick(STEP);
      lag -= STEP;
    }
    paint(1 - Math.exp(-dt * 11));
    frameId = platform.requestFrame(drawFrame);
  }

  function action(name) {
    if (name === 'sound') {
      muted = !muted;
      platform.write(MUTE_KEY, muted);
      if (!muted) platform.sound('lock');
    } else if (name === 'pause') {
      activeInput = null;
      race.pause();
    } else if (name === 'resume') {
      race.resume();
    } else if (name === 'start' || name === 'menu') {
      const wasResult = race.state.mode === 'result';
      activeInput = null;
      if (name === 'start') race.start();
      else race.menu();
      if (!wasResult || race.state.mode !== 'result') paint(1);
    }
  }

  function pointerDown(id, x, y) {
    if (hidden) return;
    const hit = findAction(view, race.state.mode, x / view.scale, y / view.scale);
    if (hit) {
      if (race.state.mode === 'result' && race.state.time - race.state.crashedAt < 0.38) return;
      action(hit);
    } else if (activeInput === null && (race.state.mode === 'running' || race.state.mode === 'launch')) {
      activeInput = id;
      race.press();
    }
  }

  function inputUp(id) {
    if (activeInput !== id) return;
    activeInput = null;
    race.release();
  }

  function keyDown(key) {
    if (hidden) return;
    const { mode } = race.state;
    if (key === 'Escape') {
      if (mode === 'paused') action('resume');
      else action('pause');
    } else if (key.toLowerCase() === 'm') {
      action('sound');
    } else if (key === ' ' || key === 'Enter') {
      if (mode === 'menu' || mode === 'result') action('start');
      else if (mode === 'paused') action('resume');
      else if (key === ' ' && activeInput === null) {
        activeInput = 'keyboard';
        race.press();
      }
    }
  }

  function hide() {
    hidden = true;
    activeInput = null;
    race.pause();
    if (frameId !== null) platform.cancelFrame(frameId);
    frameId = null;
    lag = 0;
    lastTime = null;
  }

  function show() {
    if (!hidden) return;
    hidden = false;
    resize();
    frameId = platform.requestFrame(drawFrame);
  }

  resize();
  frameId = platform.requestFrame(drawFrame);
  return { resize, pointerDown, inputUp, keyDown, hide, show };
}

module.exports = { createGame };
