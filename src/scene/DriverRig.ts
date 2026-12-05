import * as THREE from 'three';
import { GearId } from '../sim/CarConfig';
import { createFabricTexture } from './NightEnvironment';
import { SkinTonePreset, SleeveStylePreset } from './VisualSettings';

/**
 * DriverRig.ts
 * Detailed sculpted first-person driver hands, articulated 5-finger rig
 * (thumb, index, middle, ring, pinky with 3 phalanges, knuckles, and nails),
 * tapered forearms with cuffs/wristwatch, cigarette + ember + rising smoke particles,
 * cupholder bottle drinking animation, and leg/pedal tracking.
 */

export type HandActionType =
  | 'wheel'
  | 'shift'
  | 'handbrake'
  | 'ignition'
  | 'left_stalk'
  | 'right_stalk'
  | 'horn'
  | 'puff'
  | 'drink';

interface HandAction {
  type: HandActionType;
  timer: number;
  duration: number;
  gearTarget?: GearId;
}

interface FingerChain {
  knuckle: THREE.Group;
  proximal: THREE.Group;
  middle: THREE.Group;
  distal: THREE.Group;
}

interface DetailedHand {
  root: THREE.Group;
  palm: THREE.Mesh;
  fingers: FingerChain[]; // [thumb, index, middle, ring, pinky]
  curCurls: number[]; // 5 smoothed curl factors
  palmMeshes: THREE.Mesh[];
  nailMeshes: THREE.Mesh[];
}

const SKIN_TONE_HEX: Record<SkinTonePreset, { skin: number; nail: number }> = {
  light: { skin: 0xd9ad90, nail: 0xedd3c2 },
  tan: { skin: 0xc28c68, nail: 0xdcb49a },
  olive: { skin: 0xa67a58, nail: 0xc49c7e },
  brown: { skin: 0x7d5338, nail: 0x9c7258 },
  deep: { skin: 0x4f3322, nail: 0x6e4d3a },
};

const SLEEVE_STYLE_COLORS: Record<
  SleeveStylePreset,
  { sleeve: number; cuff: number; gloveColor: number | null; shortenSleeve: boolean }
> = {
  cuff: { sleeve: 0x262f3d, cuff: 0x1b222e, gloveColor: null, shortenSleeve: false },
  rolled: { sleeve: 0x334155, cuff: 0x475569, gloveColor: null, shortenSleeve: true },
  racing: { sleeve: 0x1e293b, cuff: 0x991b1b, gloveColor: 0x991b1b, shortenSleeve: false },
  leather: { sleeve: 0x18181b, cuff: 0x27272a, gloveColor: 0x1c1917, shortenSleeve: false },
};

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function orientLimb(mesh: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3): void {
  _vA.copy(start).add(end).multiplyScalar(0.5);
  mesh.position.copy(_vA);
  _vB.copy(end).sub(start);
  const len = _vB.length();
  if (len > 0.0001) {
    _vB.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(_up, _vB);
    mesh.scale.set(1, len, 1);
  }
}

export class DriverRig {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly sleeveMat: THREE.MeshStandardMaterial;
  private readonly cuffMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly handMeshMat: THREE.MeshStandardMaterial;
  private readonly nailMat: THREE.MeshStandardMaterial;

  // Sculpted Arm Segments
  private leftUpperArm: THREE.Mesh;
  private leftForearm: THREE.Mesh;
  private leftCuffRing: THREE.Mesh;
  private leftWatch: THREE.Group;
  private leftHand: DetailedHand;

  private rightUpperArm: THREE.Mesh;
  private rightForearm: THREE.Mesh;
  private rightCuffRing: THREE.Mesh;
  private rightHand: DetailedHand;

  // Cigarette + Ember + Smoke Particle Pool (on Left Hand)
  private cigaretteGroup: THREE.Group;
  private emberMat: THREE.MeshStandardMaterial;
  private smokePoints: THREE.Points;
  private smokePositions: Float32Array;
  private smokeAges: Float32Array;
  private readonly smokeCount = 24;
  private cigaretteEnabled = false;

  // Held Drink Bottle (appears in Right Hand during 'drink' action)
  private handBottleGroup: THREE.Group;
  public bottleInHand = false;

  // Leg Segments & Shoes
  private leftThigh: THREE.Mesh;
  private leftShin: THREE.Mesh;
  private leftShoe: THREE.Group;

  private rightThigh: THREE.Mesh;
  private rightShin: THREE.Mesh;
  private rightShoe: THREE.Group;

  // Smoothed Kinematics
  private leftHandPos = new THREE.Vector3(-0.49, 0.84, -0.34);
  private rightHandPos = new THREE.Vector3(-0.19, 0.84, -0.34);
  private rightFootX = -0.22;
  private elapsedTime = 0;

  private activeRightAction: HandAction = { type: 'wheel', timer: 0, duration: 0 };
  private activeLeftAction: HandAction = { type: 'wheel', timer: 0, duration: 0 };

  private readonly shifterTargets: Record<GearId, THREE.Vector3> = {
    N: new THREE.Vector3(0.0, 0.72, -0.28),
    1: new THREE.Vector3(-0.045, 0.72, -0.33),
    2: new THREE.Vector3(-0.045, 0.72, -0.23),
    3: new THREE.Vector3(0.0, 0.72, -0.33),
    4: new THREE.Vector3(0.0, 0.72, -0.23),
    5: new THREE.Vector3(0.045, 0.72, -0.33),
    R: new THREE.Vector3(0.055, 0.745, -0.23),
  };

  constructor() {
    const sleeveTex = createFabricTexture('#2c3545', '#1f2633');
    const denimTex = createFabricTexture('#2d476e', '#223859');
    const skinTex = createFabricTexture('#d9b7a2', '#c8a38c');
    this.textures.push(sleeveTex, denimTex, skinTex);

    this.sleeveMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sleeveTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.cuffMat = new THREE.MeshStandardMaterial({
      color: 0x1b222e,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_TONE_HEX.tan.skin,
      map: skinTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    this.handMeshMat = new THREE.MeshStandardMaterial({
      color: SKIN_TONE_HEX.tan.skin,
      map: skinTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    this.nailMat = new THREE.MeshStandardMaterial({
      color: SKIN_TONE_HEX.tan.nail,
      roughness: 0.45,
      metalness: 0.05,
    });
    const denimMat = new THREE.MeshStandardMaterial({
      map: denimTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x262d3b,
      roughness: 0.85,
      metalness: 0.05,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.8,
    });
    this.materials.push(
      this.sleeveMat,
      this.cuffMat,
      this.skinMat,
      this.handMeshMat,
      this.nailMat,
      denimMat,
      shoeMat,
      soleMat
    );

    // Sculpted tapered forearm LatheGeometry (unit Y height -0.5..+0.5)
    const forearmPts = [
      new THREE.Vector2(0.038, -0.5),
      new THREE.Vector2(0.044, -0.35),
      new THREE.Vector2(0.042, -0.1),
      new THREE.Vector2(0.036, 0.15),
      new THREE.Vector2(0.029, 0.4),
      new THREE.Vector2(0.027, 0.5),
    ];
    const forearmGeo = new THREE.LatheGeometry(forearmPts, 12);
    const upperArmGeo = new THREE.CylinderGeometry(0.046, 0.042, 1, 10);
    const cuffGeo = new THREE.CylinderGeometry(0.034, 0.036, 0.045, 12);
    this.geometries.push(forearmGeo, upperArmGeo, cuffGeo);

    this.leftUpperArm = new THREE.Mesh(upperArmGeo, this.sleeveMat);
    this.leftForearm = new THREE.Mesh(forearmGeo, this.sleeveMat);
    this.leftCuffRing = new THREE.Mesh(cuffGeo, this.cuffMat);

    this.rightUpperArm = new THREE.Mesh(upperArmGeo, this.sleeveMat);
    this.rightForearm = new THREE.Mesh(forearmGeo, this.sleeveMat);
    this.rightCuffRing = new THREE.Mesh(cuffGeo, this.cuffMat);

    // Wristwatch on left forearm
    this.leftWatch = new THREE.Group();
    const strap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.031, 0.022, 12),
      this.cuffMat
    );
    const watchFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.008, 12),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.35,
        metalness: 0.6,
      })
    );
    watchFace.rotation.z = Math.PI / 2;
    watchFace.position.set(0.028, 0, 0);
    this.geometries.push(strap.geometry, watchFace.geometry);
    this.materials.push(watchFace.material as THREE.Material);
    this.leftWatch.add(strap, watchFace);
    this.leftForearm.add(this.leftWatch);
    this.leftWatch.position.set(0, 0.36, 0);

    // Sculpted 5-Finger Hands
    this.leftHand = this.buildDetailedHand(-1);
    this.rightHand = this.buildDetailedHand(1);

    // Cigarette Prop (attached to Left Hand between index & middle finger)
    this.cigaretteGroup = new THREE.Group();
    const filterGeo = new THREE.CylinderGeometry(0.0036, 0.0036, 0.018, 8);
    const paperGeo = new THREE.CylinderGeometry(0.0036, 0.0036, 0.048, 8);
    const emberGeo = new THREE.SphereGeometry(0.0037, 8, 6);
    this.geometries.push(filterGeo, paperGeo, emberGeo);

    const filterMat = new THREE.MeshStandardMaterial({ color: 0xc87d32, roughness: 0.85 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0xff5a1f,
      emissiveIntensity: 1.6,
    });
    this.materials.push(filterMat, paperMat, this.emberMat);

    const filterMesh = new THREE.Mesh(filterGeo, filterMat);
    filterMesh.rotation.x = Math.PI / 2;
    filterMesh.position.z = 0.008;
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.rotation.x = Math.PI / 2;
    paperMesh.position.z = -0.025;
    const emberMesh = new THREE.Mesh(emberGeo, this.emberMat);
    emberMesh.position.z = -0.05;
    this.cigaretteGroup.add(filterMesh, paperMesh, emberMesh);
    this.cigaretteGroup.position.set(-0.012, 0.016, -0.052);
    this.cigaretteGroup.rotation.set(0.18, 0.25, 0);
    this.cigaretteGroup.visible = false;
    this.leftHand.root.add(this.cigaretteGroup);

    // Rising Cigarette Smoke Particles (in chassis space) with soft radial sprite texture
    const smokeCanvas = document.createElement('canvas');
    smokeCanvas.width = 16;
    smokeCanvas.height = 16;
    const sCtx = smokeCanvas.getContext('2d')!;
    const sGrad = sCtx.createRadialGradient(8, 8, 1, 8, 8, 8);
    sGrad.addColorStop(0, 'rgba(215, 225, 238, 0.9)');
    sGrad.addColorStop(0.55, 'rgba(180, 195, 215, 0.4)');
    sGrad.addColorStop(1, 'rgba(150, 165, 185, 0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 16, 16);
    const smokeTex = new THREE.CanvasTexture(smokeCanvas);
    smokeTex.minFilter = THREE.NearestFilter;
    smokeTex.magFilter = THREE.NearestFilter;
    this.textures.push(smokeTex);

    this.smokePositions = new Float32Array(this.smokeCount * 3);
    this.smokeAges = new Float32Array(this.smokeCount);
    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeAges[i] = i / this.smokeCount;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    const smokeMat = new THREE.PointsMaterial({
      map: smokeTex,
      color: 0xcbd5e1,
      size: 0.022,
      transparent: true,
      opacity: 0.25,
      alphaTest: 0.02,
      depthWrite: false,
    });
    this.geometries.push(smokeGeo);
    this.materials.push(smokeMat);
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    this.smokePoints.visible = false;

    // Held Bottle Prop (for right hand drinking animation)
    this.handBottleGroup = new THREE.Group();
    const bBodyGeo = new THREE.CylinderGeometry(0.028, 0.03, 0.125, 10);
    const bNeckGeo = new THREE.CylinderGeometry(0.012, 0.026, 0.055, 10);
    const bCapGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.015, 10);
    this.geometries.push(bBodyGeo, bNeckGeo, bCapGeo);
    const bottleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e3c,
      roughness: 0.2,
      metalness: 0.15,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
    this.materials.push(bottleGlassMat, capMat);
    const bBody = new THREE.Mesh(bBodyGeo, bottleGlassMat);
    const bNeck = new THREE.Mesh(bNeckGeo, bottleGlassMat);
    bNeck.position.y = 0.088;
    const bCap = new THREE.Mesh(bCapGeo, capMat);
    bCap.position.y = 0.12;
    this.handBottleGroup.add(bBody, bNeck, bCap);
    this.handBottleGroup.position.set(0, -0.02, -0.042);
    this.handBottleGroup.rotation.x = 0.25;
    this.handBottleGroup.visible = false;
    this.rightHand.root.add(this.handBottleGroup);

    // Legs & Shoes
    const legGeo = new THREE.CylinderGeometry(0.06, 0.045, 1, 10);
    const shoeBodyGeo = new THREE.BoxGeometry(0.08, 0.048, 0.165);
    const shoeSoleGeo = new THREE.BoxGeometry(0.084, 0.015, 0.17);
    this.geometries.push(legGeo, shoeBodyGeo, shoeSoleGeo);

    this.leftThigh = new THREE.Mesh(legGeo, denimMat);
    this.leftShin = new THREE.Mesh(legGeo, denimMat);
    this.rightThigh = new THREE.Mesh(legGeo, denimMat);
    this.rightShin = new THREE.Mesh(legGeo, denimMat);

    const makeShoe = () => {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(shoeBodyGeo, shoeMat);
      body.position.set(0, 0.024, -0.04);
      const sole = new THREE.Mesh(shoeSoleGeo, soleMat);
      sole.position.set(0, 0.005, -0.04);
      sg.add(body, sole);
      return sg;
    };
    this.leftShoe = makeShoe();
    this.rightShoe = makeShoe();

    this.group.add(
      this.leftUpperArm,
      this.leftForearm,
      this.leftCuffRing,
      this.leftHand.root,
      this.rightUpperArm,
      this.rightForearm,
      this.rightCuffRing,
      this.rightHand.root,
      this.smokePoints,
      this.leftThigh,
      this.leftShin,
      this.leftShoe,
      this.rightThigh,
      this.rightShin,
      this.rightShoe
    );
  }

  /**
   * Builds an anatomical sculpted palm + 5 multi-jointed fingers (3 phalanges,
   * knuckles, and fingernails). `side = -1` for Left Hand, `+1` for Right Hand.
   */
  private buildDetailedHand(side: -1 | 1): DetailedHand {
    const root = new THREE.Group();
    const palmMeshes: THREE.Mesh[] = [];
    const nailMeshes: THREE.Mesh[] = [];

    // Sculpted rounded palm shape
    const palmShape = new THREE.Shape();
    palmShape.moveTo(-0.028, -0.032);
    palmShape.quadraticCurveTo(-0.036, 0.0, -0.034, 0.034);
    palmShape.quadraticCurveTo(0.0, 0.041, 0.034, 0.032);
    palmShape.quadraticCurveTo(0.037, -0.004, 0.026, -0.032);
    palmShape.closePath();

    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 10,
    });
    palmGeo.translate(0, 0, -0.009);
    palmGeo.rotateX(-Math.PI / 2);
    palmGeo.computeVertexNormals();
    this.geometries.push(palmGeo);

    const palm = new THREE.Mesh(palmGeo, this.handMeshMat);
    palmMeshes.push(palm);
    root.add(palm);

    // Wrist bridge sphere
    const wristGeo = new THREE.SphereGeometry(0.024, 10, 8);
    this.geometries.push(wristGeo);
    const wrist = new THREE.Mesh(wristGeo, this.skinMat);
    wrist.position.set(0, -0.002, 0.034);
    root.add(wrist);

    const fingers: FingerChain[] = [];
    // Finger configs: [offsetX, offsetZ, baseYaw, proxLen, midLen, distLen, radius]
    // Order: Thumb (inner side), Index, Middle, Ring, Pinky
    const fingerSpecs: Array<[number, number, number, number, number, number, number]> = [
      [-side * 0.032, 0.005, -side * 0.65, 0.028, 0.022, 0.018, 0.009], // Thumb (inner!)
      [-side * 0.024, -0.037, -side * 0.06, 0.032, 0.022, 0.018, 0.0078], // Index
      [-side * 0.007, -0.04, 0.0, 0.036, 0.024, 0.019, 0.008], // Middle
      [side * 0.01, -0.038, side * 0.05, 0.033, 0.022, 0.017, 0.0075], // Ring
      [side * 0.025, -0.034, side * 0.12, 0.026, 0.018, 0.015, 0.0066], // Pinky
    ];

    const knuckleGeo = new THREE.SphereGeometry(0.0082, 8, 6);
    const tipGeo = new THREE.SphereGeometry(0.007, 8, 6);
    const nailGeo = new THREE.BoxGeometry(0.0085, 0.0022, 0.01);
    this.geometries.push(knuckleGeo, tipGeo, nailGeo);

    for (const [ox, oz, yaw, l1, l2, l3, r] of fingerSpecs) {
      const knuckle = new THREE.Group();
      knuckle.position.set(ox, 0.002, oz);
      knuckle.rotation.y = yaw;
      const kMesh = new THREE.Mesh(knuckleGeo, this.handMeshMat);
      kMesh.scale.setScalar(r / 0.008);
      palmMeshes.push(kMesh);
      knuckle.add(kMesh);

      // Cylinder along -Z cleanly:
      const seg1Geo = new THREE.CylinderGeometry(r * 0.88, r, l1, 8);
      seg1Geo.rotateX(-Math.PI / 2);
      seg1Geo.translate(0, 0, -l1 / 2);

      const seg2Geo = new THREE.CylinderGeometry(r * 0.78, r * 0.88, l2, 8);
      seg2Geo.rotateX(-Math.PI / 2);
      seg2Geo.translate(0, 0, -l2 / 2);

      const seg3Geo = new THREE.CylinderGeometry(r * 0.68, r * 0.78, l3, 8);
      seg3Geo.rotateX(-Math.PI / 2);
      seg3Geo.translate(0, 0, -l3 / 2);
      this.geometries.push(seg1Geo, seg2Geo, seg3Geo);

      const proximal = new THREE.Group();
      const m1 = new THREE.Mesh(seg1Geo, this.handMeshMat);
      palmMeshes.push(m1);
      proximal.add(m1);

      const middle = new THREE.Group();
      middle.position.set(0, 0, -l1);
      const j2 = new THREE.Mesh(knuckleGeo, this.handMeshMat);
      j2.scale.setScalar((r * 0.86) / 0.008);
      const m2 = new THREE.Mesh(seg2Geo, this.handMeshMat);
      palmMeshes.push(j2, m2);
      middle.add(j2, m2);

      const distal = new THREE.Group();
      distal.position.set(0, 0, -l2);
      const m3 = new THREE.Mesh(seg3Geo, this.handMeshMat);
      const tip = new THREE.Mesh(tipGeo, this.handMeshMat);
      tip.scale.setScalar((r * 0.68) / 0.007);
      tip.position.set(0, 0, -l3);
      const nail = new THREE.Mesh(nailGeo, this.nailMat);
      nail.position.set(0, r * 0.66, -l3 * 0.68);
      palmMeshes.push(m3, tip);
      nailMeshes.push(nail);
      distal.add(m3, tip, nail);

      middle.add(distal);
      proximal.add(middle);
      knuckle.add(proximal);
      root.add(knuckle);

      fingers.push({ knuckle, proximal, middle, distal });
    }

    return {
      root,
      palm,
      fingers,
      curCurls: [0.5, 0.9, 0.9, 0.9, 0.9],
      palmMeshes,
      nailMeshes,
    };
  }

  public setAppearance(skinTone: SkinTonePreset, sleeveStyle: SleeveStylePreset): void {
    const tone = SKIN_TONE_HEX[skinTone];
    this.skinMat.color.setHex(tone.skin);
    this.nailMat.color.setHex(tone.nail);

    const style = SLEEVE_STYLE_COLORS[sleeveStyle];
    this.sleeveMat.color.setHex(style.sleeve);
    this.cuffMat.color.setHex(style.cuff);

    const hasGlove = style.gloveColor !== null;
    this.handMeshMat.color.setHex(hasGlove ? style.gloveColor! : tone.skin);
    for (const h of [this.leftHand, this.rightHand]) {
      for (const n of h.nailMeshes) {
        n.visible = !hasGlove;
      }
    }

    this.leftForearm.material = style.shortenSleeve ? this.skinMat : this.sleeveMat;
    this.rightForearm.material = style.shortenSleeve ? this.skinMat : this.sleeveMat;
  }

  public setCigaretteEnabled(enabled: boolean): void {
    this.cigaretteEnabled = enabled;
    this.cigaretteGroup.visible = enabled;
  }

  public triggerPuff(): void {
    this.activeLeftAction = {
      type: 'puff',
      timer: 0,
      duration: 0.95,
    };
  }

  public triggerDrink(): void {
    this.activeRightAction = {
      type: 'drink',
      timer: 0,
      duration: 1.55,
    };
  }

  public triggerShift(gear: GearId): void {
    this.activeRightAction = {
      type: 'shift',
      timer: 0,
      duration: 0.44,
      gearTarget: gear,
    };
  }

  public triggerHandbrake(): void {
    this.activeRightAction = {
      type: 'handbrake',
      timer: 0,
      duration: 0.38,
    };
  }

  public triggerIgnition(): void {
    this.activeRightAction = {
      type: 'ignition',
      timer: 0,
      duration: 0.42,
    };
  }

  public triggerWiperStalk(): void {
    this.activeRightAction = {
      type: 'right_stalk',
      timer: 0,
      duration: 0.3,
    };
  }

  public triggerLeftStalk(): void {
    this.activeLeftAction = {
      type: 'left_stalk',
      timer: 0,
      duration: 0.3,
    };
  }

  public triggerHorn(): void {
    this.activeRightAction = {
      type: 'horn',
      timer: 0,
      duration: 0.28,
    };
  }

  private getWheelGripPos(angleOffset: number, wheelRotZ: number, out: THREE.Vector3): void {
    const r = 0.168;
    const a = angleOffset + wheelRotZ;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    const tilt = -0.32;
    const wy = ly * Math.cos(tilt);
    const wz = ly * Math.sin(tilt);
    out.set(-0.34 + lx, 0.84 + wy + 0.008, -0.34 + wz + 0.025);
  }

  private getTargetFingerCurls(
    action: HandActionType,
    wheelRotZ: number,
    isLeft: boolean
  ): [number, number, number, number, number] {
    if (action === 'shift') return [0.6, 0.88, 0.92, 0.9, 0.85];
    if (action === 'handbrake') return [0.65, 1.08, 1.12, 1.1, 1.05];
    if (action === 'ignition') return [0.75, 0.82, 0.95, 1.05, 1.05];
    if (action === 'left_stalk' || action === 'right_stalk') return [0.35, 0.14, 0.18, 0.9, 0.95];
    if (action === 'horn') return [0.2, 0.16, 0.16, 0.18, 0.22];
    if (action === 'drink') return [0.72, 0.92, 0.95, 0.95, 0.9];
    if (action === 'puff' || (isLeft && this.cigaretteEnabled)) {
      return [0.45, 0.32, 0.3, 0.95, 0.98];
    }
    // Steering wheel grip: loosens slightly on straight road, tightens in hard turns
    const turnTension = 0.88 + Math.min(0.24, Math.abs(wheelRotZ) * 0.28);
    return [
      0.52 * turnTension,
      1.02 * turnTension,
      1.06 * turnTension,
      1.04 * turnTension,
      0.98 * turnTension,
    ];
  }

  private updateFingers(
    hand: DetailedHand,
    targetCurls: [number, number, number, number, number],
    dt: number,
    handOffset: number
  ): void {
    const alpha = 1 - Math.exp(-15 * dt);
    for (let i = 0; i < 5; i++) {
      const idleMicro = Math.sin(this.elapsedTime * 1.9 + i * 1.3 + handOffset) * 0.032;
      const goal = targetCurls[i] + idleMicro;
      hand.curCurls[i] += (goal - hand.curCurls[i]) * alpha;
      const c = hand.curCurls[i];
      const f = hand.fingers[i];
      if (i === 0) {
        // Thumb bends inward around palm/rim
        f.proximal.rotation.x = -c * 0.55;
        f.middle.rotation.x = -c * 0.65;
        f.distal.rotation.x = -c * 0.45;
      } else {
        f.proximal.rotation.x = -c * 0.92;
        f.middle.rotation.x = -c * 1.1;
        f.distal.rotation.x = -c * 0.72;
      }
    }
  }

  private updateCigaretteSmoke(dt: number): void {
    const showSmoke = this.cigaretteEnabled && this.group.visible;
    this.smokePoints.visible = showSmoke;
    if (!showSmoke) return;

    // Approximate ember position ahead of left hand in chassis space
    const ex = this.leftHandPos.x - 0.015;
    const ey = this.leftHandPos.y + 0.025;
    const ez = this.leftHandPos.z - 0.075;

    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeAges[i] += dt * 0.85;
      if (this.smokeAges[i] >= 1) {
        this.smokeAges[i] -= 1;
      }
      const age = this.smokeAges[i];
      // Wispy stream drifting upward & left toward cracked driver window
      this.smokePositions[i * 3] = ex - age * 0.22 + Math.sin(this.elapsedTime * 3.4 + i) * 0.014;
      this.smokePositions[i * 3 + 1] = ey + age * 0.19;
      this.smokePositions[i * 3 + 2] = ez - age * 0.04 + Math.cos(this.elapsedTime * 2.5 + i) * 0.01;
    }
    this.smokePoints.geometry.attributes.position.needsUpdate = true;

    const puffGlow = this.activeLeftAction.type === 'puff' ? 2.8 : 1.35 + Math.sin(this.elapsedTime * 4) * 0.25;
    this.emberMat.emissiveIntensity = puffGlow;
  }

  public update(
    dt: number,
    visible: boolean,
    wheelRotZ: number,
    clutch: number,
    brake: number,
    throttle: number,
    handbrakeOn: boolean
  ): void {
    this.group.visible = visible;
    if (!visible) {
      this.bottleInHand = false;
      this.handBottleGroup.visible = false;
      return;
    }

    this.elapsedTime += dt;

    // 1. Advance hand action timers
    if (this.activeRightAction.type !== 'wheel') {
      this.activeRightAction.timer += dt;
      if (this.activeRightAction.timer >= this.activeRightAction.duration) {
        this.activeRightAction.type = 'wheel';
      }
    }
    if (this.activeLeftAction.type !== 'wheel') {
      this.activeLeftAction.timer += dt;
      if (this.activeLeftAction.timer >= this.activeLeftAction.duration) {
        this.activeLeftAction.type = 'wheel';
      }
    }

    const handAlpha = 1 - Math.exp(-16 * dt);

    // 2. Left Hand Target (9 o'clock on wheel OR left stalk OR cigarette puff)
    let leftPitch = 0.18;
    let leftRoll = wheelRotZ * 0.45;
    if (this.activeLeftAction.type === 'left_stalk') {
      _vTarget.set(-0.47, 0.81, -0.43);
    } else if (this.activeLeftAction.type === 'puff') {
      const p = this.activeLeftAction.timer / this.activeLeftAction.duration;
      if (p < 0.25 || p > 0.75) {
        this.getWheelGripPos(Math.PI, wheelRotZ, _vTarget);
      } else {
        _vTarget.set(-0.42, 0.96, -0.16);
        leftPitch = 0.42;
        leftRoll = -0.25;
      }
    } else {
      this.getWheelGripPos(Math.PI, wheelRotZ, _vTarget);
    }

    this.leftHandPos.lerp(_vTarget, handAlpha);
    this.leftHand.root.position.copy(this.leftHandPos);
    this.leftHand.root.rotation.set(leftPitch, 0.14, leftRoll);
    this.updateFingers(
      this.leftHand,
      this.getTargetFingerCurls(this.activeLeftAction.type, wheelRotZ, true),
      dt,
      0
    );

    // 3. Right Hand Target (3 o'clock OR shift / handbrake / ignition / wiper stalk / horn / drink)
    let rightPitch = 0.22;
    let rightRoll = wheelRotZ * 0.45;
    this.bottleInHand = false;

    if (this.activeRightAction.type === 'shift') {
      const g = this.activeRightAction.gearTarget ?? 'N';
      _vTarget.copy(this.shifterTargets[g]);
      if (this.activeRightAction.timer < 0.14) _vTarget.y += 0.04;
    } else if (this.activeRightAction.type === 'handbrake') {
      _vTarget.set(-0.06, handbrakeOn ? 0.61 : 0.54, -0.18);
    } else if (this.activeRightAction.type === 'ignition') {
      _vTarget.set(-0.24, 0.77, -0.42);
    } else if (this.activeRightAction.type === 'right_stalk') {
      _vTarget.set(-0.21, 0.81, -0.43);
    } else if (this.activeRightAction.type === 'horn') {
      _vTarget.set(-0.34, 0.84, -0.31);
    } else if (this.activeRightAction.type === 'drink') {
      const p = this.activeRightAction.timer / this.activeRightAction.duration;
      if (p < 0.22) {
        // Reach down to console cupholder
        _vTarget.set(-0.03, 0.61, -0.42);
        rightPitch = -0.15;
      } else if (p < 0.72) {
        // Lift bottle up to sip (framed cleanly in both landscape & portrait FOV)
        this.bottleInHand = true;
        _vTarget.set(-0.23, 0.96, -0.14);
        rightPitch = 0.65;
        rightRoll = 0.24;
      } else if (p < 0.88) {
        // Set bottle back in cupholder
        this.bottleInHand = true;
        _vTarget.set(-0.03, 0.61, -0.42);
        rightPitch = -0.15;
      } else {
        this.getWheelGripPos(0, wheelRotZ, _vTarget);
      }
    } else {
      this.getWheelGripPos(0, wheelRotZ, _vTarget);
    }

    this.handBottleGroup.visible = this.bottleInHand;

    this.rightHandPos.lerp(_vTarget, handAlpha);
    this.rightHand.root.position.copy(this.rightHandPos);
    this.rightHand.root.rotation.set(rightPitch, -0.14, rightRoll);
    this.updateFingers(
      this.rightHand,
      this.getTargetFingerCurls(this.activeRightAction.type, wheelRotZ, false),
      dt,
      2.1
    );

    // 4. Sculpted Arm Segments + Cuff Rings
    const lShoulder = new THREE.Vector3(-0.5, 0.88, 0.14);
    const lElbow = new THREE.Vector3(-0.56, 0.7, -0.06);
    orientLimb(this.leftUpperArm, lShoulder, lElbow);
    orientLimb(this.leftForearm, lElbow, this.leftHandPos);
    _vA.copy(lElbow).lerp(this.leftHandPos, 0.86);
    this.leftCuffRing.position.copy(_vA);
    this.leftCuffRing.quaternion.copy(this.leftForearm.quaternion);

    const rShoulder = new THREE.Vector3(-0.18, 0.88, 0.14);
    const rElbow = new THREE.Vector3(
      this.activeRightAction.type === 'shift' ||
        this.activeRightAction.type === 'handbrake' ||
        this.activeRightAction.type === 'drink'
        ? -0.08
        : -0.12,
      0.68,
      -0.07
    );
    orientLimb(this.rightUpperArm, rShoulder, rElbow);
    orientLimb(this.rightForearm, rElbow, this.rightHandPos);
    _vA.copy(rElbow).lerp(this.rightHandPos, 0.86);
    this.rightCuffRing.position.copy(_vA);
    this.rightCuffRing.quaternion.copy(this.rightForearm.quaternion);

    this.updateCigaretteSmoke(dt);

    // 5. Left Leg & Shoe -> Tracks Analog Clutch Pedal (0..1)
    const lHip = new THREE.Vector3(-0.45, 0.43, 0.04);
    const lKnee = new THREE.Vector3(-0.47, 0.56 - clutch * 0.03, -0.24 - clutch * 0.04);
    const lFoot = new THREE.Vector3(-0.47, 0.39 - clutch * 0.03, -0.57 - clutch * 0.065);
    orientLimb(this.leftThigh, lHip, lKnee);
    orientLimb(this.leftShin, lKnee, lFoot);
    this.leftShoe.position.copy(lFoot);
    this.leftShoe.rotation.x = -0.35 - clutch * 0.38;

    // 6. Right Leg & Shoe -> Glides between Brake (-0.34) & Gas (-0.22)
    const targetRightX = brake > 0.05 ? -0.34 : -0.22;
    this.rightFootX += (targetRightX - this.rightFootX) * (1 - Math.exp(-18 * dt));
    const rightPress = brake > 0.05 ? brake : throttle;

    const rHip = new THREE.Vector3(-0.23, 0.43, 0.04);
    const rKnee = new THREE.Vector3(
      (this.rightFootX + -0.23) * 0.5,
      0.56 - rightPress * 0.03,
      -0.24 - rightPress * 0.04
    );
    const rFoot = new THREE.Vector3(
      this.rightFootX,
      0.39 - rightPress * 0.03,
      -0.57 - rightPress * 0.065
    );
    orientLimb(this.rightThigh, rHip, rKnee);
    orientLimb(this.rightShin, rKnee, rFoot);
    this.rightShoe.position.copy(rFoot);
    this.rightShoe.rotation.x = -0.35 - rightPress * 0.38;
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
