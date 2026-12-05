/**
 * VisualSettings.ts
 * User-configurable pixel-art post-processing, night lighting, rain,
 * driver hand customization, cockpit cigarette/drink options, and traffic density.
 */

export type PixelationLevel = 'off' | 'fine' | 'medium' | 'chunky';
export type HeadlightMode = 'off' | 'low' | 'high';
export type IndicatorState = 'off' | 'left' | 'right';
export type TrafficDensity = 'off' | 'low' | 'medium' | 'high';
export type SkinTonePreset = 'light' | 'tan' | 'olive' | 'brown' | 'deep';
export type SleeveStylePreset = 'cuff' | 'rolled' | 'racing' | 'leather';

export interface VisualSettings {
  pixelation: PixelationLevel;
  paletteQuantize: boolean;
  bayerDither: boolean;
  bloom: boolean;
  filmGrain: boolean;
  vignette: boolean;
  rain: boolean;
  showDriverBody: boolean;
  headBob: boolean;
  trafficDensity: TrafficDensity;
  skinTone: SkinTonePreset;
  sleeveStyle: SleeveStylePreset;
  cigarette: boolean;
  impairedSway: boolean;
}

export const DEFAULT_VISUAL_SETTINGS: VisualSettings = {
  pixelation: 'medium',
  paletteQuantize: true,
  bayerDither: true,
  bloom: true,
  filmGrain: true,
  vignette: true,
  rain: false,
  showDriverBody: true,
  headBob: true,
  trafficDensity: 'medium',
  skinTone: 'tan',
  sleeveStyle: 'cuff',
  cigarette: false,
  impairedSway: false,
};

export function getPixelBlockSize(level: PixelationLevel): number {
  switch (level) {
    case 'off':
      return 1;
    case 'fine':
      return 2;
    case 'medium':
      return 3.5;
    case 'chunky':
      return 6;
  }
}

export function getTrafficCap(density: TrafficDensity): number {
  switch (density) {
    case 'off':
      return 0;
    case 'low':
      return 3;
    case 'medium':
      return 6;
    case 'high':
      return 10;
  }
}

export interface DebugVisualFlags {
  bloom: boolean;
  headlightCone: boolean;
  interiorLights: boolean;
  streetLights: boolean;
  fog: boolean;
  palette: boolean;
  dithering: boolean;
  colorGrading: boolean;
}

export const DEFAULT_DEBUG_FLAGS: DebugVisualFlags = {
  bloom: true,
  headlightCone: true,
  interiorLights: true,
  streetLights: true,
  fog: true,
  palette: true,
  dithering: true,
  colorGrading: true,
};
