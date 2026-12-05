import { CarConfig, DEFAULT_CAR_CONFIG, GearId } from './CarConfig';
import { ClutchController } from './ClutchController';
import { EngineController } from './EngineController';
import { GearboxController, ShiftOutcome } from './GearboxController';

/**
 * VehicleController.ts
 * Integrates EngineController, ClutchController, GearboxController,
 * tire longitudinal/lateral forces, braking, handbrake, speed-sensitive steering,
 * and suspension pitch/roll into a deterministic physics step.
 */
export interface VehicleInputs {
  throttle: number; // 0..1
  brake: number; // 0..1
  clutch: number; // 0 (released/engaged) .. 1 (pressed/disengaged)
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
}

export interface VehicleEvents {
  justStalled: boolean;
  justStarted: boolean;
  justGrinded: boolean;
  justShifted: boolean;
}

export interface VehicleTelemetry {
  x: number;
  z: number;
  headingRad: number;
  speedMs: number;
  speedKmh: number;
  rpm: number;
  gear: GearId;
  clutchPedal: number;
  clutchEngagement: number;
  inBiteZone: boolean;
  throttle: number;
  brake: number;
  handbrake: boolean;
  running: boolean;
  stalled: boolean;
  starting: boolean;
  revLimiter: boolean;
  shudder: number;
  grindActive: boolean;
  shiftUpHint: boolean;
  steerAngleRad: number;
  wheelRotationRad: number;
  pitchRad: number;
  rollRad: number;
  distanceM: number;
  stallCount: number;
}

export class VehicleController {
  public readonly config: CarConfig;
  public readonly engine: EngineController;
  public readonly clutch: ClutchController;
  public readonly gearbox: GearboxController;

  // World pose & kinematics (Three.js right-handed: -Z is initial forward)
  public x = 0;
  public z = 0;
  public headingRad = 0; // 0 faces -Z
  public forwardSpeedMs = 0; // signed speed along car forward axis
  public lateralSpeedMs = 0;
  public steerAngleRad = 0;
  public wheelRotationRad = 0;
  public pitchRad = 0;
  public rollRad = 0;
  public distanceM = 0;
  public stallCount = 0;

  // Latest state snapshots
  public lastClutchEngagement = 1;
  public lastInBiteZone = false;
  public lastShudder = 0;
  public handbrake = true; // Parked with handbrake engaged on spawn

  private prevThrottle = 0;
  private prevBrake = 0;
  private prevClutch = 0;

  // Road half-width boundary for Stage 1 flat proving-ground road
  public roadHalfWidthM = 11.5;

  constructor(config: CarConfig = DEFAULT_CAR_CONFIG) {
    this.config = config;
    this.engine = new EngineController(config, true);
    this.clutch = new ClutchController(config);
    this.gearbox = new GearboxController(config, 'N');
  }

  public reset(): void {
    this.x = 0;
    this.z = 0;
    this.headingRad = 0;
    this.forwardSpeedMs = 0;
    this.lateralSpeedMs = 0;
    this.steerAngleRad = 0;
    this.wheelRotationRad = 0;
    this.pitchRad = 0;
    this.rollRad = 0;
    this.distanceM = 0;
    this.stallCount = 0;
    this.handbrake = true;
    this.lastClutchEngagement = 1;
    this.lastInBiteZone = false;
    this.lastShudder = 0;
    this.engine.reset(true);
    this.gearbox.reset();
  }

  public toggleIgnition(): 'started_cranking' | 'stopped' {
    return this.engine.toggleIgnition();
  }

  public toggleHandbrake(): boolean {
    this.handbrake = !this.handbrake;
    return this.handbrake;
  }

  public setHandbrake(engaged: boolean): void {
    this.handbrake = engaged;
  }

  public shiftUp(clutchPedal: number): ShiftOutcome {
    return this.gearbox.shiftUp(clutchPedal, this.forwardSpeedMs);
  }

  public shiftDown(clutchPedal: number): ShiftOutcome {
    return this.gearbox.shiftDown(clutchPedal, this.forwardSpeedMs);
  }

  public shiftTo(gear: GearId, clutchPedal: number): ShiftOutcome {
    return this.gearbox.attemptShift(gear, clutchPedal, this.forwardSpeedMs);
  }

  /**
   * Advances vehicle + drivetrain physics using fixed substeps for stability
   * (clutch-engine coupling can be stiff at high gear ratios).
   */
  public step(dt: number, inputs: VehicleInputs): VehicleEvents {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    const substeps = 4;
    const subDt = clampedDt / substeps;

    const events: VehicleEvents = {
      justStalled: false,
      justStarted: false,
      justGrinded: false,
      justShifted: false,
    };

    this.handbrake = inputs.handbrake;
    this.prevThrottle = Math.max(0, Math.min(1, inputs.throttle));
    this.prevBrake = Math.max(0, Math.min(1, inputs.brake));
    this.prevClutch = Math.max(0, Math.min(1, inputs.clutch));

    const prevGrind = this.gearbox.grindTimer;
    this.gearbox.tickTimers(clampedDt);
    if (prevGrind === 0 && this.gearbox.grindTimer > 0) {
      events.justGrinded = true;
    }

    // Smooth steering with speed-sensitive reduction
    const absSpeed = Math.abs(this.forwardSpeedMs);
    const maxSteerDeg =
      this.config.maxSteerAngleDeg / (1 + absSpeed * this.config.steerSpeedReduction);
    const targetSteerRad =
      -Math.max(-1, Math.min(1, inputs.steer)) * (maxSteerDeg * Math.PI) / 180;
    const steerAlpha = 1 - Math.exp(-this.config.steerRateRadPerSec * 2.5 * clampedDt);
    this.steerAngleRad += (targetSteerRad - this.steerAngleRad) * steerAlpha;

    let netLongitudinalAccel = 0;

    for (let i = 0; i < substeps; i++) {
      if (subDt <= 0) break;

      // 1. Convert current road velocity to wheel & gearbox input shaft RPM
      const wheelOmega = this.forwardSpeedMs / this.config.wheelRadiusM;
      const inputShaftRpm = this.gearbox.wheelOmegaToInputShaftRpm(wheelOmega);

      // 2. Evaluate clutch coupling & slip torque
      const clutchResult = this.clutch.step(
        this.prevClutch,
        this.engine.rpm,
        inputShaftRpm,
        this.gearbox.isNeutral(),
        this.engine.running
      );
      this.lastClutchEngagement = clutchResult.engagement;
      this.lastInBiteZone = clutchResult.inBiteZone;
      this.lastShudder = clutchResult.shudderIntensity;

      // 3. Step engine with resistive load from clutch
      //    When in Reverse, torque at engine crankshaft still resists positive engine spin
      //    proportionally to slip direction.
      const gearRatio = this.gearbox.getTotalRatio();
      const engineLoad = this.gearbox.isNeutral()
        ? 0
        : clutchResult.engineLoadTorqueNm;

      const engEv = this.engine.step(subDt, this.prevThrottle, engineLoad);
      if (engEv.justStalled) {
        events.justStalled = true;
        this.stallCount += 1;
      }
      if (engEv.justStarted) {
        events.justStarted = true;
      }

      // 4. Wheel drive force from gearbox output torque
      //    During a gear grind penalty, drive force drops momentarily.
      const grindFactor = this.gearbox.grindTimer > 0 ? 0.25 : 1;
      const wheelTorqueNm =
        clutchResult.transmittedTorqueNm *
        gearRatio *
        this.config.drivetrainEfficiency *
        grindFactor;
      const rawDriveForceN = wheelTorqueNm / this.config.wheelRadiusM;

      // Tire longitudinal traction limit (simplified pacejka cap)
      const normalForceN = this.config.massKg * 9.81;
      const maxTireForceN = normalForceN * this.config.tireLongitudinalGrip * 0.65;
      const driveForceN = Math.max(-maxTireForceN, Math.min(maxTireForceN, rawDriveForceN));

      // 5. Aerodynamic drag & rolling resistance
      const aeroForceN =
        0.5 *
        1.225 *
        this.config.aeroDragCoeff *
        this.config.frontalAreaM2 *
        this.forwardSpeedMs *
        Math.abs(this.forwardSpeedMs);

      let resistForceN = aeroForceN;
      if (Math.abs(this.forwardSpeedMs) > 0.02) {
        resistForceN +=
          Math.sign(this.forwardSpeedMs) *
          normalForceN *
          this.config.rollingResistanceCoeff;
      }

      // 6. Service brakes + Handbrake
      const brakeTotalN =
        this.prevBrake * this.config.maxBrakeForceN +
        (this.handbrake ? this.config.handbrakeForceN : 0);

      // Static vs kinetic braking around zero velocity to prevent jitter at standstill
      const netBeforeBrakeN = driveForceN - resistForceN;
      let totalForceN = netBeforeBrakeN;

      if (Math.abs(this.forwardSpeedMs) < 0.08 && brakeTotalN > Math.abs(netBeforeBrakeN)) {
        // Hold car stationary when brakes overcome drive force at crawl
        this.forwardSpeedMs = 0;
        totalForceN = 0;
      } else if (Math.abs(this.forwardSpeedMs) > 0.005) {
        totalForceN -= Math.sign(this.forwardSpeedMs) * brakeTotalN;
      } else if (brakeTotalN > 0 && Math.abs(netBeforeBrakeN) <= brakeTotalN) {
        totalForceN = 0;
      }

      const accel = totalForceN / this.config.massKg;
      netLongitudinalAccel += accel / substeps;

      const prevSpeed = this.forwardSpeedMs;
      this.forwardSpeedMs += accel * subDt;

      // Prevent brake force from reversing the car past zero
      if (
        brakeTotalN > 0 &&
        Math.abs(driveForceN) < brakeTotalN &&
        prevSpeed !== 0 &&
        Math.sign(prevSpeed) !== Math.sign(this.forwardSpeedMs)
      ) {
        this.forwardSpeedMs = 0;
      }

      // 7. Bicycle steering kinematics + handbrake yaw effect
      const angularRate =
        absSpeed > 0.05
          ? (this.forwardSpeedMs / this.config.wheelbaseM) *
            Math.tan(this.steerAngleRad) *
            (this.handbrake ? 1.25 : 1.0)
          : 0;

      this.headingRad += angularRate * subDt;

      // In Three.js: headingRad = 0 points along -Z, +heading turns left (CCW around +Y)
      const forwardX = -Math.sin(this.headingRad);
      const forwardZ = -Math.cos(this.headingRad);

      this.x += forwardX * this.forwardSpeedMs * subDt;
      this.z += forwardZ * this.forwardSpeedMs * subDt;

      // Keep car safely within Stage 1 flat proving-ground apron boundaries
      const maxLateral = this.roadHalfWidthM * 2.2;
      if (this.x > maxLateral) {
        this.x = maxLateral;
        this.forwardSpeedMs *= 0.85;
      } else if (this.x < -maxLateral) {
        this.x = -maxLateral;
        this.forwardSpeedMs *= 0.85;
      }

      this.distanceM += Math.abs(this.forwardSpeedMs) * subDt;
      this.wheelRotationRad += (this.forwardSpeedMs / this.config.wheelRadiusM) * subDt;
    }

    // 8. Suspension visual pitch (squat/dive) & roll
    const targetPitch =
      netLongitudinalAccel >= 0
        ? -netLongitudinalAccel * this.config.pitchAccelGain
        : -netLongitudinalAccel * this.config.pitchBrakeGain;
    const lateralAccel =
      absSpeed > 0.5
        ? (this.forwardSpeedMs * this.forwardSpeedMs * Math.tan(this.steerAngleRad)) /
          this.config.wheelbaseM
        : 0;
    const targetRoll = lateralAccel * this.config.rollCornerGain;

    const suspAlpha = 1 - Math.exp(-10 * clampedDt);
    this.pitchRad += (Math.max(-0.06, Math.min(0.06, targetPitch)) - this.pitchRad) * suspAlpha;
    this.rollRad += (Math.max(-0.08, Math.min(0.08, targetRoll)) - this.rollRad) * suspAlpha;

    return events;
  }

  public getTelemetry(): VehicleTelemetry {
    const gear = this.gearbox.currentGear;
    const shiftUpHint =
      this.engine.running &&
      typeof gear === 'number' &&
      gear < 5 &&
      this.engine.rpm >= 3200 &&
      this.prevThrottle > 0.25;

    return {
      x: this.x,
      z: this.z,
      headingRad: this.headingRad,
      speedMs: this.forwardSpeedMs,
      speedKmh: Math.abs(this.forwardSpeedMs) * 3.6,
      rpm: this.engine.rpm,
      gear,
      clutchPedal: this.prevClutch,
      clutchEngagement: this.lastClutchEngagement,
      inBiteZone: this.lastInBiteZone,
      throttle: this.prevThrottle,
      brake: this.prevBrake,
      handbrake: this.handbrake,
      running: this.engine.running,
      stalled: this.engine.stalled,
      starting: this.engine.starting,
      revLimiter: this.engine.revLimiterActive,
      shudder: this.lastShudder,
      grindActive: this.gearbox.grindTimer > 0,
      shiftUpHint,
      steerAngleRad: this.steerAngleRad,
      wheelRotationRad: this.wheelRotationRad,
      pitchRad: this.pitchRad,
      rollRad: this.rollRad,
      distanceM: this.distanceM,
      stallCount: this.stallCount,
    };
  }
}
