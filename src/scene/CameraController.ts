import * as THREE from 'three';

/**
 * CameraController.ts
 * Defaults to first-person Cockpit view showing steering wheel, gauges,
 * shifter, pedals, hands, and legs, with Chase and Hood alternatives.
 * Includes gentle head bob, braking/engine-start shake, and drag look-around.
 */
export type CameraMode = 'cockpit' | 'chase' | 'hood';

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

export class CameraController {
  public mode: CameraMode = 'cockpit';
  public cockpitYawOffset = 0;
  public cockpitPitchOffset = 0;

  private currentPos = new THREE.Vector3(0, 1.16, 0.08);
  private currentTarget = new THREE.Vector3(0, 0.9, -12);
  private titleAngle = 0.58;
  private bobPhase = 0;
  private initialized = false;

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['cockpit', 'chase', 'hood'];
    const next = order[(order.indexOf(this.mode) + 1) % order.length];
    this.mode = next;
    if (next !== 'cockpit') {
      this.cockpitYawOffset = 0;
      this.cockpitPitchOffset = 0;
    }
    this.initialized = false;
    return this.mode;
  }

  public addCockpitLook(dx: number, dy: number): void {
    if (this.mode !== 'cockpit') return;
    this.cockpitYawOffset = THREE.MathUtils.clamp(
      this.cockpitYawOffset - dx * 0.0045,
      -1.15,
      1.15
    );
    this.cockpitPitchOffset = THREE.MathUtils.clamp(
      this.cockpitPitchOffset - dy * 0.0035,
      -0.42,
      0.32
    );
  }

  public resetToGameplay(carX: number, carZ: number, headingRad: number): void {
    this.initialized = false;
    this.cockpitYawOffset = 0;
    this.cockpitPitchOffset = 0;
    _forward.set(-Math.sin(headingRad), 0, -Math.cos(headingRad));
    _right.set(Math.cos(headingRad), 0, -Math.sin(headingRad));
    if (this.mode === 'cockpit') {
      this.currentPos.set(
        carX - _right.x * 0.34 - _forward.x * 0.16,
        1.12,
        carZ - _right.z * 0.34 - _forward.z * 0.16
      );
      this.currentTarget.set(
        this.currentPos.x + _forward.x * 12,
        1.12 - 3.35,
        this.currentPos.z + _forward.z * 12
      );
    } else {
      this.currentPos.set(carX - _forward.x * 5.8, 2.25, carZ - _forward.z * 5.8);
      this.currentTarget.set(carX + _forward.x * 4, 0.95, carZ + _forward.z * 4);
    }
  }

  public updateTitleOrbit(
    dt: number,
    camera: THREE.PerspectiveCamera,
    carX: number,
    carZ: number
  ): void {
    camera.layers.enable(0);
    camera.layers.enable(1); // Exterior volumetric headlight cones visible outside car
    camera.layers.disable(2); // Interior-only cabin fill excluded outside
    this.titleAngle += dt * 0.16;
    const radius = 5.4;
    const camX = carX + Math.sin(this.titleAngle) * radius;
    const camZ = carZ + Math.cos(this.titleAngle) * radius;
    camera.position.set(camX, 1.65, camZ);
    camera.lookAt(carX - 0.3, 0.68, carZ - 0.3);
    if (camera.fov !== 50) {
      camera.fov = 50;
      camera.updateProjectionMatrix();
    }
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    carX: number,
    carZ: number,
    headingRad: number,
    speedMs: number,
    shudder: number,
    pitchRad: number,
    starting: boolean,
    headBobEnabled: boolean
  ): void {
    _forward.set(-Math.sin(headingRad), 0, -Math.cos(headingRad));
    _right.set(Math.cos(headingRad), 0, -Math.sin(headingRad));

    const absSpeed = Math.abs(speedMs);
    if (headBobEnabled && absSpeed > 0.3) {
      this.bobPhase += dt * (4.5 + Math.min(10, absSpeed * 0.45));
    }

    const bobY =
      headBobEnabled && absSpeed > 0.3
        ? Math.sin(this.bobPhase) * 0.006 * Math.min(1, absSpeed / 12)
        : 0;
    const bobX =
      headBobEnabled && absSpeed > 0.3
        ? Math.cos(this.bobPhase * 0.5) * 0.004 * Math.min(1, absSpeed / 12)
        : 0;

    if (this.mode === 'cockpit') {
      camera.layers.disable(1); // Never render exterior headlight cone meshes from inside cockpit
      camera.layers.enable(2); // Enable cockpit-only interior fill lights
      // First-person driver eye position showing road ahead, gauges through wheel, hands, shifter & legs/pedals
      _desiredPos.set(
        carX - _right.x * (0.34 - bobX) - _forward.x * 0.17,
        1.14 + pitchRad * 0.45 + bobY,
        carZ - _right.z * (0.34 - bobX) - _forward.z * 0.17
      );
      const lookYaw = headingRad + this.cockpitYawOffset;
      const lx = -Math.sin(lookYaw);
      const lz = -Math.cos(lookYaw);
      // Downward pitch (-3.75 at 12m) + 80 deg vertical FOV frames road, gauges, wheel, stick & legs/pedals
      _desiredTarget.set(
        _desiredPos.x + lx * 12,
        _desiredPos.y - 3.75 + pitchRad * 6 + Math.sin(this.cockpitPitchOffset) * 10,
        _desiredPos.z + lz * 12
      );
      this.currentPos.copy(_desiredPos);
      this.currentTarget.copy(_desiredTarget);

      if (Math.abs(camera.fov - 80) > 0.1) {
        camera.fov = 80;
        camera.updateProjectionMatrix();
      }
    } else if (this.mode === 'chase') {
      camera.layers.enable(1);
      camera.layers.disable(2);
      const speedRatio = Math.min(1, absSpeed / 35);
      const dist = 5.7 + speedRatio * 1.1;
      const height = 2.15 + speedRatio * 0.25;

      _desiredPos.set(carX - _forward.x * dist, height, carZ - _forward.z * dist);
      _desiredTarget.set(carX + _forward.x * 4.5, 0.92, carZ + _forward.z * 4.5);

      const posLambda = 1 - Math.exp(-8.5 * dt);
      const tgtLambda = 1 - Math.exp(-12 * dt);
      if (!this.initialized) {
        this.currentPos.copy(_desiredPos);
        this.currentTarget.copy(_desiredTarget);
        this.initialized = true;
      } else {
        this.currentPos.lerp(_desiredPos, posLambda);
        this.currentTarget.lerp(_desiredTarget, tgtLambda);
      }

      const targetFov = 54 + speedRatio * 10;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
    } else {
      camera.layers.enable(1);
      camera.layers.disable(2);
      // Hood view
      _desiredPos.set(
        carX + _forward.x * 0.72,
        1.15 + pitchRad * 0.55 + bobY * 0.5,
        carZ + _forward.z * 0.72
      );
      _desiredTarget.set(
        carX + _forward.x * 18,
        0.95 + pitchRad * 2.5,
        carZ + _forward.z * 18
      );
      this.currentPos.copy(_desiredPos);
      this.currentTarget.copy(_desiredTarget);
      if (Math.abs(camera.fov - 64) > 0.1) {
        camera.fov = 64;
        camera.updateProjectionMatrix();
      }
    }

    // Engine start crank shake + clutch shudder + hard braking micro-shake
    const startShake = starting ? 0.014 : 0;
    const brakeShake = headBobEnabled && pitchRad > 0.028 ? (pitchRad - 0.028) * 0.18 : 0;
    const shakeAmt = shudder * 0.02 + startShake + brakeShake;

    const jx = shakeAmt > 0.001 ? (Math.random() - 0.5) * shakeAmt : 0;
    const jy = shakeAmt > 0.001 ? (Math.random() - 0.5) * shakeAmt : 0;

    camera.position.set(this.currentPos.x + jx, this.currentPos.y + jy, this.currentPos.z);
    camera.lookAt(this.currentTarget);
  }
}
