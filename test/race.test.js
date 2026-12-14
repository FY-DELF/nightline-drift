const test = require('node:test');
const assert = require('node:assert/strict');
const { createRace } = require('../minigame/src/race');
const { angleDelta, forward } = require('../minigame/src/track');

const STEP = 1 / 120;

function fixture({ best = 0, seed = 0.5 } = {}) {
  const saved = [];
  const events = [];
  const race = createRace({
    loadBest: () => best,
    saveBest: (score) => saved.push(score),
    event: (name) => events.push(name),
    random: () => seed,
  });
  race.start();
  return { race, saved, events };
}

function advanceUntil(race, predicate, input = () => {}, seconds = 8) {
  for (let step = 0; step < seconds / STEP; step += 1) {
    if (predicate()) return;
    input(race);
    race.tick(STEP);
  }
  assert.fail(`Timed out in ${race.state.mode} after ${race.state.bends} bends`);
}

function followBend(race) {
  if (race.state.hook) {
    if (race.releaseError() >= 0) race.release();
  } else if (race.distanceToEntry() < 8 && race.distanceToEntry() >= 0) {
    race.press();
  }
}

test('holding and releasing near each exit builds a streak and activates the fifth-bend boost', () => {
  const { race, saved, events } = fixture();
  advanceUntil(race, () => race.state.bends === 5, followBend, 14);
  assert.equal(race.state.streak, 5);
  assert.equal(race.state.score, 750);
  assert.ok(race.state.boostTime > 0);
  assert.deepEqual(saved, [100, 225, 375, 550, 750]);
  assert.equal(events.filter((name) => name === 'lock').length, 5);
  assert.equal(events.filter((name) => name === 'release').length, 5);
});

test('missing the hook ends the run, and a restart preserves the existing record', () => {
  const { race, saved } = fixture({ best: 1850 });
  advanceUntil(race, () => race.state.mode === 'result');
  assert.equal(race.state.score, 0);
  assert.equal(race.state.best, 1850);
  assert.deepEqual(saved, []);
  advanceUntil(race, () => race.state.time > race.state.crashedAt + 0.4);
  race.start();
  assert.equal(race.state.mode, 'launch');
  assert.equal(race.state.best, 1850);
  assert.equal(race.state.bends, 0);
});

test('continuing to hold past the exit sends the car off the road', () => {
  const { race } = fixture();
  race.press();
  advanceUntil(race, () => race.state.hook);
  advanceUntil(race, () => race.state.mode === 'result');
  assert.equal(race.state.bends, 0);
  assert.equal(race.state.streak, 0);
});

test('a completed turn preserves the exit line without a second steering correction', () => {
  for (const [timing, points] of [[-34, 50], [-12, 100], [12, 100], [29, 50]]) {
    const { race } = fixture();
    race.press();
    advanceUntil(race, () => race.state.hook && race.releaseError() >= timing);
    race.release();
    advanceUntil(race, () => race.state.bends === 1);

    const { x, y } = race.state.car;
    const { heading } = race.state.track.get(race.state.pieceIndex);
    const direction = forward(heading);
    assert.equal(race.state.score, points);

    for (let step = 0; step < 60; step += 1) {
      race.tick(STEP);
      const car = race.state.car;
      const lateral = (car.y - y) * direction.x - (car.x - x) * direction.y;
      assert.equal(car.heading, heading, `heading after release at ${timing}`);
      assert.ok(Math.abs(lateral) < 1e-8, `lateral drift after release at ${timing}`);
    }
    assert.ok(Math.hypot(race.state.car.x - x, race.state.car.y - y) > 80);
  }
});

test('the body leans into either bend and settles with a small rebound after release', () => {
  const { race } = fixture();
  const { car } = race.state;
  const degrees = (radians) => radians * 180 / Math.PI;

  for (const turn of [1, -1]) {
    advanceUntil(race, () => race.distanceToEntry() < 8);
    race.press();
    advanceUntil(race, () => race.state.hook && race.releaseError() >= 0);
    assert.equal(race.state.hook.bend.turn, turn);
    assert.ok(degrees(car.bodyYaw) * turn > 18);

    const releasePose = car.heading + car.bodyYaw;
    const bends = race.state.bends;
    race.release();
    assert.equal(car.heading + car.bodyYaw, releasePose);
    advanceUntil(race, () => race.state.bends === bends + 1);
    assert.ok(Math.abs(degrees(angleDelta(releasePose, car.heading + car.bodyYaw))) < 1);

    for (let step = 0; step < 12; step += 1) race.tick(STEP);
    assert.ok(degrees(car.bodyYaw) * turn > 10);
    for (let step = 0; step < 39; step += 1) race.tick(STEP);
    const rebound = -degrees(car.bodyYaw) * turn;
    assert.ok(rebound > 1 && rebound < 4);
    for (let step = 0; step < 36; step += 1) race.tick(STEP);
    assert.ok(Math.abs(degrees(car.bodyYaw)) < 0.6);
  }
});

test('releasing far before the exit still sends the car off the road', () => {
  const { race } = fixture();
  race.press();
  advanceUntil(race, () => race.state.hook && race.releaseError() >= -80);
  race.release();
  advanceUntil(race, () => race.state.mode === 'result');
  assert.equal(race.state.score, 0);
});

test('pausing mid-corner freezes the car until the player grips again', () => {
  const { race } = fixture();
  race.press();
  advanceUntil(race, () => race.state.hook && race.releaseError() > -53);
  const before = { ...race.state.car };
  race.pause();
  for (let i = 0; i < 120; i += 1) race.tick(STEP);
  assert.deepEqual(race.state.car, before);
  race.resume();
  for (let i = 0; i < 120; i += 1) race.tick(STEP);
  assert.deepEqual(race.state.car, before);
  race.press();
  advanceUntil(race, () => race.state.bends === 1, followBend);
  assert.equal(race.state.score, 100);
});

test('generated routes stay playable and retire old geometry during long runs', () => {
  for (const seed of [0, 0.3, 0.7, 0.99999]) {
    const { race } = fixture({ seed });
    advanceUntil(race, () => race.state.bends === 100, followBend, 145);
    assert.equal(race.state.streak, 100, `route seed ${seed}`);
    assert.ok(race.state.track.pieces.length <= 20);
  }
});
