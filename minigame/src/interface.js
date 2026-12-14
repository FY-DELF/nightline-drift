const { AMBER, GREEN } = require('./world');
const { clamp } = require('./track');

const INK = '#0d181c';
const PAPER = '#f4f2e4';
const MIST = '#a0b4ae';
const TYPE = '"PingFang SC","Microsoft YaHei",sans-serif';
const DIGITS = '"SF Mono","Menlo","Consolas",monospace';

function label(ctx, value, x, y, options = {}) {
  const { size = 14, color = PAPER, weight = 600, align = 'left', family = TYPE, italic = '' } = options;
  ctx.fillStyle = color;
  ctx.font = `${italic} ${weight} ${size}px ${family}`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(String(value), x, y);
}

function box(ctx, x, y, width, height, color, stroke) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  }
}

function horizontal(ctx, x, y, width, color) {
  box(ctx, x, y, width, 1, color);
}

function fade(ctx, view, from, to, startColor, endColor) {
  const gradient = ctx.createLinearGradient(0, from, 0, to);
  gradient.addColorStop(0, startColor);
  gradient.addColorStop(1, endColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, Math.min(from, to), view.width, Math.abs(to - from));
}

function brandMark(ctx, x, y, color = AMBER, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const offset of [0, 8, 16]) {
    ctx.beginPath();
    ctx.moveTo(offset + 8, 0);
    ctx.lineTo(offset + 13, 0);
    ctx.lineTo(offset + 5, 16);
    ctx.lineTo(offset, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function icon(ctx, name, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (name === 'pause') {
    ctx.fillRect(-5, -6, 3, 12);
    ctx.fillRect(2, -6, 3, 12);
  } else if (name === 'play') {
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.lineTo(6, 0);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
  } else if (name === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(2, -5);
    ctx.lineTo(7, 0);
    ctx.lineTo(2, 5);
    ctx.stroke();
  } else if (name === 'sound' || name === 'muted') {
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(-5, -3);
    ctx.lineTo(0, -7);
    ctx.lineTo(0, 7);
    ctx.lineTo(-5, 3);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    if (name === 'muted') {
      ctx.moveTo(4, -3);
      ctx.lineTo(9, 3);
      ctx.moveTo(9, -3);
      ctx.lineTo(4, 3);
    } else {
      ctx.arc(0, 0, 5, -0.68, 0.68);
      ctx.moveTo(Math.cos(0.65) * 9, -Math.sin(0.65) * 9);
      ctx.arc(0, 0, 9, -0.65, 0.65);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function pill(ctx, value, rect, kind = 'primary', endIcon) {
  const { x, y, width, height } = rect;
  const primary = kind === 'primary';
  box(ctx, x, y, width, height, primary ? AMBER : '#1a292f', primary ? '#ffce88' : '#3b5153');
  if (primary) {
    horizontal(ctx, x + 1, y + height - 4, width - 2, '#c67735');
    brandMark(ctx, x + 18, y + (height - 13) / 2, '#90521e', 0.75);
  }
  label(ctx, value, x + width / 2, y + height / 2 - 1, {
    align: 'center', size: primary ? 19 : 14, color: primary ? '#201b15' : PAPER, weight: 800,
  });
  if (endIcon) icon(ctx, endIcon, x + width - 25, y + height / 2 - 1, INK);
}

function iconButton(ctx, name, rect, muted) {
  const { x, y, width, height } = rect;
  box(ctx, x, y, width, height, 'rgba(15,28,33,.93)', '#435854');
  icon(ctx, name === 'sound' && muted ? 'muted' : name, x + width / 2, y + height / 2, PAPER);
}

function getLayout(view, mode) {
  const { width, height, safeTop, safeBottom, capsuleBottom } = view;
  const margin = 23;
  const top = Math.max(19, safeTop + 9, capsuleBottom + 8);
  const bottom = height - safeBottom - 22;
  const content = width - margin * 2;
  if (mode === 'menu') {
    return {
      margin, top, bottom,
      sound: { x: width - margin - 44, y: top, width: 44, height: 44, action: 'sound' },
      main: { x: margin, y: bottom - 58, width: content, height: 58, action: 'start' },
    };
  }
  if (mode === 'running' || mode === 'launch') {
    return { margin, top, bottom, pause: { x: margin, y: top, width: 44, height: 44, action: 'pause' } };
  }
  const panelWidth = Math.min(width - 46, 380);
  const panelHeight = mode === 'result' ? 326 : 229;
  const x = (width - panelWidth) / 2;
  const y = (height - panelHeight) / 2 + Math.min(safeTop, 30) * 0.4;
  return {
    x, y, panelWidth, panelHeight,
    main: { x: x + 18, y: y + panelHeight - 111, width: panelWidth - 36, height: 51, action: mode === 'result' ? 'start' : 'resume' },
    second: { x: x + 18, y: y + panelHeight - 48, width: panelWidth - 36, height: 31, action: 'menu' },
    sound: mode === 'paused' ? { x: x + panelWidth - 57, y: y + 17, width: 40, height: 40, action: 'sound' } : null,
  };
}

function findAction(view, mode, x, y) {
  const { sound, main, second, pause } = getLayout(view, mode);
  return [sound, main, second, pause].find((item) => item &&
    x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height)?.action;
}

function drawMenu(ctx, view, layout, state, muted) {
  const { margin, top, bottom, main, sound } = layout;
  const { width, height } = view;
  fade(ctx, view, 0, height * 0.49, 'rgba(8,17,23,.99)', 'rgba(8,17,23,0)');
  fade(ctx, view, height, height * 0.57, 'rgba(8,17,23,.99)', 'rgba(8,17,23,0)');
  box(ctx, 0, height - 3, width, 3, '#263b37');
  brandMark(ctx, margin, top + 14);
  label(ctx, 'Nightline', margin + 36, top + 22, { size: 22, family: 'Arial,sans-serif', weight: 900, italic: 'italic' });
  iconButton(ctx, 'sound', sound, muted);

  const titleY = top + Math.min(112, height * 0.15);
  label(ctx, '夜线漂移', margin - 2, titleY, { size: 64, weight: 900 });
  box(ctx, margin, titleY + 47, 22, 3, AMBER);
  label(ctx, '甩过每一个弯。', margin + 33, titleY + 49, { size: 15, color: '#c2d2c9' });

  const controlsY = main.y - 69;
  const right = width - margin;
  horizontal(ctx, margin, controlsY - 15, width - margin * 2, '#49605a');
  label(ctx, '按住', margin, controlsY, { size: 16, color: GREEN, weight: 800 });
  label(ctx, '挂钩入弯', margin, controlsY + 24, { size: 13, color: PAPER });
  label(ctx, '松手', margin + 102, controlsY, { size: 16, color: GREEN, weight: 800 });
  label(ctx, '解除牵引', margin + 102, controlsY + 24, { size: 13, color: PAPER });
  box(ctx, margin + 188, controlsY - 9, 1, 43, '#364943');
  label(ctx, '最高分', right, controlsY, { size: 12, align: 'right', color: MIST });
  label(ctx, state.best.toLocaleString('zh-CN'), right, controlsY + 24, {
    size: 20, align: 'right', family: DIGITS, color: AMBER, weight: 800,
  });
  pill(ctx, '开始漂移', main, 'primary', 'arrow');
  horizontal(ctx, margin, bottom + 8, width - margin * 2, '#263b37');
}

function drawRunning(ctx, race, view, layout) {
  const { state } = race;
  const { width, height } = view;
  const { top, margin, pause, bottom } = layout;
  fade(ctx, view, 0, top + 123, 'rgba(8,17,23,.90)', 'rgba(8,17,23,0)');
  fade(ctx, view, height, bottom - 91, 'rgba(8,17,23,.86)', 'rgba(8,17,23,0)');
  iconButton(ctx, 'pause', pause);
  label(ctx, '分数', width / 2, top + 4, { color: MIST, align: 'center', size: 12 });
  label(ctx, state.score.toLocaleString('zh-CN'), width / 2, top + 35, {
    align: 'center', size: 41, family: DIGITS, weight: 900,
  });
  label(ctx, '过弯', width - margin, top + 4, { color: MIST, align: 'right', size: 12 });
  label(ctx, String(state.bends).padStart(2, '0'), width - margin, top + 33, {
    align: 'right', size: 22, color: AMBER, weight: 800, family: DIGITS,
  });

  if (state.mode === 'launch') {
    const value = state.countdown > 0.40 ? '准备' : '出发';
    label(ctx, value, width / 2, height * 0.45, { size: 32, weight: 900, align: 'center', color: AMBER });
  }
  const flash = state.feedback;
  if (flash && flash.until > state.time) {
    const alpha = clamp((flash.until - state.time) * 4, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const result = flash.boost ? '加速触发' : flash.perfect ? '精准过弯' : '顺利过弯';
    const streak = flash.streak > 1 ? `  ×${flash.streak}` : '';
    label(ctx, `${result}${streak}   +${flash.points}`, width / 2, top + 79, {
      align: 'center', size: 15, color: flash.perfect ? GREEN : PAPER,
    });
    ctx.restore();
  }

  const releaseError = race.releaseError();
  const ready = releaseError !== null && releaseError >= -15;
  const entry = race.distanceToEntry();
  const approaching = entry < 105;
  const hint = state.hook
    ? (state.awaitGrip ? '按住以继续漂移' : ready ? '松手出弯' : '保持按住')
    : state.held && approaching
      ? '等待挂钩'
      : approaching
        ? '按住挂钩'
        : state.bends < 2
          ? '接近弯道时按住屏幕'
          : '';
  const meterWidth = Math.min(width * 0.37, 168);
  const meterX = (width - meterWidth) / 2;
  if (hint) label(ctx, hint, width / 2, bottom - 23, {
    align: 'center', color: ready || approaching || state.hook ? GREEN : MIST, size: 15, weight: 800,
  });
  if (hint && (approaching || state.hook)) {
    const ratio = state.hook
      ? 1 + releaseError / state.hook.bend.length
      : 1 - entry / 105;
    box(ctx, meterX, bottom - 5, meterWidth, 3, '#334543');
    box(ctx, meterX, bottom - 5, meterWidth * clamp(ratio, 0, 1), 3, ready ? AMBER : GREEN);
  }
}

function drawPanel(ctx, view, layout, state, muted) {
  const result = state.mode === 'result';
  const { x, y, panelWidth, panelHeight, main, second, sound } = layout;
  const center = x + panelWidth / 2;
  box(ctx, 0, 0, view.width, view.height, 'rgba(5,13,17,.68)');
  box(ctx, x + 5, y + 7, panelWidth, panelHeight, 'rgba(2,7,9,.65)');
  box(ctx, x, y, panelWidth, panelHeight, '#19282e', '#405a58');
  horizontal(ctx, x, y, panelWidth, AMBER);
  brandMark(ctx, x + 19, y + 18, AMBER, 0.75);
  if (result) {
    label(ctx, state.bends === 0 ? '赛车冲出了赛道' : '本次行驶结束', center, y + 40, { align: 'center', color: PAPER, size: 21, weight: 800 });
    label(ctx, state.score.toLocaleString('zh-CN'), center, y + 98, {
      align: 'center', color: AMBER, size: 58, family: DIGITS, weight: 800,
    });
    label(ctx, state.newBest ? '刷新最高分' : `最高分  ${state.best.toLocaleString('zh-CN')}`, center, y + 139, {
      align: 'center', color: state.newBest ? GREEN : MIST, size: 13,
    });
    horizontal(ctx, x + 18, y + 163, panelWidth - 36, '#3a504e');
    label(ctx, `过弯  ${state.bends}`, x + 22, y + 187, { color: PAPER, size: 13 });
    label(ctx, `最长连击  ${state.bestStreak}`, x + panelWidth - 22, y + 187, { color: PAPER, size: 13, align: 'right' });
    pill(ctx, '再跑一次', main, 'primary', 'arrow');
  } else {
    label(ctx, '比赛暂停', center, y + 59, { align: 'center', color: PAPER, size: 26, weight: 800 });
    label(ctx, `${state.bends} 个弯    /    ${state.score.toLocaleString('zh-CN')} 分`, center, y + 97, {
      align: 'center', color: MIST, size: 14,
    });
    iconButton(ctx, 'sound', sound, muted);
    pill(ctx, '继续比赛', main, 'primary', 'play');
  }
  label(ctx, '返回起点', center, second.y + second.height / 2, { align: 'center', size: 14, color: MIST });
}

function drawInterface(ctx, race, view, muted) {
  const { state } = race;
  const layout = getLayout(view, state.mode);
  if (state.mode === 'menu') drawMenu(ctx, view, layout, state, muted);
  else if (state.mode === 'running' || state.mode === 'launch') drawRunning(ctx, race, view, layout);
  else {
    if (state.mode === 'result' && state.time - state.crashedAt < 0.28) return;
    drawPanel(ctx, view, layout, state, muted);
  }
}

module.exports = { drawInterface, findAction };
