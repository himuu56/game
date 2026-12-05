/**
 * CarConfig.ts
 * Single centralized configuration for all tunable vehicle, engine, clutch,
 * gearbox, and tire physics parameters (equivalent to a CarConfig ScriptableObject).
 */

export type GearId = 'R' | 'N' | 1 | 2 | 3 | 4 | 5;

export interface TorquePoint {
  rpm: number;
  torqueNm: number;
}

export interface CarConfig {
  name: string;
  // Engine parameters
  idleRpm: number;
  stallRpm: number;
  redlineRpm: number;
  maxRpm: number;
  starterTargetRpm: number;
  starterTimeSec: number;
  engineInertia: number; // kg*m^2 equivalent rotational inertia
  engineBrakeCoeff: number; // Nm per 1000 RPM of closed-throttle drag
  idleControlGain: number; // ECU idle-air valve assist near idle
  torqueCurve: TorquePoint[];

  // Clutch parameters (pedal: 0 = fully released/engaged, 1 = fully pressed/disengaged)
  biteStart: number; // Engagement begins around 0.55 when releasing from 1 -> 0
  biteEnd: number; // Full lockup approached below 0.25
  maxClutchTorqueNm: number;
  shudderRpmThreshold: number;
  shudderMaxIntensity: number;

  // Gearbox parameters
  gearOrder: GearId[];
  gearRatios: Record<GearId, number>;
  finalDrive: number;
  drivetrainEfficiency: number;
  clutchRequiredToShift: number; // Minimum clutch pedal press (0..1) required to shift into gear
  grindPenaltySec: number;

  // Vehicle & Tire parameters
  massKg: number;
  wheelRadiusM: number;
  wheelbaseM: number;
  trackWidthM: number;
  drivetrainLayout: 'FWD' | 'RWD';
  maxSteerAngleDeg: number;
  steerSpeedReduction: number; // Reduces max steer angle at higher speeds
  steerRateRadPerSec: number;
  rollingResistanceCoeff: number;
  aeroDragCoeff: number;
  frontalAreaM2: number;
  maxBrakeForceN: number;
  handbrakeForceN: number;
  tireLongitudinalGrip: number;
  tireLateralGrip: number;

  // Suspension visual dynamics (pitch/roll)
  pitchAccelGain: number;
  pitchBrakeGain: number;
  rollCornerGain: number;
}

export const DEFAULT_CAR_CONFIG: CarConfig = {
  name: '1.6L Street Hatch',

  // Engine
  idleRpm: 900,
  stallRpm: 500,
  redlineRpm: 6500,
  maxRpm: 7200,
  starterTargetRpm: 950,
  starterTimeSec: 0.42,
  engineInertia: 0.28,
  engineBrakeCoeff: 9.0,
  idleControlGain: 0.42,
  // Realistic naturally-aspirated 1.6L inline-4 torque curve (Nm vs RPM)
  torqueCurve: [
    { rpm: 0, torqueNm: 22 },
    { rpm: 500, torqueNm: 68 },
    { rpm: 900, torqueNm: 105 },
    { rpm: 1500, torqueNm: 125 },
    { rpm: 2500, torqueNm: 142 },
    { rpm: 3800, torqueNm: 156 },
    { rpm: 4800, torqueNm: 162 },
    { rpm: 5800, torqueNm: 152 },
    { rpm: 6500, torqueNm: 134 },
    { rpm: 7200, torqueNm: 60 },
  ],

  // Clutch: pedal 1 = fully pressed (0% coupled), pedal 0 = released (100% coupled)
  // Bite zone sits around 0.28 - 0.58 pedal travel for tactile starts.
  biteStart: 0.58,
  biteEnd: 0.24,
  maxClutchTorqueNm: 280,
  shudderRpmThreshold: 1120,
  shudderMaxIntensity: 1.0,

  // 5-Speed Manual + Reverse + Neutral
  gearOrder: ['R', 'N', 1, 2, 3, 4, 5],
  gearRatios: {
    R: -3.45,
    N: 0,
    1: 3.58,
    2: 2.04,
    3: 1.38,
    4: 1.03,
    5: 0.81,
  },
  finalDrive: 3.94,
  drivetrainEfficiency: 0.9,
  clutchRequiredToShift: 0.65,
  grindPenaltySec: 0.48,

  // Chassis & Tires
  massKg: 1180,
  wheelRadiusM: 0.31,
  wheelbaseM: 2.56,
  trackWidthM: 1.54,
  drivetrainLayout: 'FWD',
  maxSteerAngleDeg: 34,
  steerSpeedReduction: 0.025,
  steerRateRadPerSec: 3.4,
  rollingResistanceCoeff: 0.015,
  aeroDragCoeff: 0.31,
  frontalAreaM2: 2.15,
  maxBrakeForceN: 9200,
  handbrakeForceN: 7200,
  tireLongitudinalGrip: 1.05,
  tireLateralGrip: 1.15,

  // Visual suspension response
  pitchAccelGain: 0.0085,
  pitchBrakeGain: 0.011,
  rollCornerGain: 0.014,
};

/**
 * Evaluates the engine's peak available torque (Nm) at a given RPM
 * by linearly interpolating the configured torque curve.
 */
export function sampleTorqueCurve(curve: TorquePoint[], rpm: number): number {
  if (curve.length === 0) return 0;
  if (rpm <= curve[0].rpm) return curve[0].torqueNm;
  const last = curve[curve.length - 1];
  if (rpm >= last.rpm) return last.torqueNm;

  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i];
    const b = curve[i + 1];
    if (rpm >= a.rpm && rpm <= b.rpm) {
      const t = (rpm - a.rpm) / Math.max(1, b.rpm - a.rpm);
      return a.torqueNm + (b.torqueNm - a.torqueNm) * t;
    }
  }
  return last.torqueNm;
}
