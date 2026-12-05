import * as THREE from 'three';
import {
  JUNCTION_Z_POSITIONS,
  PedestrianAgent,
  TrafficManager,
  TrafficVehicle,
  TrafficVehicleKind,
} from '../sim/TrafficManager';

/**
 * TrafficRenderer.ts
 * Pooled 3D pixel-art AI vehicles (sedan, hatchback, auto-rickshaw, truck, motorbike),
 * cheap emissive headlight/taillight glow sprites (zero real-time lights!),
 * signalized junctions (R/Y/G traffic lights + zebra crossings), and pedestrians.
 */

function createGlowSpriteTex(hexColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, hexColor);
  g.addColorStop(0.45, hexColor + '66');
  g.addColorStop(1, hexColor + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

interface PooledVehicleMesh {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
  wheels: THREE.Mesh[];
  kind: TrafficVehicleKind;
}

interface JunctionMeshGroup {
  redLensMat: THREE.MeshStandardMaterial;
  yellowLensMat: THREE.MeshStandardMaterial;
  greenLensMat: THREE.MeshStandardMaterial;
}

interface PooledPedMesh {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
}

export class TrafficRenderer {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly vehicleMeshes: PooledVehicleMesh[] = [];
  private readonly junctionMeshes: JunctionMeshGroup[] = [];
  private readonly pedestrianMeshes: PooledPedMesh[] = [];

  private readonly headSpriteMat: THREE.SpriteMaterial;
  private readonly tailSpriteMat: THREE.SpriteMaterial;

  constructor(traffic: TrafficManager) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      this.textures.push(t);
      return t;
    };

    const headGlowTex = trackTex(createGlowSpriteTex('#ffeac2'));
    const tailGlowTex = trackTex(createGlowSpriteTex('#ff3848'));

    this.headSpriteMat = trackMat(
      new THREE.SpriteMaterial({
        map: headGlowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.tailSpriteMat = trackMat(
      new THREE.SpriteMaterial({
        map: tailGlowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    const darkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.88 })
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0b1622, roughness: 0.25, metalness: 0.2 })
    );
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.29, 0.29, 0.2, 10));
    wheelGeo.rotateZ(Math.PI / 2);

    const headLampGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.06));
    const tailLampGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.06));
    const headBulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3d6,
        emissive: 0xffdfa8,
        emissiveIntensity: 1.9,
      })
    );

    // 1. Pre-build 10 pooled AI vehicle meshes matching TrafficManager pool slots
    for (const v of traffic.vehicles) {
      const mesh = this.buildVehicleMesh(
        v,
        trackGeo,
        trackMat,
        darkMat,
        glassMat,
        wheelGeo,
        headLampGeo,
        tailLampGeo,
        headBulbMat
      );
      mesh.root.visible = false;
      this.vehicleMeshes.push(mesh);
      this.group.add(mesh.root);
    }

    // 2. Build Signalized Junctions + Painted Zebra Crossings + Traffic Light Poles
    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x252d38, roughness: 0.75 }));
    const zebraMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9aa6b5, roughness: 0.82 })
    );
    const stopLineGeo = trackGeo(new THREE.PlaneGeometry(15.6, 0.38));
    const zebraStripeGeo = trackGeo(new THREE.PlaneGeometry(0.75, 2.8));
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 6));
    const armGeo = trackGeo(new THREE.BoxGeometry(4.6, 0.14, 0.14));
    const housingGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.15, 0.35));
    const lensGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.08));

    for (const jz of JUNCTION_Z_POSITIONS) {
      // Zebra stripes across road at jz + 5.2
      for (let s = -6; s <= 6; s += 1.6) {
        const stripe = new THREE.Mesh(zebraStripeGeo, zebraMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(s, 0.032, jz + 5.2);
        this.group.add(stripe);
      }
      // Stop lines
      const stopNear = new THREE.Mesh(stopLineGeo, zebraMat);
      stopNear.rotation.x = -Math.PI / 2;
      stopNear.position.set(0, 0.032, jz + 8.0);
      const stopFar = new THREE.Mesh(stopLineGeo, zebraMat);
      stopFar.rotation.x = -Math.PI / 2;
      stopFar.position.set(0, 0.032, jz - 8.0);
      this.group.add(stopNear, stopFar);

      // Traffic signal mast on right shoulder
      const mast = new THREE.Mesh(poleGeo, poleMat);
      mast.position.set(8.8, 2.7, jz);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(6.6, 5.2, jz);
      const housing = new THREE.Mesh(housingGeo, darkMat);
      housing.position.set(4.8, 4.9, jz);
      this.group.add(mast, arm, housing);

      const redLensMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x3b0a0a, emissive: 0xef4444, emissiveIntensity: 0 })
      );
      const yellowLensMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x3d2a06, emissive: 0xf59e0b, emissiveIntensity: 0 })
      );
      const greenLensMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x06381b, emissive: 0x22c55e, emissiveIntensity: 0 })
      );

      const addLensPair = (yOff: number, mat: THREE.MeshStandardMaterial) => {
        const front = new THREE.Mesh(lensGeo, mat);
        front.position.set(4.8, 4.9 + yOff, jz + 0.19);
        const back = new THREE.Mesh(lensGeo, mat);
        back.position.set(4.8, 4.9 + yOff, jz - 0.19);
        this.group.add(front, back);
      };
      addLensPair(0.34, redLensMat);
      addLensPair(0.0, yellowLensMat);
      addLensPair(-0.34, greenLensMat);

      this.junctionMeshes.push({ redLensMat, yellowLensMat, greenLensMat });
    }

    // 3. Build Pedestrian Meshes
    const coatColors = [0x3b668c, 0x7c3e45, 0x3b6e58, 0x7a6539];
    const headGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24));
    const torsoGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.56, 0.24));
    const legGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.52, 0.14));
    legGeo.translate(0, -0.26, 0);
    const headMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc29274, roughness: 0.85 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));

    for (let i = 0; i < traffic.pedestrians.length; i++) {
      const pedRoot = new THREE.Group();
      const coatMat = trackMat(
        new THREE.MeshStandardMaterial({ color: coatColors[i % coatColors.length], roughness: 0.9 })
      );
      const torso = new THREE.Mesh(torsoGeo, coatMat);
      torso.position.y = 0.82;
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 1.24;
      const leftLeg = new THREE.Mesh(legGeo, pantsMat);
      leftLeg.position.set(-0.09, 0.54, 0);
      const rightLeg = new THREE.Mesh(legGeo, pantsMat);
      rightLeg.position.set(0.09, 0.54, 0);
      pedRoot.add(torso, head, leftLeg, rightLeg);
      this.pedestrianMeshes.push({ root: pedRoot, leftLeg, rightLeg });
      this.group.add(pedRoot);
    }
  }

  private buildVehicleMesh(
    v: TrafficVehicle,
    trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
    trackMat: <T extends THREE.Material>(m: T) => T,
    darkMat: THREE.Material,
    glassMat: THREE.Material,
    wheelGeo: THREE.BufferGeometry,
    headLampGeo: THREE.BufferGeometry,
    tailLampGeo: THREE.BufferGeometry,
    headBulbMat: THREE.Material
  ): PooledVehicleMesh {
    const root = new THREE.Group();
    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: v.colorHex,
        roughness: 0.55,
        metalness: 0.25,
      })
    );
    const brakeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c1111,
        emissive: 0xef4444,
        emissiveIntensity: 0.65,
      })
    );
    const leftIndMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x452708,
        emissive: 0xf59e0b,
        emissiveIntensity: 0,
      })
    );
    const rightIndMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x452708,
        emissive: 0xf59e0b,
        emissiveIntensity: 0,
      })
    );

    const wheels: THREE.Mesh[] = [];
    const addWheel = (wx: number, wy: number, wz: number, scale = 1) => {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(wx, wy, wz);
      w.scale.setScalar(scale);
      wheels.push(w);
      root.add(w);
    };

    const addHeadSprite = (sx: number, sy: number, sz: number) => {
      const sp = new THREE.Sprite(this.headSpriteMat);
      sp.position.set(sx, sy, sz);
      sp.scale.set(1.25, 0.9, 1);
      root.add(sp);
    };
    const addTailSprite = (sx: number, sy: number, sz: number) => {
      const sp = new THREE.Sprite(this.tailSpriteMat);
      sp.position.set(sx, sy, sz);
      sp.scale.set(1.05, 0.75, 1);
      root.add(sp);
    };

    if (v.kind === 'rickshaw') {
      // 3-wheel auto-rickshaw: yellow/green lower body + black canvas roof + single front wheel
      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.28, 0.62, 2.35)), bodyMat);
      lower.position.set(0, 0.54, 0);
      const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.74, 1.85)), darkMat);
      canopy.position.set(0, 1.22, 0.18);
      const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.48, 0.08)), glassMat);
      windshield.position.set(0, 1.15, -0.78);
      root.add(lower, canopy, windshield);

      addWheel(0, 0.24, -0.92, 0.8);
      addWheel(-0.62, 0.24, 0.85, 0.8);
      addWheel(0.62, 0.24, 0.85, 0.8);

      const hl = new THREE.Mesh(headLampGeo, headBulbMat);
      hl.position.set(0, 0.58, -1.2);
      root.add(hl);
      addHeadSprite(0, 0.58, -1.25);

      const tlL = new THREE.Mesh(tailLampGeo, brakeMat);
      tlL.position.set(-0.46, 0.56, 1.2);
      const tlR = new THREE.Mesh(tailLampGeo, brakeMat);
      tlR.position.set(0.46, 0.56, 1.2);
      root.add(tlL, tlR);
      addTailSprite(-0.46, 0.56, 1.25);
      addTailSprite(0.46, 0.56, 1.25);
    } else if (v.kind === 'truck') {
      // Box delivery truck
      const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 1.25, 1.55)), bodyMat);
      cab.position.set(0, 0.96, -1.78);
      const cargo = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.08, 1.85, 3.65)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 }))
      );
      cargo.position.set(0, 1.32, 0.86);
      const wind = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.54, 0.08)), glassMat);
      wind.position.set(0, 1.26, -2.56);
      root.add(cab, cargo, wind);

      addWheel(-0.98, 0.34, -1.72, 1.15);
      addWheel(0.98, 0.34, -1.72, 1.15);
      addWheel(-0.98, 0.34, 1.75, 1.15);
      addWheel(0.98, 0.34, 1.75, 1.15);

      const hlL = new THREE.Mesh(headLampGeo, headBulbMat);
      hlL.position.set(-0.72, 0.62, -2.57);
      const hlR = new THREE.Mesh(headLampGeo, headBulbMat);
      hlR.position.set(0.72, 0.62, -2.57);
      root.add(hlL, hlR);
      addHeadSprite(-0.72, 0.62, -2.62);
      addHeadSprite(0.72, 0.62, -2.62);

      const tlL = new THREE.Mesh(tailLampGeo, brakeMat);
      tlL.position.set(-0.78, 0.62, 2.71);
      const tlR = new THREE.Mesh(tailLampGeo, brakeMat);
      tlR.position.set(0.78, 0.62, 2.71);
      root.add(tlL, tlR);
      addTailSprite(-0.78, 0.62, 2.76);
      addTailSprite(0.78, 0.62, 2.76);
    } else if (v.kind === 'motorbike') {
      // Sleek motorbike + rider silhouette
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.44, 1.48)), bodyMat);
      frame.position.set(0, 0.56, 0);
      const riderTorso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.52, 0.32)), darkMat);
      riderTorso.position.set(0, 1.02, 0.14);
      riderTorso.rotation.x = 0.25;
      const helmet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.26, 0.28)), bodyMat);
      helmet.position.set(0, 1.38, 0.04);
      root.add(frame, riderTorso, helmet);

      addWheel(0, 0.28, -0.68, 0.85);
      addWheel(0, 0.28, 0.68, 0.85);

      const hl = new THREE.Mesh(headLampGeo, headBulbMat);
      hl.position.set(0, 0.78, -0.78);
      root.add(hl);
      addHeadSprite(0, 0.78, -0.84);

      const tl = new THREE.Mesh(tailLampGeo, brakeMat);
      tl.position.set(0, 0.66, 0.82);
      root.add(tl);
      addTailSprite(0, 0.66, 0.88);
    } else {
      // Sedan or Hatchback
      const len = v.kind === 'sedan' ? 4.15 : 3.65;
      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.54, len)), bodyMat);
      lower.position.set(0, 0.52, 0);
      const cabinLen = v.kind === 'sedan' ? 1.85 : 2.15;
      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.52, cabinLen)), bodyMat);
      cabin.position.set(0, 1.02, v.kind === 'sedan' ? 0.12 : 0.28);
      const glass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.51, 0.42, cabinLen - 0.18)),
        glassMat
      );
      glass.position.copy(cabin.position);
      root.add(lower, cabin, glass);

      const wz = len * 0.32;
      addWheel(-0.82, 0.29, -wz, 1);
      addWheel(0.82, 0.29, -wz, 1);
      addWheel(-0.82, 0.29, wz, 1);
      addWheel(0.82, 0.29, wz, 1);

      const fz = -len * 0.5 - 0.02;
      const rz = len * 0.5 + 0.02;
      const hlL = new THREE.Mesh(headLampGeo, headBulbMat);
      hlL.position.set(-0.6, 0.56, fz);
      const hlR = new THREE.Mesh(headLampGeo, headBulbMat);
      hlR.position.set(0.6, 0.56, fz);
      root.add(hlL, hlR);
      addHeadSprite(-0.6, 0.56, fz - 0.05);
      addHeadSprite(0.6, 0.56, fz - 0.05);

      const tlL = new THREE.Mesh(tailLampGeo, brakeMat);
      tlL.position.set(-0.6, 0.6, rz);
      const tlR = new THREE.Mesh(tailLampGeo, brakeMat);
      tlR.position.set(0.6, 0.6, rz);
      root.add(tlL, tlR);
      addTailSprite(-0.6, 0.6, rz + 0.05);
      addTailSprite(0.6, 0.6, rz + 0.05);

      const indGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.09, 0.08));
      const ilB = new THREE.Mesh(indGeo, leftIndMat);
      ilB.position.set(-0.78, 0.6, rz);
      const irB = new THREE.Mesh(indGeo, rightIndMat);
      irB.position.set(0.78, 0.6, rz);
      root.add(ilB, irB);
    }

    return {
      root,
      bodyMat,
      brakeMat,
      leftIndMat,
      rightIndMat,
      wheels,
      kind: v.kind,
    };
  }

  public update(traffic: TrafficManager, blinkOn: boolean): void {
    // 1. Update pooled vehicle positions, rotation & brake/indicator emissives
    for (let i = 0; i < traffic.vehicles.length; i++) {
      const v = traffic.vehicles[i];
      const m = this.vehicleMeshes[i];
      if (!m) continue;
      m.root.visible = v.active;
      if (!v.active) continue;

      m.root.position.set(v.x, 0, v.z);
      // dirZ = -1 faces -Z (0 rad); dirZ = +1 faces +Z (PI rad)
      m.root.rotation.y = v.dirZ === -1 ? 0 : Math.PI;
      m.brakeMat.emissiveIntensity = v.braking ? 2.6 : 0.6;
      m.leftIndMat.emissiveIntensity = v.indicator === 'left' && blinkOn ? 2.2 : 0;
      m.rightIndMat.emissiveIntensity = v.indicator === 'right' && blinkOn ? 2.2 : 0;

      for (const w of m.wheels) {
        w.rotation.x = -v.wheelRotRad;
      }
    }

    // 2. Update Junction Traffic Light Lenses
    for (let i = 0; i < traffic.junctions.length; i++) {
      const j = traffic.junctions[i];
      const jm = this.junctionMeshes[i];
      if (!jm) continue;
      jm.redLensMat.emissiveIntensity = j.phase === 'red' ? 2.8 : 0.08;
      jm.yellowLensMat.emissiveIntensity = j.phase === 'yellow' ? 2.8 : 0.08;
      jm.greenLensMat.emissiveIntensity = j.phase === 'green' ? 2.6 : 0.08;
    }

    // 3. Update Pedestrians
    for (let i = 0; i < traffic.pedestrians.length; i++) {
      const p: PedestrianAgent = traffic.pedestrians[i];
      const pm = this.pedestrianMeshes[i];
      if (!pm) continue;
      pm.root.visible = p.active;
      pm.root.position.set(p.x, 0, p.z);
      pm.root.rotation.y = p.dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
      const swing = p.crossing ? Math.sin(p.walkPhase) * 0.48 : 0;
      pm.leftLeg.rotation.x = swing;
      pm.rightLeg.rotation.x = -swing;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
