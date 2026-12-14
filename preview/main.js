const { createGame } = require('../minigame/src/game');

const canvas = document.getElementById('race');
const status = document.getElementById('status');
const captions = {
  menu: '在起点',
  launch: '准备出发',
  running: '比赛进行中',
  paused: '比赛暂停',
  result: '比赛结束',
};
const soundFiles = { start: 'go', lock: 'hook', perfect: 'perfect', bend: 'hook', crash: 'crash' };
const players = {};
let audioUnlocked = false;

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  // Mobile browsers require a play call during a trusted input event.
  for (const file of new Set(Object.values(soundFiles))) {
    const player = new Audio(`../minigame/audio/${file}.wav`);
    player.volume = 0.42;
    player.muted = true;
    players[file] = player;
    player.play().then(() => {
      if (player.muted) {
        player.pause();
        player.currentTime = 0;
        player.muted = false;
      }
    }).catch(() => {
      player.muted = false;
    });
  }
}

const insetProbe = document.createElement('div');
insetProbe.hidden = true;
insetProbe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
insetProbe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
document.body.append(insetProbe);

function safeInsets() {
  const style = getComputedStyle(insetProbe);
  return {
    safeTop: parseFloat(style.paddingTop) || 0,
    safeBottom: parseFloat(style.paddingBottom) || 0,
  };
}

const game = createGame({
  canvas,
  measure: () => ({
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    pixelRatio: window.devicePixelRatio,
    ...safeInsets(),
  }),
  now: () => performance.now(),
  requestFrame: (callback) => requestAnimationFrame(callback),
  cancelFrame: (id) => cancelAnimationFrame(id),
  read: (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  },
  write: (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The in-memory record remains available for this session.
    }
  },
  sound: (event) => {
    const player = players[soundFiles[event]];
    if (!player) return;
    player.muted = false;
    player.currentTime = 0;
    player.play().catch(() => {});
  },
  modeChanged: (mode, score) => {
    canvas.dataset.mode = mode;
    status.textContent = mode === 'result' ? `${captions[mode]}，得分 ${score}` : captions[mode];
  },
});

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  unlockAudio();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  const coords = canvas.getBoundingClientRect();
  game.pointerDown(event.pointerId, event.clientX - coords.left, event.clientY - coords.top);
});
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(eventName, (event) => game.inputUp(event.pointerId));
}
window.addEventListener('keydown', (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey || ![' ', 'Enter', 'Escape', 'm', 'M'].includes(event.key)) return;
  event.preventDefault();
  if (event.repeat) return;
  unlockAudio();
  game.keyDown(event.key);
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') game.inputUp('keyboard');
});

new ResizeObserver(game.resize).observe(canvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.hide();
  else game.show();
});
window.addEventListener('blur', () => {
  if (document.visibilityState === 'visible') {
    game.hide();
    game.show();
  }
});
