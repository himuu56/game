import * as THREE from 'three';

/**
 * ProceduralTextures.ts
 * Zero-dependency CanvasTexture generators for asphalt, grass shoulders,
 * radial contact shadows, and road distance signs.
 */

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base dark tarmac
  ctx.fillStyle = '#2c3036';
  ctx.fillRect(0, 0, size, size);

  // Deterministic asphalt aggregate speckle
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 16000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.floor(32 + rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire-wear tracks in both lanes
  const leftTrack = ctx.createLinearGradient(size * 0.2, 0, size * 0.42, 0);
  leftTrack.addColorStop(0, 'rgba(15,17,20,0)');
  leftTrack.addColorStop(0.5, 'rgba(15,17,20,0.22)');
  leftTrack.addColorStop(1, 'rgba(15,17,20,0)');
  ctx.fillStyle = leftTrack;
  ctx.fillRect(size * 0.2, 0, size * 0.22, size);

  const rightTrack = ctx.createLinearGradient(size * 0.58, 0, size * 0.8, 0);
  rightTrack.addColorStop(0, 'rgba(15,17,20,0)');
  rightTrack.addColorStop(0.5, 'rgba(15,17,20,0.22)');
  rightTrack.addColorStop(1, 'rgba(15,17,20,0)');
  ctx.fillStyle = rightTrack;
  ctx.fillRect(size * 0.58, 0, size * 0.22, size);

  // Outer solid white edge lines
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(18, 0, 12, size);
  ctx.fillRect(size - 30, 0, 12, size);

  // Amber dashed center divider
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(size / 2 - 6, 36, 12, 180);
  ctx.fillRect(size / 2 - 6, 292, 12, 180);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 90);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAsphaltBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 4242;
  for (let i = 0; i < size * size; i++) {
    seed = (seed * 16807) % 2147483647;
    const v = 100 + Math.floor(((seed - 1) / 2147483646) * 110);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 220);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f5d38';
  ctx.fillRect(0, 0, size, size);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const g = 75 + Math.floor(rand() * 35);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.56)})`;
    ctx.fillRect(x, y, 3, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 180);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.12,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(8, 10, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 10, 14, 0.36)');
  grad.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(title: string, subtitle: string, bg = '#1e3a8a'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 256, 84, 448);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, 256, 136, 448);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
