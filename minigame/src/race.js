const { ROAD_HALF_WIDTH, angleDelta, createTrack, distanceAlong, distanceFrom, forward } = require('./track');

const STORAGE_KEY = 'nightline.best.v1';
const LAUNCH_SPEED = 180;
const DRIFT_YAW = 22 * Math.PI / 180;
const DRIFT_RESPONSE = 14;
const YAW_RETURN_FREQUENCY = 8.6;
const YAW_DAMPING_RATIO = 0.56;

function setTravelHeading(car, heading) {
  // A change in travel direction keeps the current body pose and lets it settle from there.
  car.bodyYaw -= angleDelta(car.heading, heading);
  car.heading = heading;
}

function updateBodyYaw(car, turn, dt) {
  if (turn) {
    const target = turn * DRIFT_YAW;
    car.bodyYaw += (target - car.bodyYaw) * (1 - Math.exp(-DRIFT_RESPONSE * dt));
    car.bodyYawRate = (target - car.bodyYaw) * DRIFT_RESPONSE;
    return;
  }

  // An underdamped return gives the body a small rebound after it passes straight.
  const spring = YAW_RETURN_FREQUENCY ** 2;
  const damping = 2 * YAW_DAMPING_RATIO * YAW_RETURN_FREQUENCY;
  car.bodyYawRate -= (spring * car.bodyYaw + damping * car.bodyYawRate) * dt;
  car.bodyYaw += car.bodyYawRate * dt;
}

function createRace({ loadBest, saveBest, event, random = Math.random }) {
  const state = {
    mode: 'menu',
    best: 0,
    time: 0,
  };
  const stored = Number(loadBest());
  if (Number.isSafeInteger(stored) && stored > 0) state.best = stored;
  let courseSeed = 0x23d34177;

  function reset(mode) {
    Object.assign(state, {
      mode,
      track: createTrack(courseSeed),
      car: { x: 0, y: -88, heading: -Math.PI / 2, bodyYaw: 0, bodyYawRate: 0 },
      pieceIndex: 0,
      speed: LAUNCH_SPEED,
      countdown: 0.85,
      bends: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      newBest: false,
      held: false,
      awaitGrip: false,
      armed: false,
      hook: null,
      release: null,
      boostTime: 0,
      marks: [],
      feedback: null,
      crashedAt: 0,
    });
  }

  function start() {
    if (state.mode === 'result' && state.time - state.crashedAt < 0.38) return;
    courseSeed = Math.floor(random() * 0x100000000);
    reset('launch');
    event('start');
  }

  function menu() {
    courseSeed = 0x23d34177;
    reset('menu');
  }

  function pause() {
    if (state.mode !== 'running' && state.mode !== 'launch') return;
    state.resumeMode = state.mode;
    state.mode = 'paused';
    state.held = false;
    state.armed = false;
  }

  function resume() {
    if (state.mode !== 'paused') return;
    state.mode = state.resumeMode;
    state.resumeMode = null;
    state.awaitGrip = Boolean(state.hook);
  }

  function upcoming() {
    const current = state.track.get(state.pieceIndex);
    if (current.kind === 'arc') return current;
    return state.track.get(state.pieceIndex + 1);
  }

  function distanceToEntry(bend = upcoming()) {
    const current = state.track.get(state.pieceIndex);
    if (current === bend) return -distanceAlong(bend, state.car);
    return current.length - distanceAlong(current, state.car);
  }

  function press() {
    if (state.mode !== 'running' && state.mode !== 'launch') return;
    if (state.held) return;
    state.held = true;
    state.awaitGrip = false;
    state.armed = !state.hook;
  }

  function releaseHook() {
    const { hook, car } = state;
    const along = distanceAlong(hook.bend, car);
    const offset = hook.radius - hook.bend.radius;
    state.release = { bend: hook.bend, error: along - hook.bend.length, offset };
    state.hook = null;
    event('release');
  }

  function release() {
    state.held = false;
    state.armed = false;
    if (state.mode === 'running' && state.hook) releaseHook();
  }

  function maybeHook() {
    const bend = upcoming();
    const entry = distanceToEntry(bend);
    const { car } = state;
    if (entry > 7 || entry < -27 || distanceFrom(bend, car) > ROAD_HALF_WIDTH - 4) return;
    const angle = Math.atan2(car.y - bend.anchor.y, car.x - bend.anchor.x);
    const radius = Math.hypot(car.x - bend.anchor.x, car.y - bend.anchor.y);
    state.hook = { bend, angle, radius };
    setTravelHeading(car, angle + bend.turn * Math.PI / 2);
    state.armed = false;
    state.release = null;
    event('lock');
  }

  function completeBend(bend) {
    state.bends += 1;
    const result = state.release;
    const perfect = result && result.bend === bend &&
      Math.abs(result.error) <= 15 && Math.abs(result.offset) <= 13;
    state.streak = perfect ? state.streak + 1 : 0;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const points = perfect ? 100 + Math.min(5, state.streak - 1) * 25 : 50;
    state.score += points;
    if (perfect && bend.boost) state.boostTime = 1.45;
    state.feedback = { perfect, points, streak: state.streak, boost: perfect && bend.boost, until: state.time + 1.1 };
    if (state.score > state.best) {
      state.best = state.score;
      state.newBest = true;
      saveBest(state.best);
    }
    event(perfect ? 'perfect' : 'bend');
  }

  function crash() {
    state.mode = 'result';
    state.held = false;
    state.armed = false;
    state.hook = null;
    state.crashedAt = state.time;
    event('crash');
  }

  function tick(dt) {
    if (state.mode === 'paused' || state.awaitGrip) return;
    state.time += dt;
    if (state.mode === 'launch') {
      state.countdown -= dt;
      if (state.countdown <= 0) state.mode = 'running';
      else return;
    }
    if (state.mode !== 'running') return;
    const { car, track } = state;
    if (state.held && state.armed) maybeHook();
    const targetSpeed = LAUNCH_SPEED + Math.min(120, state.bends * 5) + (state.boostTime > 0 ? 50 : 0);
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 3);
    state.boostTime = Math.max(0, state.boostTime - dt);
    const travel = dt * state.speed;

    if (state.hook) {
      const hook = state.hook;
      hook.angle += hook.bend.turn * travel / hook.radius;
      car.x = hook.bend.anchor.x + Math.cos(hook.angle) * hook.radius;
      car.y = hook.bend.anchor.y + Math.sin(hook.angle) * hook.radius;
      car.heading = hook.angle + hook.bend.turn * Math.PI / 2;
    } else {
      const direction = forward(car.heading);
      car.x += direction.x * travel;
      car.y += direction.y * travel;
    }
    updateBodyYaw(car, state.hook?.bend.turn, dt);

    const piece = track.get(state.pieceIndex);
    const next = track.get(state.pieceIndex + 1);
    const previous = track.get(state.pieceIndex - 1);
    const nearRoad = Math.min(
      distanceFrom(piece, car),
      distanceFrom(next, car),
      previous ? distanceFrom(previous, car) : Infinity,
    );
    if (nearRoad > ROAD_HALF_WIDTH - 5) {
      crash();
      return;
    }

    const { x, y, heading } = piece.end;
    const direction = forward(heading);
    const beyond = (car.x - x) * direction.x + (car.y - y) * direction.y;
    if (beyond >= 0 && distanceAlong(piece, car) >= piece.length - 35 &&
        !(piece.kind === 'arc' && state.hook)) {
      state.pieceIndex += 1;
      if (piece.kind === 'arc') {
        setTravelHeading(car, next.heading);
        completeBend(piece);
      }
      track.extend(state.pieceIndex + 12);
      track.trim(state.pieceIndex - 5);
    }

    const lastMark = state.marks[state.marks.length - 1];
    if (state.hook && (!lastMark || Math.hypot(car.x - lastMark.x, car.y - lastMark.y) > 6)) {
      state.marks.push({ x: car.x, y: car.y, heading: car.heading + car.bodyYaw, at: state.time });
    }
    while (state.marks.length && state.marks[0].at < state.time - 1.25) state.marks.shift();
  }

  function releaseError() {
    if (!state.hook) return null;
    return distanceAlong(state.hook.bend, state.car) - state.hook.bend.length;
  }

  menu();
  return { state, menu, start, pause, resume, press, release, tick, upcoming, distanceToEntry, releaseError };
}

module.exports = { STORAGE_KEY, createRace };
