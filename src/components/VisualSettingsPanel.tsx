import React from 'react';
import { X } from 'lucide-react';
import {
  PixelationLevel,
  SkinTonePreset,
  SleeveStylePreset,
  TrafficDensity,
  VisualSettings,
} from '../scene/VisualSettings';

interface VisualSettingsPanelProps {
  settings: VisualSettings;
  onChange: (next: VisualSettings) => void;
  onOpenDebug?: () => void;
  onClose: () => void;
}

const PIXEL_OPTIONS: Array<{ id: PixelationLevel; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'fine', label: 'Fine' },
  { id: 'medium', label: 'Med' },
  { id: 'chunky', label: 'Chunky' },
];

const TRAFFIC_OPTIONS: Array<{ id: TrafficDensity; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

const SKIN_OPTIONS: Array<{ id: SkinTonePreset; hex: string; label: string }> = [
  { id: 'light', hex: '#d8ab8e', label: 'Light' },
  { id: 'tan', hex: '#ba8969', label: 'Tan' },
  { id: 'olive', hex: '#a67b5b', label: 'Olive' },
  { id: 'brown', hex: '#7a5238', label: 'Brown' },
  { id: 'deep', hex: '#4f3322', label: 'Deep' },
];

const SLEEVE_OPTIONS: Array<{ id: SleeveStylePreset; label: string }> = [
  { id: 'cuff', label: 'Cuff' },
  { id: 'rolled', label: 'Rolled' },
  { id: 'racing', label: 'Racing' },
  { id: 'leather', label: 'Glove' },
];

type BooleanSettingKey = {
  [K in keyof VisualSettings]: VisualSettings[K] extends boolean ? K : never;
}[keyof VisualSettings];

export const VisualSettingsPanel: React.FC<VisualSettingsPanelProps> = ({
  settings,
  onChange,
  onOpenDebug,
  onClose,
}) => {
  const toggle = (key: BooleanSettingKey) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  return (
    <div
      role="dialog"
      aria-label="Visual Settings"
      className="fixed top-16 right-3 sm:right-4 z-30 w-68 max-h-[80vh] overflow-y-auto rounded-xl bg-neutral-950/95 border border-neutral-700 p-3.5 shadow-2xl text-neutral-100 pointer-events-auto"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-black uppercase tracking-wider text-amber-400">
          Visual, Traffic &amp; Cabin
        </span>
        <button
          type="button"
          aria-label="Close visual settings"
          onClick={onClose}
          className="w-6 h-6 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Traffic Density */}
      <div className="mb-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
          AI Traffic &amp; Signals
        </div>
        <div className="grid grid-cols-4 gap-1">
          {TRAFFIC_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...settings, trafficDensity: opt.id })}
              className={`py-1 rounded text-[10px] font-bold uppercase border cursor-pointer ${
                settings.trafficDensity === opt.id
                  ? 'bg-emerald-500 text-neutral-950 border-emerald-300'
                  : 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Driver Hands Customization */}
      <div className="mb-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
          Hand Tone &amp; Sleeves
        </div>
        <div className="flex items-center gap-2 mb-1.5">
          {SKIN_OPTIONS.map((tone) => (
            <button
              key={tone.id}
              type="button"
              aria-label={`Skin tone ${tone.label}`}
              aria-pressed={settings.skinTone === tone.id}
              onClick={() => onChange({ ...settings, skinTone: tone.id })}
              className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                settings.skinTone === tone.id
                  ? 'border-amber-400 scale-110'
                  : 'border-neutral-700 opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: tone.hex }}
            />
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {SLEEVE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...settings, sleeveStyle: opt.id })}
              className={`py-1 rounded text-[10px] font-bold uppercase border cursor-pointer ${
                settings.sleeveStyle === opt.id
                  ? 'bg-sky-500 text-neutral-950 border-sky-300'
                  : 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pixelation Resolution Selector */}
      <div className="mb-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
          Pixelation
        </div>
        <div className="grid grid-cols-4 gap-1">
          {PIXEL_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ ...settings, pixelation: opt.id })}
              className={`py-1 rounded text-[10px] font-bold uppercase border cursor-pointer ${
                settings.pixelation === opt.id
                  ? 'bg-amber-500 text-neutral-950 border-amber-300'
                  : 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Post-Process & Atmosphere Toggles */}
      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
        Post FX &amp; Night
      </div>
      <div className="grid grid-cols-2 gap-1.5 mb-3">
        {(
          [
            ['paletteQuantize', '48-Color LUT'],
            ['bayerDither', 'Bayer Dither'],
            ['bloom', 'Night Bloom'],
            ['filmGrain', 'Film Grain'],
            ['vignette', 'Vignette'],
            ['rain', 'Rain Storm'],
          ] as Array<[BooleanSettingKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={settings[key]}
            onClick={() => toggle(key)}
            className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer ${
              settings[key]
                ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                : 'bg-neutral-900 border-neutral-800 text-neutral-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* First-Person Cockpit Props */}
      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
        Cockpit Props &amp; Modes
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {(
          [
            ['showDriverBody', 'Hands & Legs'],
            ['headBob', 'Head Bob'],
            ['cigarette', 'Cigarette (G)'],
            ['impairedSway', 'Impaired Sway'],
          ] as Array<[BooleanSettingKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={settings[key]}
            onClick={() => toggle(key)}
            className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer ${
              settings[key]
                ? key === 'impairedSway'
                  ? 'bg-rose-950/90 border-rose-500/70 text-rose-300'
                  : 'bg-sky-950/90 border-sky-500/70 text-sky-300'
                : 'bg-neutral-900 border-neutral-800 text-neutral-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {onOpenDebug && (
        <button
          type="button"
          onClick={onOpenDebug}
          className="mt-3 w-full py-1.5 rounded border border-cyan-500/40 bg-cyan-950/40 hover:bg-cyan-950/70 text-[10px] font-bold uppercase tracking-wider text-cyan-300 cursor-pointer"
        >
          Dev Lighting Debug (F9)
        </button>
      )}
    </div>
  );
};
