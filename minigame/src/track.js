const ROAD_HALF_WIDTH = 44;
const TAU = 2 * Math.PI;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function forward(angle) {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

function pointOn(piece, distance, offset = 0) {
  if (piece.kind === 'line') {
    const { x, y } = forward(piece.heading);
    return {
      x: piece.start.x + x * distance - y * offset,
      y: piece.start.y + y * distance + x * offset,
      heading: piece.heading,
    };
  }
  const angle = piece.heading + piece.turn * distance / piece.radius;
  const { x, y } = forward(angle);
  return {
    x: piece.anchor.x + y * (piece.turn * piece.radius - offset),
    y: piece.anchor.y - x * (piece.turn * piece.radius - offset),
    heading: angle,
  };
}

function distanceAlong(piece, position) {
  if (piece.kind === 'line') {
    const direction = forward(piece.heading);
    return (position.x - piece.start.x) * direction.x + (position.y - piece.start.y) * direction.y;
  }
  const radialAngle = Math.atan2(position.y - piece.anchor.y, position.x - piece.anchor.x);
  return angleDelta(piece.heading - piece.turn * Math.PI / 2, radialAngle) * piece.turn * piece.radius;
}

function distanceFrom(piece, position) {
  const nearest = pointOn(piece, clamp(distanceAlong(piece, position), 0, piece.length));
  return Math.hypot(position.x - nearest.x, position.y - nearest.y);
}

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createTrack(seed) {
  const random = createRandom(seed);
  const pieces = [];
  let position = { x: 0, y: 390 };
  let heading = -Math.PI / 2;
  let bendNumber = 0;
  let totalLength = 0;
  let firstIndex = 0;

  function addPiece(data) {
    const piece = { ...data, start: position, heading, routeDistance: totalLength };
    piece.end = pointOn(piece, piece.length);
    piece.minY = Math.min(piece.start.y, piece.end.y) - ROAD_HALF_WIDTH - 20;
    piece.maxY = Math.max(piece.start.y, piece.end.y) + ROAD_HALF_WIDTH + 20;
    pieces.push(piece);
    position = piece.end;
    heading = piece.end.heading;
    totalLength += piece.length;
  }

  function extend(index) {
    while (firstIndex + pieces.length <= index) {
      const introductoryAngles = [-34, -144, -45];
      const targetDegrees = introductoryAngles[bendNumber] ??
        (bendNumber % 2 ? -130 - random() * 27 : -23 - random() * 25);
      const targetHeading = targetDegrees * Math.PI / 180;
      const change = targetHeading - heading;
      const turn = Math.sign(change);
      const radius = bendNumber === 0 ? 86 : 70 + random() * 24;
      const lineLength = bendNumber === 0 ? 682 : 142 + random() * 69;
      addPiece({ kind: 'line', length: lineLength });
      bendNumber += 1;
      const direction = forward(heading);
      addPiece({
        kind: 'arc',
        turn,
        radius,
        number: bendNumber,
        anchor: {
          x: position.x - direction.y * turn * radius,
          y: position.y + direction.x * turn * radius,
        },
        length: Math.abs(change) * radius,
        boost: bendNumber % 5 === 0,
      });
    }
  }

  function trim(keepFrom) {
    const count = Math.min(pieces.length, Math.max(0, keepFrom - firstIndex));
    pieces.splice(0, count);
    firstIndex += count;
  }

  extend(12);
  return {
    pieces,
    extend,
    trim,
    get: (index) => pieces[index - firstIndex],
  };
}

module.exports = { ROAD_HALF_WIDTH, TAU, angleDelta, clamp, createTrack, distanceAlong, distanceFrom, forward, pointOn };
