import { getTrafficCap, TrafficDensity } from '../scene/VisualSettings';

/**
 * TrafficManager.ts
 * Pure TypeScript, zero-DOM pooled AI traffic, signalized junctions,
 * zebra crosswalk pedestrians, and player collision detection.
 */

export type TrafficVehicleKind = 'sedan' | 'hatchback' | 'rickshaw' | 'truck' | 'motorbike';
export type SignalPhase = 'green' | 'yellow' | 'red';

export interface TrafficVehicle {
  id: number;
  active: boolean;
  kind: TrafficVehicleKind;
  colorHex: number;
  x: number;
  z: number;
  laneIdx: number; // 0,1 = oncoming (+Z), 2,3 = forward (-Z)
  dirZ: -1 | 1; // -1 = heading -Z (with player), +1 = heading +Z (oncoming)
  speedMs: number;
  targetCruiseMs: number;
  braking: boolean;
  indicator: 'off' | 'left' | 'right';
  honkCooldown: number;
  passByTriggered: boolean;
  halfW: number;
  halfL: number;
  wheelRotRad: number;
}

export interface JunctionState {
  id: number;
  z: number; // Junction center Z
  cycleTimer: number;
  phase: SignalPhase; // Main road phase
}

export interface PedestrianAgent {
  id: number;
  active: boolean;
  junctionId: number;
  x: number;
  z: number;
  dirX: -1 | 1;
  walkPhase: number;
  crossing: boolean;
}

export interface TrafficStepEvents {
  collisionImpulseMs: number;
  collided: boolean;
  redLightViolation: boolean;
  pedestrianWarning: boolean;
  honkDistanceM: number | null;
  passByRelSpeedMs: number | null;
}

// 4-lane road layout: 2 oncoming (+Z) lanes on left, 2 forward (-Z) lanes on right
export const ROAD_LANES = [
  { x: -5.4, dirZ: 1 as const },
  { x: -2.4, dirZ: 1 as const },
  { x: 2.4, dirZ: -1 as const },
  { x: 5.4, dirZ: -1 as const },
];

export const JUNCTION_Z_POSITIONS = [-140, -340, -540, -740];

const VEHICLE_SPECS: Record<
  TrafficVehicleKind,
  { halfW: number; halfL: number; minSpeed: number; maxSpeed: number }
> = {
  sedan: { halfW: 0.9, halfL: 2.15, minSpeed: 11.5, maxSpeed: 16.0 },
  hatchback: { halfW: 0.85, halfL: 1.9, minSpeed: 11.0, maxSpeed: 15.5 },
  rickshaw: { halfW: 0.68, halfL: 1.35, minSpeed: 7.5, maxSpeed: 10.5 },
  truck: { halfW: 1.05, halfL: 2.8, minSpeed: 9.0, maxSpeed: 12.5 },
  motorbike: { halfW: 0.36, halfL: 1.05, minSpeed: 12.5, maxSpeed: 18.0 },
};

const VEHICLE_KINDS: TrafficVehicleKind[] = [
  'sedan',
  'hatchback',
  'rickshaw',
  'truck',
  'motorbike',
];

const VEHICLE_COLORS: Record<TrafficVehicleKind, number[]> = {
  sedan: [0x3b4d66, 0x737d8c, 0x26423d, 0x6b2c2c],
  hatchback: [0x2e5266, 0x6c757d, 0x4f355c, 0x7a4224],
  rickshaw: [0xd99b1e, 0x236b43], // Classic yellow & green auto-rickshaws
  truck: [0x94a3b8, 0x3b5978, 0x7c5b3e],
  motorbike: [0x1f2937, 0x8f2424, 0x2563eb],
};

// Cycle timings: 10s green, 2.5s yellow, 8s red = 20.5s total
const GREEN_SEC = 10.0;
const YELLOW_SEC = 2.5;
const RED_SEC = 8.0;
const CYCLE_TOTAL = GREEN_SEC + YELLOW_SEC + RED_SEC;

export class TrafficManager {
  public readonly vehicles: TrafficVehicle[] = [];
  public readonly junctions: JunctionState[] = [];
  public readonly pedestrians: PedestrianAgent[] = [];

  public density: TrafficDensity = 'medium';
  public collisionCount = 0;
  public violationCount = 0;

  private seed = 9187;
  private collisionCooldown = 0;
  private violationCooldown = 0;
  private elapsedSec = 0;

  constructor(density: TrafficDensity = 'medium') {
    this.density = density;

    // Pre-allocate fixed object pool of 10 vehicles (max High density cap)
    for (let i = 0; i < 10; i++) {
      const kind = VEHICLE_KINDS[i % VEHICLE_KINDS.length];
      const spec = VEHICLE_SPECS[kind];
      const palette = VEHICLE_COLORS[kind];
      this.vehicles.push({
        id: i,
        active: false,
        kind,
        colorHex: palette[i % palette.length],
        x: 2.4,
        z: -50,
        laneIdx: 2,
        dirZ: -1,
        speedMs: 12,
        targetCruiseMs: spec.minSpeed,
        braking: false,
        indicator: 'off',
        honkCooldown: 0,
        passByTriggered: false,
        halfW: spec.halfW,
        halfL: spec.halfL,
        wheelRotRad: 0,
      });
    }

    // Initialize signalized junctions
    for (let i = 0; i < JUNCTION_Z_POSITIONS.length; i++) {
      const offset = (i * 6.5) % CYCLE_TOTAL;
      this.junctions.push({
        id: i,
        z: JUNCTION_Z_POSITIONS[i],
        cycleTimer: offset,
        phase: this.computePhase(offset),
      });

      // 2 pedestrians per junction zebra crossing
      for (let p = 0; p < 2; p++) {
        this.pedestrians.push({
          id: i * 2 + p,
          active: true,
          junctionId: i,
          x: p === 0 ? -9.2 : 9.2,
          z: JUNCTION_Z_POSITIONS[i] + 5.2,
          dirX: p === 0 ? 1 : -1,
          walkPhase: p * 1.4,
          crossing: false,
        });
      }
    }
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  private computePhase(timer: number): SignalPhase {
    const t = timer % CYCLE_TOTAL;
    if (t < GREEN_SEC) return 'green';
    if (t < GREEN_SEC + YELLOW_SEC) return 'yellow';
    return 'red';
  }

  public setDensity(density: TrafficDensity): void {
    this.density = density;
    const cap = getTrafficCap(density);
    for (let i = 0; i < this.vehicles.length; i++) {
      if (i >= cap) {
        this.vehicles[i].active = false;
      }
    }
  }

  public reset(playerZ = 0): void {
    this.collisionCount = 0;
    this.violationCount = 0;
    this.collisionCooldown = 0;
    this.violationCooldown = 0;
    for (const v of this.vehicles) {
      v.active = false;
    }
    // Pre-populate active pool safely away from player spawn (0, 0)
    const cap = getTrafficCap(this.density);
    for (let i = 0; i < cap; i++) {
      this.spawnVehicle(this.vehicles[i], playerZ, true, i);
    }
  }

  private spawnVehicle(
    v: TrafficVehicle,
    playerZ: number,
    initialSpread = false,
    slotHint = 0
  ): void {
    const laneIdx = Math.floor(this.rand() * ROAD_LANES.length);
    const lane = ROAD_LANES[laneIdx];
    const kind = VEHICLE_KINDS[Math.floor(this.rand() * VEHICLE_KINDS.length)];
    const spec = VEHICLE_SPECS[kind];
    const palette = VEHICLE_COLORS[kind];

    v.kind = kind;
    v.colorHex = palette[Math.floor(this.rand() * palette.length)];
    v.laneIdx = laneIdx;
    v.x = lane.x;
    v.dirZ = lane.dirZ;
    v.halfW = spec.halfW;
    v.halfL = spec.halfL;
    v.targetCruiseMs = spec.minSpeed + this.rand() * (spec.maxSpeed - spec.minSpeed);
    v.speedMs = v.targetCruiseMs * 0.85;
    v.braking = false;
    v.indicator = this.rand() < 0.14 ? (laneIdx < 2 ? 'left' : 'right') : 'off';
    v.passByTriggered = false;

    // Spawn ahead or behind outside player immediate bubble
    const aheadSign = lane.dirZ === -1 ? -1 : -1;
    let candidateZ: number;
    if (initialSpread) {
      candidateZ = playerZ - 18 - slotHint * 16 - this.rand() * 8;
    } else if (lane.dirZ === -1) {
      // Same direction as player (-Z): spawn ahead or behind
      candidateZ = this.rand() < 0.72 ? playerZ - 115 - this.rand() * 45 : playerZ + 70 + this.rand() * 25;
    } else {
      // Oncoming (+Z): spawn well ahead downrange
      candidateZ = playerZ + aheadSign * (115 + this.rand() * 55);
    }

    // Check clearance against active cars in same lane
    for (const other of this.vehicles) {
      if (other !== v && other.active && other.laneIdx === laneIdx) {
        if (Math.abs(other.z - candidateZ) < 18) {
          candidateZ += lane.dirZ === -1 ? -22 : 22;
        }
      }
    }

    v.z = candidateZ;
    v.active = true;
  }

  public step(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeedMs: number
  ): TrafficStepEvents {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsedSec += clampedDt;
    if (this.collisionCooldown > 0) this.collisionCooldown = Math.max(0, this.collisionCooldown - clampedDt);
    if (this.violationCooldown > 0) this.violationCooldown = Math.max(0, this.violationCooldown - clampedDt);

    const events: TrafficStepEvents = {
      collisionImpulseMs: 0,
      collided: false,
      redLightViolation: false,
      pedestrianWarning: false,
      honkDistanceM: null,
      passByRelSpeedMs: null,
    };

    // 1. Update Traffic Light Cycles
    for (const j of this.junctions) {
      j.cycleTimer = (j.cycleTimer + clampedDt) % CYCLE_TOTAL;
      j.phase = this.computePhase(j.cycleTimer);
    }

    // 2. Update Crosswalk Pedestrians (cross when main road light is RED)
    for (const ped of this.pedestrians) {
      const j = this.junctions[ped.junctionId];
      if (!j) continue;
      if (j.phase === 'red') {
        ped.crossing = true;
      }
      if (ped.crossing) {
        // Check player car isn't right on top of them before stepping onto road
        const distToPlayer = Math.hypot(ped.x - playerX, ped.z - playerZ);
        if (distToPlayer < 4.0 && Math.abs(playerSpeedMs) > 2.0) {
          // Safe reaction: wait at curb / edge without any violence
          ped.walkPhase += clampedDt * 2;
        } else {
          ped.x += ped.dirX * 1.45 * clampedDt;
          ped.walkPhase += clampedDt * 7.5;
        }
        if (ped.x > 9.4) {
          ped.x = 9.4;
          ped.dirX = -1;
          if (j.phase !== 'red') ped.crossing = false;
        } else if (ped.x < -9.4) {
          ped.x = -9.4;
          ped.dirX = 1;
          if (j.phase !== 'red') ped.crossing = false;
        }
      }
    }

    // Check player red-light / crosswalk rule violation
    if (this.violationCooldown === 0 && Math.abs(playerSpeedMs) > 3.5) {
      for (const j of this.junctions) {
        const crossZ = j.z + 5.2;
        if (Math.abs(playerZ - crossZ) < 2.2 && Math.abs(playerX) < 7.5 && j.phase === 'red') {
          this.violationCount += 1;
          this.violationCooldown = 4.0;
          events.redLightViolation = true;
          const hasPed = this.pedestrians.some(
            (p) => p.junctionId === j.id && Math.abs(p.x) < 7.8
          );
          if (hasPed) events.pedestrianWarning = true;
          break;
        }
      }
    }

    // 3. Manage Active Traffic Pool
    const cap = getTrafficCap(this.density);
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (i >= cap) {
        v.active = false;
        continue;
      }
      if (!v.active) {
        this.spawnVehicle(v, playerZ, false, i);
        continue;
      }
      // Recycle vehicles too far behind or ahead
      if (v.z - playerZ > 110 || playerZ - v.z > 190) {
        this.spawnVehicle(v, playerZ, false, i);
      }
    }

    // 4. Step AI Vehicles (following distance, red lights, zebra crossings, collisions)
    for (const v of this.vehicles) {
      if (!v.active) continue;
      if (v.honkCooldown > 0) v.honkCooldown = Math.max(0, v.honkCooldown - clampedDt);

      let desiredSpeed = v.targetCruiseMs;

      // A. Distance to vehicle ahead in the same lane
      for (const other of this.vehicles) {
        if (other === v || !other.active || other.laneIdx !== v.laneIdx) continue;
        const aheadGap = (other.z - v.z) * v.dirZ - (v.halfL + other.halfL);
        if (aheadGap > 0 && aheadGap < 26) {
          if (aheadGap < 5.5) {
            desiredSpeed = 0;
          } else {
            const factor = (aheadGap - 5.5) / 20.5;
            desiredSpeed = Math.min(desiredSpeed, other.speedMs * 0.9 + factor * v.targetCruiseMs * 0.5);
          }
        }
      }

      // B. Distance to player if player is in front of this AI car in same lane
      if (Math.abs(playerX - v.x) < v.halfW + 1.15) {
        const playerGap = (playerZ - v.z) * v.dirZ - (v.halfL + 2.0);
        if (playerGap > 0 && playerGap < 28) {
          if (playerGap < 6.0) {
            desiredSpeed = 0;
            if (v.honkCooldown === 0 && v.dirZ === -1) {
              v.honkCooldown = 4.5;
              const dist = Math.hypot(v.x - playerX, v.z - playerZ);
              events.honkDistanceM = dist;
            }
          } else {
            const factor = (playerGap - 6.0) / 22.0;
            desiredSpeed = Math.min(desiredSpeed, factor * v.targetCruiseMs);
          }
        }
      }

      // C. Signalized Junction & Crosswalk Braking
      for (const j of this.junctions) {
        const stopLineZ = v.dirZ === -1 ? j.z + 8.0 : j.z - 8.0;
        const distToStop = (stopLineZ - v.z) * v.dirZ - v.halfL;
        const pedOnRoad = this.pedestrians.some(
          (p) => p.junctionId === j.id && Math.abs(p.x) < 7.8
        );
        const mustStop = j.phase === 'red' || (j.phase === 'yellow' && distToStop > 5) || pedOnRoad;

        if (mustStop && distToStop > 0 && distToStop < 34) {
          if (distToStop < 2.2) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, Math.sqrt(distToStop * 2.2));
          }
        } else if (Math.abs(v.z - j.z) < 16 && j.phase === 'green') {
          // Slight caution speed reduction near junctions
          desiredSpeed = Math.min(desiredSpeed, v.targetCruiseMs * 0.85);
        }
      }

      // Smooth acceleration / braking
      const rate = desiredSpeed < v.speedMs ? 7.5 : 3.2;
      v.braking = desiredSpeed < v.speedMs - 0.8 || v.speedMs < 0.4;
      v.speedMs += (desiredSpeed - v.speedMs) * Math.min(1, clampedDt * rate);
      if (v.speedMs < 0.05 && desiredSpeed === 0) v.speedMs = 0;

      v.z += v.dirZ * v.speedMs * clampedDt;
      v.wheelRotRad += (v.speedMs / 0.3) * clampedDt;

      // D. Pass-by Doppler audio trigger
      const dx = v.x - playerX;
      const dz = v.z - playerZ;
      const dist = Math.hypot(dx, dz);
      const relSpeed = Math.abs(v.dirZ * v.speedMs - -playerSpeedMs);
      if (!v.passByTriggered && dist < 8.5 && relSpeed > 6.0) {
        v.passByTriggered = true;
        events.passByRelSpeedMs = relSpeed;
      } else if (dist > 25) {
        v.passByTriggered = false;
      }

      // E. Player-Traffic AABB Collision
      const overlapX = (v.halfW + 0.86) - Math.abs(playerX - v.x);
      const overlapZ = (v.halfL + 2.02) - Math.abs(playerZ - v.z);
      if (overlapX > 0 && overlapZ > 0) {
        // Resolve longitudinal separation & realistic bounce impulse
        const pushSign = playerZ >= v.z ? 1 : -1;
        v.z -= pushSign * overlapZ * 0.6;
        v.speedMs *= 0.35;
        if (this.collisionCooldown === 0) {
          this.collisionCooldown = 1.1;
          this.collisionCount += 1;
          events.collided = true;
          events.collisionImpulseMs = -playerSpeedMs * 0.65;
          if (events.honkDistanceM === null) {
            events.honkDistanceM = 3;
          }
        }
      }
    }

    return events;
  }
}
