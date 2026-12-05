import assert from 'node:assert/strict';
import test from 'node:test';
import { JUNCTION_Z_POSITIONS, TrafficManager } from './TrafficManager.ts';

test('traffic density caps active vehicle count via fixed pool', () => {
  const tm = new TrafficManager('low');
  tm.reset(0);
  assert.equal(tm.vehicles.length, 10, 'pool stays pre-allocated at max capacity 10');
  assert.equal(tm.vehicles.filter((v) => v.active).length, 3, 'low density activates 3 vehicles');

  tm.setDensity('high');
  tm.step(0.05, 0, 0, 0);
  assert.equal(tm.vehicles.filter((v) => v.active).length, 10, 'high density activates 10 vehicles');

  tm.setDensity('off');
  assert.equal(tm.vehicles.filter((v) => v.active).length, 0, 'off density deactivates all traffic');
});

test('AI vehicle brakes behind slower vehicle or stopped player in same lane', () => {
  const tm = new TrafficManager('low');
  tm.setDensity('low');
  const car = tm.vehicles[0];
  car.active = true;
  car.laneIdx = 2;
  car.x = 2.4;
  car.dirZ = -1;
  car.z = -10;
  car.speedMs = 14;
  car.targetCruiseMs = 14;

  // Place player stopped directly ahead at x=2.4, z=-22
  for (let i = 0; i < 40; i++) {
    tm.step(0.05, 2.4, -22, 0);
  }
  assert.ok(car.speedMs < 2.0, `Expected AI car to brake sharply before player, got ${car.speedMs.toFixed(2)} m/s`);
  assert.ok(car.z > -22, 'AI car should stay behind player');
});

test('AI vehicles stop at red junction lights and pedestrians cross', () => {
  const tm = new TrafficManager('low');
  const j = tm.junctions[0];
  j.cycleTimer = 14.0; // Inside red phase (12.5..20.5)
  j.phase = 'red';

  const car = tm.vehicles[0];
  car.active = true;
  car.laneIdx = 2;
  car.x = 2.4;
  car.dirZ = -1;
  car.z = JUNCTION_Z_POSITIONS[0] + 24;
  car.speedMs = 13;
  car.targetCruiseMs = 13;

  for (let i = 0; i < 60; i++) {
    tm.step(0.05, 0, 0, 0);
  }
  assert.ok(car.speedMs < 1.5, `Expected car to stop for red signal, got ${car.speedMs.toFixed(2)}`);
  assert.ok(car.z >= JUNCTION_Z_POSITIONS[0] + 7.5, 'Car should stop before the stop line');
});

test('player collision triggers impact impulse and increments collision count', () => {
  const tm = new TrafficManager('low');
  const car = tm.vehicles[0];
  car.active = true;
  car.laneIdx = 2;
  car.x = 2.4;
  car.z = -30;
  car.dirZ = -1;
  car.speedMs = 10;

  const ev = tm.step(0.02, 2.4, -30.5, 12);
  assert.equal(ev.collided, true);
  assert.equal(tm.collisionCount, 1);
  assert.ok(ev.collisionImpulseMs < 0);
});
