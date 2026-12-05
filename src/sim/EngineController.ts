import { CarConfig, sampleTorqueCurve } from './CarConfig';

/**
 * EngineController.ts
 * Models internal-combustion engine speed (RPM), torque production,
 * rotational inertia, engine braking, starter cranking, and stalling.
 *
 * Interaction with ClutchController & GearboxController:
 * - Engine produces net combustion torque (throttle * curve - engine braking).
 * - ClutchController computes resistive torque from the gearbox/wheels based on
 *   clutch engagement and RPM difference (engineRpm - transmissionInputRpm).
 * - Net torque (engineTorque - clutchLoadTorque) accelerates or decelerates the
 *   crankshaft according to `engineInertia`.
 * - If clutch load drags RPM below `config.stallRpm` while running, the engine stalls!
 */
export interface EngineState {
  running: boolean;
  stalled: boolean;
  starting: boolean;
  starterProgress: number;
  rpm: number;
  producedTorqueNm: number;
  revLimiterActive: boolean;
}

export class EngineController {
  public running = true;
  public stalled = false;
  public starting = false;
  public starterProgress = 0;
  public rpm: number;
  public producedTorqueNm = 0;
  public revLimiterActive = false;

  private readonly config: CarConfig;

  constructor(config: CarConfig, startRunning = true) {
    this.config = config;
    this.running = startRunning;
    this.rpm = startRunning ? config.idleRpm : 0;
  }

  public reset(startRunning = true): void {
    this.running = startRunning;
    this.stalled = false;
    this.starting = false;
    this.starterProgress = 0;
    this.rpm = startRunning ? this.config.idleRpm : 0;
    this.producedTorqueNm = 0;
    this.revLimiterActive = false;
  }

  /**
   * Triggers the ignition button:
   * - If running, shuts engine off cleanly.
   * - If off or stalled, initiates starter motor cranking.
   */
  public toggleIgnition(): 'started_cranking' | 'stopped' {
    if (this.running) {
      this.running = false;
      this.stalled = false;
      this.starting = false;
      this.starterProgress = 0;
      return 'stopped';
    }
    this.starting = true;
    this.stalled = false;
    this.starterProgress = 0;
    return 'started_cranking';
  }

  /**
   * Forces immediate start (used when starter finishes or in helper presets).
   */
  public startImmediate(): void {
    this.running = true;
    this.stalled = false;
    this.starting = false;
    this.starterProgress = 0;
    this.rpm = this.config.idleRpm;
  }

  /**
   * Advances engine RPM by `dt` seconds given driver throttle (0..1) and
   * resistive load torque from the clutch (positive slows engine down).
   * Returns `{ justStalled, justStarted }`.
   */
  public step(
    dt: number,
    throttleInput: number,
    clutchLoadTorqueNm: number
  ): { justStalled: boolean; justStarted: boolean } {
    let justStalled = false;
    let justStarted = false;
    const throttle = Math.max(0, Math.min(1, throttleInput));

    if (this.starting) {
      this.starterProgress += dt / Math.max(0.1, this.config.starterTimeSec);
      const crankRpm = 280 + 520 * Math.min(1, this.starterProgress);
      this.rpm += (crankRpm - this.rpm) * Math.min(1, dt * 14);
      this.producedTorqueNm = 0;

      if (this.starterProgress >= 1) {
        this.starting = false;
        this.running = true;
        this.stalled = false;
        this.rpm = Math.max(this.rpm, this.config.starterTargetRpm);
        justStarted = true;
      }
      return { justStalled, justStarted };
    }

    if (!this.running) {
      // Engine is off or stalled: spin down smoothly via internal compression friction
      const dragNm = (this.rpm / 1000) * this.config.engineBrakeCoeff * 2.2;
      const netTorque = -dragNm - clutchLoadTorqueNm;
      const radPerSecDelta = (netTorque / this.config.engineInertia) * dt;
      const rpmDelta = (radPerSecDelta * 60) / (2 * Math.PI);
      this.rpm = Math.max(0, this.rpm + rpmDelta);
      this.producedTorqueNm = 0;
      this.revLimiterActive = false;
      return { justStalled, justStarted };
    }

    // Soft fuel cut above redline/maxRpm
    this.revLimiterActive = this.rpm >= this.config.redlineRpm + 250;
    const effectiveThrottle = this.revLimiterActive ? 0 : throttle;

    // 1. Peak combustion torque from curve
    const maxCurveTorque = sampleTorqueCurve(this.config.torqueCurve, this.rpm);

    // 2. Idle air control valve: stabilizes unloaded idle right around 900 RPM,
    //    but caps assist torque so dumping the clutch without gas still stalls!
    let idleAssist = 0;
    if (this.rpm < this.config.idleRpm + 120 && effectiveThrottle < 0.15) {
      const deficit = Math.max(0, this.config.idleRpm + 28 - this.rpm);
      idleAssist = Math.min(0.22, deficit * 0.0028) * this.config.idleControlGain * 2.1;
    }

    // 3. Engine braking (pumping & friction losses when throttle is closed)
    const throttleResponse = effectiveThrottle > 0 ? Math.pow(effectiveThrottle, 0.72) : 0;
    const closedThrottleFactor = 1 - Math.min(1, effectiveThrottle * 2.5);
    const engineBrakeNm =
      (this.rpm / 1000) * this.config.engineBrakeCoeff * (0.35 + 0.65 * closedThrottleFactor);

    const driveTorqueNm = maxCurveTorque * Math.min(1, throttleResponse + idleAssist);
    const netEngineTorqueNm = driveTorqueNm - engineBrakeNm;
    this.producedTorqueNm = netEngineTorqueNm;

    // 4. Integrate crankshaft angular velocity: dOmega/dt = (T_net - T_clutch) / I
    const totalTorque = netEngineTorqueNm - clutchLoadTorqueNm;
    const radPerSecDelta = (totalTorque / this.config.engineInertia) * dt;
    const rpmDelta = (radPerSecDelta * 60) / (2 * Math.PI);

    this.rpm = Math.max(0, Math.min(this.config.maxRpm, this.rpm + rpmDelta));

    // 5. Stall check: if loaded down below stallRpm, engine dies!
    if (this.rpm < this.config.stallRpm) {
      this.running = false;
      this.stalled = true;
      this.producedTorqueNm = 0;
      justStalled = true;
    }

    return { justStalled, justStarted };
  }

  public getState(): EngineState {
    return {
      running: this.running,
      stalled: this.stalled,
      starting: this.starting,
      starterProgress: this.starterProgress,
      rpm: this.rpm,
      producedTorqueNm: this.producedTorqueNm,
      revLimiterActive: this.revLimiterActive,
    };
  }
}
