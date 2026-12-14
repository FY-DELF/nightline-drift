const { createGame } = require('./src/game');

const screen = wx.createCanvas();
const frameHost = typeof screen.requestAnimationFrame === 'function' ? screen : GameGlobal;
const soundFiles = { start: 'go', lock: 'hook', perfect: 'perfect', bend: 'hook', crash: 'crash' };
const sounds = {};

function measure() {
  const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
  const rect = typeof wx.getMenuButtonBoundingClientRect === 'function' ? wx.getMenuButtonBoundingClientRect() : null;
  return {
    width: info.windowWidth,
    height: info.windowHeight,
    pixelRatio: info.pixelRatio,
    safeTop: info.safeArea ? Math.max(0, info.safeArea.top) : 0,
    safeBottom: info.safeArea ? Math.max(0, (info.screenHeight || info.windowHeight) - info.safeArea.bottom) : 0,
    capsuleBottom: rect && rect.width > 0 ? rect.bottom : 0,
  };
}

function read(key) {
  try {
    return wx.getStorageSync(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch {
    // The in-memory record remains available for this session.
  }
}

function sound(name) {
  const file = soundFiles[name];
  if (!file) return;
  try {
    if (!sounds[file]) {
      const player = wx.createInnerAudioContext();
      player.src = `audio/${file}.wav`;
      player.volume = 0.45;
      player.onError(() => {});
      sounds[file] = player;
    }
    const player = sounds[file];
    player.stop();
    player.play();
  } catch {
    // Audio is optional on devices with a disabled playback session.
  }
}

const game = createGame({
  canvas: screen,
  measure,
  read,
  write,
  sound,
  now: Date.now,
  requestFrame: typeof frameHost.requestAnimationFrame === 'function'
    ? (callback) => frameHost.requestAnimationFrame(callback)
    : (callback) => setTimeout(callback, 16),
  cancelFrame: typeof frameHost.cancelAnimationFrame === 'function'
    ? (id) => frameHost.cancelAnimationFrame(id)
    : (id) => clearTimeout(id),
});

wx.onTouchStart((event) => {
  for (const touch of event.changedTouches) {
    game.pointerDown(touch.identifier, touch.clientX, touch.clientY);
  }
});
wx.onTouchEnd((event) => {
  for (const touch of event.changedTouches) game.inputUp(touch.identifier);
});
wx.onTouchCancel((event) => {
  for (const touch of event.changedTouches) game.inputUp(touch.identifier);
});
wx.onHide(game.hide);
wx.onShow(game.show);
if (typeof wx.onWindowResize === 'function') wx.onWindowResize(game.resize);
