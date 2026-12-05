import * as THREE from 'three';
import { DebugVisualFlags, getPixelBlockSize, VisualSettings } from './VisualSettings';

/**
 * PixelPostPipeline.ts
 * Renders the 3D scene to a low-resolution HDR HalfFloat WebGLRenderTarget with
 * NearestFilter (Point filtering), then executes:
 * - High-threshold (>1.1 HDR) clamped bloom so only real light emitters glow
 * - ACES Filmic tonemapping (compensates for offscreen render target bypassing renderer tonemap)
 * - Toggleable neutral-cool night color grading
 * - Linear -> sRGB conversion
 * - 4x4 Bayer ordered dithering
 * - Balanced 48-color cool midnight + localized warm-source palette LUT
 * - Subtle animated film grain & vignette
 */

// 48-color balanced Moody Night palette (RGB 0..255):
// Deep navy/teal shadows, neutral charcoal/slate asphalt & dash, forest teal,
// crimson body & tail reds, denim/skin tones, and warm amber/white ONLY for light sources.
const NIGHT_PALETTE_HEX = [
  // Deep midnight blues & teal shadows (10)
  0x03070d, 0x060d17, 0x0a1422, 0x0f1c2e, 0x15263c,
  0x1c324c, 0x25405e, 0x305072, 0x3f6488, 0x567fa4,
  // Neutral cool asphalt, interior charcoal & chrome grays (10)
  0x0b0d11, 0x14171d, 0x1e222a, 0x292e38, 0x373e4a,
  0x48505e, 0x5c6676, 0x748092, 0x919db0, 0xb6c1d1,
  // Night pines, grass & cyan rain (6)
  0x081613, 0x0f241f, 0x17362e, 0x234c40, 0x366959, 0x629688,
  // Burgundy car paint & tail lights (8)
  0x22080a, 0x380c10, 0x571319, 0x7a1c24, 0xa32630,
  0xd43844, 0xf26b75, 0xffc2c6,
  // Interior denim & skin tones (6)
  0x1a2840, 0x2a4063, 0x3c5882, 0x73523d, 0x996f54, 0xbf8f70,
  // Warm amber/sodium highlights & headlight whites (8)
  0x4d270a, 0x7a3d0f, 0xad5916, 0xd97b22, 0xf2a13b,
  0xffcb6e, 0xffe8b0, 0xfff8eb,
];

function createPaletteTexture(): THREE.DataTexture {
  const count = NIGHT_PALETTE_HEX.length;
  const data = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const hex = NIGHT_PALETTE_HEX[i];
    data[i * 4] = (hex >> 16) & 0xff;
    data[i * 4 + 1] = (hex >> 8) & 0xff;
    data[i * 4 + 2] = hex & 0xff;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, count, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class PixelPostPipeline {
  private renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private paletteTex: THREE.DataTexture;
  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private quadMat: THREE.ShaderMaterial;
  private quadGeo: THREE.PlaneGeometry;

  public readonly isHdrTarget: boolean;

  private lowWidth = 480;
  private lowHeight = 270;
  private screenWidth = 1280;
  private screenHeight = 720;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    settings: VisualSettings,
    debugFlags: DebugVisualFlags
  ) {
    this.renderer = renderer;
    this.screenWidth = Math.max(1, width);
    this.screenHeight = Math.max(1, height);

    const { w, h } = this.computeTargetSize(this.screenWidth, this.screenHeight, settings.pixelation);
    this.lowWidth = w;
    this.lowHeight = h;

    // Enable HDR HalfFloatType render target when WebGL2 supports float/half-float color buffers
    const gl = renderer.getContext();
    const canHalfFloat =
      renderer.capabilities.isWebGL2 &&
      Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.isHdrTarget = canHalfFloat;

    this.target = new THREE.WebGLRenderTarget(this.lowWidth, this.lowHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      colorSpace: THREE.NoColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.target.texture.generateMipmaps = false;

    this.paletteTex = createPaletteTexture();

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.quadMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tPalette: { value: this.paletteTex },
        uResolution: { value: new THREE.Vector2(this.lowWidth, this.lowHeight) },
        uTime: { value: 0 },
        uPaletteEnabled: { value: settings.paletteQuantize && debugFlags.palette ? 1 : 0 },
        uDitherEnabled: { value: settings.bayerDither && debugFlags.dithering ? 1 : 0 },
        uBloomEnabled: { value: settings.bloom && debugFlags.bloom ? 1 : 0 },
        uColorGradingEnabled: { value: debugFlags.colorGrading ? 1 : 0 },
        uGrainEnabled: { value: settings.filmGrain ? 1 : 0 },
        uVignetteEnabled: { value: settings.vignette ? 1 : 0 },
        uImpairedAmount: { value: settings.impairedSway ? 1 : 0 },
        uBloomThreshold: { value: canHalfFloat ? 1.12 : 0.88 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tPalette;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uPaletteEnabled;
        uniform float uDitherEnabled;
        uniform float uBloomEnabled;
        uniform float uColorGradingEnabled;
        uniform float uGrainEnabled;
        uniform float uVignetteEnabled;
        uniform float uImpairedAmount;
        uniform float uBloomThreshold;
        varying vec2 vUv;

        vec3 acesTonemap(vec3 x) {
          float a = 2.51;
          float b = 0.03;
          float c = 2.43;
          float d = 0.59;
          float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        float bayer4x4(vec2 p) {
          int x = int(mod(p.x, 4.0));
          int y = int(mod(p.y, 4.0));
          int idx = x + y * 4;
          float m = 0.0;
          if (idx == 0) m = 0.0;
          else if (idx == 1) m = 8.0;
          else if (idx == 2) m = 2.0;
          else if (idx == 3) m = 10.0;
          else if (idx == 4) m = 12.0;
          else if (idx == 5) m = 4.0;
          else if (idx == 6) m = 14.0;
          else if (idx == 7) m = 6.0;
          else if (idx == 8) m = 3.0;
          else if (idx == 9) m = 11.0;
          else if (idx == 10) m = 1.0;
          else if (idx == 11) m = 9.0;
          else if (idx == 12) m = 15.0;
          else if (idx == 13) m = 7.0;
          else if (idx == 14) m = 13.0;
          else m = 5.0;
          return (m + 0.5) / 16.0 - 0.5;
        }

        vec3 quantizeToPalette(vec3 col) {
          float bestDist = 999.0;
          vec3 bestCol = col;
          for (int i = 0; i < 48; i++) {
            float u = (float(i) + 0.5) / 48.0;
            vec3 pCol = texture2D(tPalette, vec2(u, 0.5)).rgb;
            vec3 diff = col - pCol;
            float d = dot(diff * diff, vec3(0.299, 0.587, 0.114));
            if (d < bestDist) {
              bestDist = d;
              bestCol = pCol;
            }
          }
          return bestCol;
        }

        void main() {
          vec2 uv = vUv;
          if (uImpairedAmount > 0.01) {
            uv.x += sin(uTime * 1.35 + vUv.y * 3.2) * 0.0048 * uImpairedAmount;
            uv.y += cos(uTime * 1.05 + vUv.x * 2.4) * 0.0032 * uImpairedAmount;
          }
          vec2 pixelCoord = floor(uv * uResolution);
          vec2 snappedUv = (pixelCoord + 0.5) / uResolution;
          vec3 col = max(vec3(0.0), texture2D(tDiffuse, snappedUv).rgb);

          // High-threshold HDR bloom (clamped so only emissive light sources glow slightly)
          if (uBloomEnabled > 0.5) {
            vec2 texel = 1.0 / uResolution;
            vec3 glow = vec3(0.0);
            for (int dx = -1; dx <= 1; dx++) {
              for (int dy = -1; dy <= 1; dy++) {
                if (dx == 0 && dy == 0) continue;
                vec3 s = max(vec3(0.0), texture2D(tDiffuse, snappedUv + vec2(float(dx), float(dy)) * texel * 1.4).rgb);
                float luma = dot(s, vec3(0.299, 0.587, 0.114));
                glow += max(vec3(0.0), s - uBloomThreshold) * smoothstep(uBloomThreshold - 0.05, uBloomThreshold + 1.1, luma);
              }
            }
            col += min(glow * 0.11, vec3(0.32));
          }

          // ACES Filmic tonemapping in linear HDR space
          col = acesTonemap(col);

          // Linear -> sRGB encoding
          col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

          // Neutral-cool midnight color grading (toggleable in Debug Panel)
          if (uColorGradingEnabled > 0.5) {
            float luma = dot(col, vec3(0.299, 0.587, 0.114));
            // Keep shadows cool dark blue/teal instead of warm muddy brown
            vec3 shadowCool = vec3(0.93, 0.98, 1.06);
            col *= mix(shadowCool, vec3(1.0), smoothstep(0.05, 0.55, luma));
            // Subtle contrast without crushing darks or tinting highlights
            col = clamp((col - 0.5) * 1.04 + 0.5, 0.0, 1.0);
          }

          // Ordered 4x4 Bayer dithering
          if (uDitherEnabled > 0.5) {
            float dither = bayer4x4(pixelCoord);
            col += dither * (uPaletteEnabled > 0.5 ? 0.044 : 0.018);
          }

          col = clamp(col, 0.0, 1.0);

          if (uPaletteEnabled > 0.5) {
            col = quantizeToPalette(col);
          }

          if (uGrainEnabled > 0.5) {
            float noise = fract(sin(dot(pixelCoord + fract(uTime * 17.3) * 100.0, vec2(12.9898, 78.233))) * 43758.5453);
            col += (noise - 0.5) * 0.024;
          }

          if (uVignetteEnabled > 0.5) {
            vec2 d = vUv - 0.5;
            float vig = 1.0 - dot(d, d) * 0.58;
            col *= clamp(vig, 0.48, 1.0);
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    const quad = new THREE.Mesh(this.quadGeo, this.quadMat);
    this.quadScene.add(quad);
  }

  private computeTargetSize(
    width: number,
    height: number,
    pixelation: VisualSettings['pixelation']
  ): { w: number; h: number } {
    const block = getPixelBlockSize(pixelation);
    if (block <= 1.01) {
      return { w: Math.max(1, Math.round(width)), h: Math.max(1, Math.round(height)) };
    }
    return {
      w: Math.max(160, Math.round(width / block)),
      h: Math.max(120, Math.round(height / block)),
    };
  }

  public getResolution(): { width: number; height: number } {
    return { width: this.lowWidth, height: this.lowHeight };
  }

  public updateSettings(settings: VisualSettings, debugFlags: DebugVisualFlags): void {
    this.quadMat.uniforms.uPaletteEnabled.value =
      settings.paletteQuantize && debugFlags.palette ? 1 : 0;
    this.quadMat.uniforms.uDitherEnabled.value =
      settings.bayerDither && debugFlags.dithering ? 1 : 0;
    this.quadMat.uniforms.uBloomEnabled.value =
      settings.bloom && debugFlags.bloom ? 1 : 0;
    this.quadMat.uniforms.uColorGradingEnabled.value =
      debugFlags.colorGrading ? 1 : 0;
    this.quadMat.uniforms.uGrainEnabled.value = settings.filmGrain ? 1 : 0;
    this.quadMat.uniforms.uVignetteEnabled.value = settings.vignette ? 1 : 0;
    this.quadMat.uniforms.uImpairedAmount.value = settings.impairedSway ? 1 : 0;

    const { w, h } = this.computeTargetSize(this.screenWidth, this.screenHeight, settings.pixelation);
    if (w !== this.lowWidth || h !== this.lowHeight) {
      this.lowWidth = w;
      this.lowHeight = h;
      this.target.setSize(w, h);
      this.quadMat.uniforms.uResolution.value.set(w, h);
    }
  }

  public resize(
    width: number,
    height: number,
    settings: VisualSettings,
    debugFlags: DebugVisualFlags
  ): void {
    this.screenWidth = Math.max(1, width);
    this.screenHeight = Math.max(1, height);
    this.updateSettings(settings, debugFlags);
  }

  public render(scene: THREE.Scene, camera: THREE.Camera, elapsedSec: number): void {
    this.quadMat.uniforms.uTime.value = elapsedSec;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  public dispose(): void {
    this.target.dispose();
    this.paletteTex.dispose();
    this.quadGeo.dispose();
    this.quadMat.dispose();
  }
}
