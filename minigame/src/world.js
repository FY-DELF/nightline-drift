const { ROAD_HALF_WIDTH, TAU, clamp, pointOn } = require('./track');

const CITY_SIZE = 168;
const AMBER = '#ffad45';
const GREEN = '#a7ffdd';

function blockHash(x, y) {
  let hash = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  hash = Math.imul(hash ^ hash >>> 15, 2246822519);
  return ((hash ^ hash >>> 13) >>> 0) / 0x100000000;
}

function drawCity(ctx, bounds) {
  const left = Math.floor(bounds.left / CITY_SIZE);
  const right = Math.floor(bounds.right / CITY_SIZE);
  const top = Math.floor(bounds.top / CITY_SIZE);
  const bottom = Math.floor(bounds.bottom / CITY_SIZE);
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const x = column * CITY_SIZE;
      const y = row * CITY_SIZE;
      const type = blockHash(column, row);
      const wide = type > 0.48;
      const roofWidth = wide ? 117 : 88;
      const roofHeight = type > 0.25 ? 116 : 72;
      const offset = wide ? 21 : 34;
      const roofX = x + offset;
      const roofY = y + 24;

      ctx.fillStyle = '#101b22';
      ctx.fillRect(x + 5, y + 5, CITY_SIZE - 10, CITY_SIZE - 10);
      ctx.strokeStyle = '#192930';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 9.5, y + 9.5, CITY_SIZE - 19, CITY_SIZE - 19);

      ctx.fillStyle = '#090f15';
      ctx.fillRect(roofX + 8, roofY + 10, roofWidth, roofHeight);
      ctx.fillStyle = wide ? '#18292e' : '#15252d';
      ctx.fillRect(roofX, roofY, roofWidth, roofHeight);
      ctx.strokeStyle = wide ? '#2a3a40' : '#24383c';
      ctx.strokeRect(roofX + 0.5, roofY + 0.5, roofWidth - 1, roofHeight - 1);
      ctx.strokeStyle = '#223238';
      ctx.strokeRect(roofX + 8.5, roofY + 8.5, roofWidth - 17, roofHeight - 17);

      ctx.fillStyle = '#24363a';
      ctx.fillRect(roofX + 15, roofY + 14, 20, 14);
      ctx.fillStyle = '#101c22';
      ctx.fillRect(roofX + 18, roofY + 17, 14, 8);
      if (wide) {
        ctx.fillStyle = '#121f25';
        ctx.fillRect(roofX + 52, roofY + 24, 51, 47);
        ctx.strokeStyle = '#25383b';
        ctx.strokeRect(roofX + 54.5, roofY + 26.5, 46, 42);
        ctx.beginPath();
        ctx.arc(roofX + 77.5, roofY + 47.5, 13, 0, TAU);
        ctx.stroke();
      }
      for (let index = 0; index < 7; index += 1) {
        const chance = blockHash(column * 7 + index, row);
        ctx.fillStyle = chance > 0.77 ? '#665234' : chance > 0.46 ? '#2b4b4b' : '#122022';
        ctx.fillRect(roofX + index * (roofWidth - 14) / 7 + 7, roofY + roofHeight + 1, 5, 2);
      }
      ctx.fillStyle = '#465449';
      ctx.fillRect(x + 12, y + 17, 3, 3);
      ctx.fillRect(x + CITY_SIZE - 16, y + CITY_SIZE - 16, 3, 3);
      if (type < 0.25) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#263637';
        for (let n = 0; n < 7; n += 1) ctx.strokeRect(x + 26 + n * 16, y + 116, 12, 23);
      }
    }
  }
}

function path(ctx, pieces, offset = 0) {
  ctx.beginPath();
  const start = pointOn(pieces[0], 0, offset);
  ctx.moveTo(start.x, start.y);
  for (const piece of pieces) {
    if (piece.kind === 'line') {
      const end = pointOn(piece, piece.length, offset);
      ctx.lineTo(end.x, end.y);
      continue;
    }
    const radial = piece.heading - piece.turn * Math.PI / 2;
    ctx.arc(piece.anchor.x, piece.anchor.y, piece.radius - piece.turn * offset,
      radial, radial + piece.turn * piece.length / piece.radius, piece.turn < 0);
  }
}

function roadStripe(ctx, pieces, width, color, offset = 0, pattern = [], dashOffset = 0) {
  path(ctx, pieces, offset);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(pattern);
  ctx.lineDashOffset = dashOffset;
  ctx.stroke();
  if (pattern.length) ctx.setLineDash([]);
}

function laneMarks(ctx, piece, upcoming, lit) {
  const amber = piece.boost ? '#ffe277' : lit ? GREEN : '#55746f';
  const marker = pointOn(piece, 9);
  ctx.save();
  ctx.translate(marker.x, marker.y);
  ctx.rotate(marker.heading + Math.PI / 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = amber;
  for (const x of [-20, 0, 20]) {
    ctx.beginPath();
    ctx.moveTo(x - 4, 4);
    ctx.lineTo(x, -3);
    ctx.lineTo(x + 4, 4);
    ctx.stroke();
  }
  ctx.restore();

  if (upcoming || piece.boost) {
    const center = pointOn(piece, piece.length);
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(center.heading + Math.PI / 2);
    ctx.fillStyle = piece.boost ? '#887442' : '#54766d';
    for (let x = -32; x < 32; x += 8) ctx.fillRect(x, 0, 5, 2);
    ctx.restore();
  }
}

function drawAnchor(ctx, piece, time, active, lit) {
  const { x, y } = piece.anchor;
  const hue = piece.boost ? '#ffe083' : GREEN;
  if (active) {
    const pulse = (time * 0.8) % 1;
    ctx.globalAlpha = (1 - pulse) * (lit ? 0.52 : 0.27);
    ctx.strokeStyle = hue;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 16 + pulse * 14, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#14262a';
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = active ? hue : '#4b6c64';
  ctx.lineWidth = active ? 1.5 : 1;
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = active ? hue : '#729185';
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
}

function drawRoad(ctx, pieces, upcoming, state, time, entry) {
  roadStripe(ctx, pieces, 111, '#0a1118');
  roadStripe(ctx, pieces, 98, '#15232c');
  roadStripe(ctx, pieces, ROAD_HALF_WIDTH * 2 + 5, '#526066');
  roadStripe(ctx, pieces, ROAD_HALF_WIDTH * 2 - 1, '#303e44');
  for (const side of [-1, 1]) {
    roadStripe(ctx, pieces, 1, '#77827a', side * 39);
    roadStripe(ctx, pieces, 1.5, '#728278', side * 47, [3, 15], pieces[0].routeDistance);
  }
  roadStripe(ctx, pieces, 1, '#69756e', 0, [10, 13], pieces[0].routeDistance);

  for (const piece of pieces) {
    if (piece.kind !== 'arc') continue;
    const active = piece === upcoming;
    const lit = active && (state.mode === 'menu' || entry < 46 || state.hook);
    laneMarks(ctx, piece, active, lit);
    drawAnchor(ctx, piece, time, active, lit);
  }

  if (pieces[0].routeDistance === 0) {
    ctx.save();
    ctx.translate(0, -150);
    ctx.fillStyle = '#4f5d5e';
    for (let x = -35; x < 35; x += 5) {
      ctx.fillRect(x, x % 2 === 0 ? 0 : 5, 5, 5);
    }
    ctx.restore();
  }
}

function drawMarks(ctx, state) {
  ctx.lineCap = 'round';
  for (const mark of state.marks) {
    ctx.globalAlpha = clamp((1 - (state.time - mark.at) / 1.25) * 0.58, 0, 1);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.heading + Math.PI / 2);
    ctx.fillStyle = '#101c20';
    ctx.fillRect(-9, 5, 2, 9);
    ctx.fillRect(7, 5, 2, 9);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function shape(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCar(ctx, state, heading, time) {
  const { car } = state;
  const wreck = state.mode === 'result';
  ctx.save();
  ctx.translate(car.x, car.y);
  const shake = wreck ? Math.sin((time - state.crashedAt) * 23) * Math.max(0, 0.25 - (time - state.crashedAt)) : 0;
  ctx.rotate(heading + Math.PI / 2 + shake);

  if (!wreck) {
    const beam = ctx.createLinearGradient(0, -16, 0, -83);
    beam.addColorStop(0, 'rgba(255,244,193,.28)');
    beam.addColorStop(1, 'rgba(255,244,193,0)');
    shape(ctx, [[-10, -15], [-23, -86], [23, -86], [10, -15]], beam);
  }

  ctx.fillStyle = '#0e1519';
  ctx.fillRect(-11, -11, 22, 22);
  ctx.fillRect(-12, 11, 24, 7);
  shape(ctx, [[-9, -21], [9, -21], [12, -9], [12, 17], [8, 21],
    [-8, 21], [-12, 17], [-12, -9]], wreck ? '#a36944' : '#e7792d');
  shape(ctx, [[-8, -20], [8, -20], [10, -8], [8, 14], [-8, 14], [-10, -8]], wreck ? '#bd8350' : AMBER);
  shape(ctx, [[-8, -8], [8, -8], [6, 0], [-6, 0]], '#233a42');
  shape(ctx, [[-6, 8], [6, 8], [8, 13], [-8, 13]], '#30464d');
  ctx.fillStyle = '#f6daba';
  ctx.fillRect(-2, -18, 4, 7);
  ctx.fillRect(-2, 1, 4, 6);
  ctx.fillStyle = wreck ? '#b99e85' : '#fff6d4';
  ctx.fillRect(-8, -20, 4, 3);
  ctx.fillRect(4, -20, 4, 3);
  ctx.fillStyle = '#ff654f';
  ctx.fillRect(-9, 17, 4, 2);
  ctx.fillRect(5, 17, 4, 2);
  ctx.restore();

  if (wreck) {
    const age = time - state.crashedAt;
    if (age < 0.62) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.fillStyle = AMBER;
      ctx.globalAlpha = 1 - age / 0.62;
      for (let index = 0; index < 16; index += 1) {
        const angle = index * 2.39996;
        const distance = age * (42 + index * 4);
        ctx.fillRect(Math.cos(angle) * distance, Math.sin(angle) * distance, 3, 2);
      }
      ctx.restore();
    }
  }
}

function drawWorld(ctx, race, view, camera, time) {
  const { width, height } = view;
  const { state } = race;
  const cover = state.mode === 'menu';
  const zoom = cover ? 1.06 : 1.07;
  const anchorX = width * 0.5;
  const anchorY = height * (cover ? 0.60 : 0.61);
  const bounds = {
    left: camera.x - anchorX / zoom,
    right: camera.x + (width - anchorX) / zoom,
    top: camera.y - anchorY / zoom,
    bottom: camera.y + (height - anchorY) / zoom,
  };
  const pieces = state.track.pieces.filter((piece) => piece.minY <= bounds.bottom && piece.maxY >= bounds.top);
  const upcoming = race.upcoming();

  ctx.fillStyle = '#0b131a';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);
  drawCity(ctx, bounds);
  if (pieces.length) drawRoad(ctx, pieces, upcoming, state, time, race.distanceToEntry());
  drawMarks(ctx, state);
  if (state.hook) {
    const { anchor } = state.hook.bend;
    ctx.save();
    ctx.strokeStyle = '#9cf1d1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(state.car.x, state.car.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(135, 255, 212, .22)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }
  drawCar(ctx, state, state.car.heading + state.car.bodyYaw, time);
  ctx.restore();
}

module.exports = { AMBER, GREEN, drawWorld };
