import { CarConfig, GearId } from './CarConfig';

/**
 * GearboxController.ts
 * Manages gear selection (R, N, 1..5), clutch-gated shifting, gear-grind penalties,
 * and torque/RPM ratio conversion between the clutch and drive wheels.
 */
export interface ShiftOutcome {
  success: boolean;
  grind: boolean;
  previousGear: GearId;
  currentGear: GearId;
}

export class GearboxController {
  public currentGear: GearId = 'N';
  public grindTimer = 0;

  private readonly config: CarConfig;

  constructor(config: CarConfig, initialGear: GearId = 'N') {
    this.config = config;
    this.currentGear = initialGear;
  }

  public reset(): void {
    this.currentGear = 'N';
    this.grindTimer = 0;
  }

  public isNeutral(): boolean {
    return this.currentGear === 'N';
  }

  public getGearRatio(gear: GearId = this.currentGear): number {
    return this.config.gearRatios[gear] ?? 0;
  }

  public getTotalRatio(gear: GearId = this.currentGear): number {
    return this.getGearRatio(gear) * this.config.finalDrive;
  }

  /**
   * Computes gearbox input shaft RPM from wheel angular speed (rad/s).
   * Used by ClutchController to couple engine RPM to road speed.
   */
  public wheelOmegaToInputShaftRpm(wheelOmegaRadPerSec: number): number {
    if (this.isNeutral()) return 0;
    const wheelRpm = (wheelOmegaRadPerSec * 60) / (2 * Math.PI);
    return wheelRpm * this.getTotalRatio();
  }

  /**
   * Attempts to shift to `targetGear`.
   * Shifting into any active gear (1..5 or R) requires pressing the clutch pedal
   * past `config.clutchRequiredToShift`. Pulling out into Neutral is allowed
   * even with lighter clutch, though still smoother with clutch.
   */
  public attemptShift(
    targetGear: GearId,
    clutchPedal: number,
    forwardSpeedMs = 0
  ): ShiftOutcome {
    const previousGear = this.currentGear;
    if (targetGear === previousGear) {
      return { success: true, grind: false, previousGear, currentGear: this.currentGear };
    }

    // Prevent slamming into Reverse while moving forward at speed
    if (targetGear === 'R' && forwardSpeedMs > 1.8) {
      this.grindTimer = this.config.grindPenaltySec;
      return { success: false, grind: true, previousGear, currentGear: this.currentGear };
    }

    // Shifting into an engaged gear requires clutch pressed
    const needsClutch = targetGear !== 'N';
    if (needsClutch && clutchPedal < this.config.clutchRequiredToShift) {
      this.grindTimer = this.config.grindPenaltySec;
      return { success: false, grind: true, previousGear, currentGear: this.currentGear };
    }

    this.currentGear = targetGear;
    return { success: true, grind: false, previousGear, currentGear: this.currentGear };
  }

  public shiftUp(clutchPedal: number, forwardSpeedMs = 0): ShiftOutcome {
    const idx = this.config.gearOrder.indexOf(this.currentGear);
    const nextIdx = Math.min(this.config.gearOrder.length - 1, idx + 1);
    return this.attemptShift(this.config.gearOrder[nextIdx], clutchPedal, forwardSpeedMs);
  }

  public shiftDown(clutchPedal: number, forwardSpeedMs = 0): ShiftOutcome {
    const idx = this.config.gearOrder.indexOf(this.currentGear);
    const prevIdx = Math.max(0, idx - 1);
    return this.attemptShift(this.config.gearOrder[prevIdx], clutchPedal, forwardSpeedMs);
  }

  public tickTimers(dt: number): void {
    if (this.grindTimer > 0) {
      this.grindTimer = Math.max(0, this.grindTimer - dt);
    }
  }
}
