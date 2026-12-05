import * as THREE from 'three';

/**
 * NightEnvironment.ts
 * Low-res point-filtered procedural textures (64x64 to 256x256) for the 3D pixel-art
 * night aesthetic, fake wet-asphalt reflection environment cubemap, gauge dial artwork,
 * and rain particle system.
 */

function makePixelTex(
  canvas: HTMLCanvasElement,
  srgb = true,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function createNightAsphaltTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e242e';
  ctx.fillRect(0, 0, size, size);

  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const v = 24 + Math.floor(rand() * 16);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Dark tire wear grooves across all 4 lanes
  ctx.fillStyle = 'rgba(8, 12, 18, 0.42)';
  ctx.fillRect(16, 0, 12, size);
  ctx.fillRect(42, 0, 12, size);
  ctx.fillRect(74, 0, 12, size);
  ctx.fillRect(100, 0, 12, size);

  // Outer faded white edge lines
  ctx.fillStyle = '#9aa8b8';
  ctx.fillRect(4, 0, 3, size);
  ctx.fillRect(size - 7, 0, 3, size);

  // Dashed white lane dividers between lanes 1/2 (x=37) and lanes 3/4 (x=89)
  ctx.fillStyle = '#8b99ab';
  ctx.fillRect(37, 10, 2, 34);
  ctx.fillRect(37, 74, 2, 34);
  ctx.fillRect(89, 10, 2, 34);
  ctx.fillRect(89, 74, 2, 34);

  // Double amber center median line
  ctx.fillStyle = '#cf8a2e';
  ctx.fillRect(size / 2 - 3, 0, 2, size);
  ctx.fillRect(size / 2 + 1, 0, 2, size);

  return makePixelTex(canvas, true, 1, 110);
}

/**
 * Wet asphalt roughness map: dark patches = glossy puddles reflecting streetlamps & headlights!
 */
export function createWetAsphaltRoughnessTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, size, size);

  let seed = 8812;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Puddle streaks stretched slightly along road direction
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 10 + rand() * 24;
    const h = 18 + rand() * 38;
    const v = 18 + Math.floor(rand() * 36); // Low roughness = mirror-wet sheen
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, w, h);
  }
  // Micro-pixel grain
  for (let i = 0; i < 450; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = 50 + Math.floor(rand() * 90);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  return makePixelTex(canvas, false, 2, 110);
}

export function createNightGrassTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1c18';
  ctx.fillRect(0, 0, size, size);

  let seed = 551;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const g = 20 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.52)},${g},${Math.floor(g * 0.72)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  return makePixelTex(canvas, true, 70, 210);
}

export function createWornDashTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1e23';
  ctx.fillRect(0, 0, size, size);

  let seed = 313;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 600; i++) {
    const v = 20 + Math.floor(rand() * 18);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
  }
  return makePixelTex(canvas, true, 4, 4);
}

export function createFabricTexture(baseHex: string, speckHex: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = speckHex;
  for (let y = 0; y < size; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < size; x += 2) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return makePixelTex(canvas, true, 2, 2);
}

/**
 * Creates a dim amber-backlit 128x64 pixel-art instrument cluster texture
 * mounted directly inside the car's interior binnacle!
 */
export function createCockpitGaugeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#07080a';
  ctx.fillRect(0, 0, 128, 64);

  // Two dim orange/amber analog dials
  const drawDial = (cx: number, cy: number, r: number, redlineStart?: number) => {
    ctx.strokeStyle = '#6b3e14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI * 1.2 + (i / 8) * Math.PI * 1.4;
      const x1 = cx + Math.cos(a) * (r - 4);
      const y1 = cy + Math.sin(a) * (r - 4);
      const x2 = cx + Math.cos(a) * (r - 1);
      const y2 = cy + Math.sin(a) * (r - 1);
      ctx.strokeStyle = redlineStart && i >= redlineStart ? '#b91c1c' : '#e08b36';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    // Center cap
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
  };

  drawDial(34, 32, 22, 7); // Tach
  drawDial(94, 32, 22); // Speedo

  // Small center digital gear readout box
  ctx.fillStyle = '#181008';
  ctx.fillRect(58, 22, 12, 18);
  ctx.strokeStyle = '#854d0e';
  ctx.strokeRect(58, 22, 12, 18);

  return makePixelTex(canvas, true, 1, 1);
}

/**
 * Baked night reflection environment scene for PMREMGenerator:
 * dark midnight indigo sky + warm orange streetlamp streaks along the horizon
 * so the wet road and car glass reflect moody streaks at practically zero GPU cost.
 */
export function createNightReflectionScene(): THREE.Scene {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x040912);

  const skyBand = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x091628, side: THREE.BackSide })
  );
  envScene.add(skyBand);

  // Subtle distant amber streetlamp specular glints (small & muted so road stays dark blue-slate)
  const lampGeo = new THREE.BoxGeometry(0.32, 0.22, 0.85);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x9c6026 });
  for (let i = -3; i <= 3; i++) {
    const m = new THREE.Mesh(lampGeo, lampMat);
    m.position.set(i * 4.2, 3.6, -15);
    envScene.add(m);
  }
  const coolMoon = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x4b7eb5 })
  );
  coolMoon.position.set(-8, 12, -14);
  envScene.add(coolMoon);

  return envScene;
}

/**
 * Lightweight 3D rain streaks surrounding the car camera.
 */
export class NightRainSystem {
  public readonly lines: THREE.LineSegments;
  private readonly positions: Float32Array;
  private readonly count = 260;
  private readonly boxW = 18;
  private readonly boxH = 10;
  private readonly boxD = 22;
  private readonly mat: THREE.LineBasicMaterial;
  private readonly geo: THREE.BufferGeometry;

  constructor() {
    this.positions = new Float32Array(this.count * 6);
    let seed = 404;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < this.count; i++) {
      const x = (rand() - 0.5) * this.boxW;
      const y = rand() * this.boxH;
      const z = (rand() - 0.5) * this.boxD;
      this.positions[i * 6] = x;
      this.positions[i * 6 + 1] = y;
      this.positions[i * 6 + 2] = z;
      this.positions[i * 6 + 3] = x - 0.04;
      this.positions[i * 6 + 4] = y - 0.55;
      this.positions[i * 6 + 5] = z + 0.12;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mat = new THREE.LineBasicMaterial({
      color: 0x7ba4c4,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  public update(dt: number, enabled: boolean, anchorX: number, anchorZ: number): void {
    this.lines.visible = enabled;
    if (!enabled) return;

    this.lines.position.set(anchorX, 0, anchorZ);
    const fall = dt * 16.5;
    for (let i = 0; i < this.count; i++) {
      const idx = i * 6;
      this.positions[idx + 1] -= fall;
      this.positions[idx + 4] -= fall;
      if (this.positions[idx + 1] < 0) {
        this.positions[idx + 1] += this.boxH;
        this.positions[idx + 4] += this.boxH;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
