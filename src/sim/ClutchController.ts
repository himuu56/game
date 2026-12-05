import { CarConfig } from './CarConfig';

/**
 * ClutchController.ts
 * Models the friction clutch between the engine flywheel and gearbox input shaft.
 *
 * Pedal convention:
 * - pedal = 1.0 -> fully pressed (disengaged, 0% torque transfer)
 * - pedal = 0.0 -> fully released (engaged, 100% torque transfer)
 *
 * Bite point behavior:
 * - Between `config.biteStart` (~0.58) and `config.biteEnd` (~0.24), engagement ramps
 *   smoothly using a cubic curve so drivers can hold the car in the bite zone for
 *   controlled slow-speed launches without stalling.
 */
export interface ClutchResult {
  engagement: number; // 0 (open) .. 1 (locked)
  inBiteZone: boolean;
  transmittedTorqueNm: number; // Positive = drives wheels forward (in fwd gear)
  engineLoadTorqueNm: number; // Resistive torque felt by engine crankshaft
  shudderIntensity: number; // 0..1 shudder when grabbing too hard at low RPM
  slipRpm: number;
}

export class ClutchController {
  private readonly config: CarConfig;

  constructor(config: CarConfig) {
    this.config = config;
  }

  /**
   * Maps raw pedal position (0 = released, 1 = pressed) to friction engagement (0..1).
   */
  public computeEngagement(pedalPosition: number): {
    engagement: number;
    inBiteZone: boolean;
  } {
    const pedal = Math.max(0, Math.min(1, pedalPosition));
    if (pedal >= this.config.biteStart) {
      return { engagement: 0, inBiteZone: false };
    }
    if (pedal <= this.config.biteEnd) {
      return { engagement: 1, inBiteZone: false };
    }
    // Normalized progress through the bite zone: 0 at biteStart, 1 at biteEnd
    const span = Math.max(0.01, this.config.biteStart - this.config.biteEnd);
    const t = (this.config.biteStart - pedal) / span;
    // Progressive friction spring curve: gentle initial grab in bite zone (0.30-0.55),
    // ramping sharply to full clamp torque near lockup.
    const smooth = t * t * (3 - 2 * t);
    const engagement = Math.pow(smooth, 1.85);
    return { engagement, inBiteZone: true };
  }

  /**
   * Calculates torque transferred across the clutch plates based on RPM differential
   * between engine flywheel and gearbox input shaft.
   */
  public step(
    pedalPosition: number,
    engineRpm: number,
    inputShaftRpm: number,
    inNeutral: boolean,
    engineRunning: boolean
  ): ClutchResult {
    const { engagement, inBiteZone } = this.computeEngagement(pedalPosition);

    if (inNeutral || engagement <= 0.001) {
      return {
        engagement,
        inBiteZone,
        transmittedTorqueNm: 0,
        engineLoadTorqueNm: 0,
        shudderIntensity: 0,
        slipRpm: Math.abs(engineRpm),
      };
    }

    // Signed slip: positive when engine spins faster than gearbox input shaft
    const slipRpm = engineRpm - inputShaftRpm;
    const absSlip = Math.abs(slipRpm);

    // Visco-friction clutch coupling: reaches full capacity within ~350 RPM slip
    const maxCap = engagement * this.config.maxClutchTorqueNm;
    const slipFactor = Math.tanh(slipRpm / 160);
    const transmittedTorqueNm = maxCap * slipFactor;

    // Engine feels equal and opposite reaction torque (plus minor drag when stalled/off)
    const engineLoadTorqueNm = transmittedTorqueNm;

    // Shudder occurs when engaging heavily while engine is struggling near/below shudder threshold
    let shudderIntensity = 0;
    if (
      engineRunning &&
      engagement > 0.45 &&
      engineRpm < this.config.shudderRpmThreshold &&
      absSlip > 180
    ) {
      const rpmRatio =
        1 - Math.max(0, engineRpm - this.config.stallRpm) /
        Math.max(1, this.config.shudderRpmThreshold - this.config.stallRpm);
      shudderIntensity = Math.min(
        this.config.shudderMaxIntensity,
        rpmRatio * engagement * Math.min(1, absSlip / 550)
      );
    }

    return {
      engagement,
      inBiteZone,
      transmittedTorqueNm,
      engineLoadTorqueNm,
      shudderIntensity,
      slipRpm: absSlip,
    };
  }
}
