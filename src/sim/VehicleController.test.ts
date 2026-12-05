import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CAR_CONFIG, sampleTorqueCurve } from './CarConfig';
import { VehicleController } from './VehicleController';

test('torque curve interpolates smoothly across RPM range', () => {
  const idleTorque = sampleTorqueCurve(DEFAULT_CAR_CONFIG.torqueCurve, 900);
  const peakTorque = sampleTorqueCurve(DEFAULT_CAR_CONFIG.torqueCurve, 4800);
  assert.ok(idleTorque > 80 && idleTorque < 110);
  assert.ok(peakTorque >= 155);
});

test('engine maintains idle around 900 RPM in neutral and revs to redline with throttle', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  for (let i = 0; i < 60; i++) {
    car.step(1 / 60, { throttle: 0, brake: 0, clutch: 0, steer: 0, handbrake: true });
  }
  assert.ok(car.engine.running);
  assert.ok(car.engine.rpm > 820 && car.engine.rpm < 980, `idle rpm was ${car.engine.rpm}`);

  // Rev throttle in neutral
  for (let i = 0; i < 120; i++) {
    car.step(1 / 60, { throttle: 1, brake: 0, clutch: 0, steer: 0, handbrake: true });
  }
  assert.ok(car.engine.rpm > 6000, `revved rpm was ${car.engine.rpm}`);
});

test('shifting into gear without clutch grinds and blocks the shift', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  const outcome = car.shiftUp(0.2); // clutch not pressed enough (< 0.65)
  assert.equal(outcome.success, false);
  assert.equal(outcome.grind, true);
  assert.equal(car.gearbox.currentGear, 'N');
});

test('shifting with clutch pressed succeeds across 1-5 and R', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  assert.equal(car.shiftTo(1, 0.9).success, true);
  assert.equal(car.gearbox.currentGear, 1);

  assert.equal(car.shiftUp(0.95).success, true);
  assert.equal(car.gearbox.currentGear, 2);

  assert.equal(car.shiftTo('N', 0.9).success, true);
  assert.equal(car.shiftTo('R', 0.9).success, true);
  assert.equal(car.gearbox.currentGear, 'R');
});

test('clutch bite point allows smooth creep and launch in 1st gear', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  car.shiftTo(1, 1.0);
  // Hold clutch right in bite zone (0.42) with light throttle and handbrake off
  for (let i = 0; i < 150; i++) {
    car.step(1 / 60, { throttle: 0.35, brake: 0, clutch: 0.42, steer: 0, handbrake: false });
  }
  const tel = car.getTelemetry();
  assert.equal(tel.stalled, false);
  assert.equal(tel.inBiteZone, true);
  assert.ok(tel.speedKmh > 5, `expected car to roll forward smoothly, got ${tel.speedKmh} km/h`);
});

test('dumping clutch aggressively at low RPM in 3rd gear stalls the engine, and ignition restarts it', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  car.shiftTo(3, 1.0);
  // Release clutch immediately to 0 with zero throttle and handbrake engaged
  let stalled = false;
  for (let i = 0; i < 120; i++) {
    const ev = car.step(1 / 60, { throttle: 0, brake: 0, clutch: 0, steer: 0, handbrake: true });
    if (ev.justStalled) stalled = true;
  }
  assert.equal(stalled, true);
  assert.equal(car.engine.stalled, true);
  assert.equal(car.engine.running, false);

  // Restart with ignition (with clutch pressed)
  car.toggleIgnition();
  for (let i = 0; i < 45; i++) {
    car.step(1 / 60, { throttle: 0, brake: 0, clutch: 1, steer: 0, handbrake: true });
  }
  assert.equal(car.engine.running, true);
  assert.equal(car.engine.stalled, false);
  assert.ok(car.engine.rpm >= 700);
});

test('dumping clutch aggressively at low RPM in 1st gear also stalls', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  car.shiftTo(1, 1.0);
  let stalled = false;
  for (let i = 0; i < 120; i++) {
    const ev = car.step(1 / 60, { throttle: 0, brake: 0, clutch: 0, steer: 0, handbrake: false });
    if (ev.justStalled) stalled = true;
  }
  assert.equal(stalled, true);
  assert.equal(car.engine.stalled, true);
});

test('reverse gear moves car backward smoothly from the bite point', () => {
  const car = new VehicleController(DEFAULT_CAR_CONFIG);
  car.shiftTo('R', 1.0);
  for (let i = 0; i < 140; i++) {
    car.step(1 / 60, { throttle: 0.38, brake: 0, clutch: 0.42, steer: 0, handbrake: false });
  }
  assert.equal(car.engine.stalled, false);
  assert.ok(car.forwardSpeedMs < -1.5, `expected negative speed in Reverse, got ${car.forwardSpeedMs}`);
});
