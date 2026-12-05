import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DebugVisualFlags, DEFAULT_DEBUG_FLAGS } from '../scene/VisualSettings';

interface DebugPanelProps {
  flags: DebugVisualFlags;
  isHdrTarget: boolean;
  onChange: (next: DebugVisualFlags) => void;
  onClose: () => void;
}

const DEBUG_SWITCHES: Array<{ key: keyof DebugVisualFlags; label: string; note: string }> = [
  { key: 'bloom', label: 'Bloom', note: 'HDR >1.12' },
  { key: 'headlightCone', label: 'Headlight Cone', note: 'Ext Layer 1' },
  { key: 'interiorLights', label: 'Interior Lights', note: 'Cockpit Layer 2' },
  { key: 'streetLights', label: 'Street Lights', note: 'Bulbs & Pools' },
  { key: 'fog', label: 'Distance Fog', note: 'Midnight Blue' },
  { key: 'palette', label: 'Palette LUT', note: '48-Color Night' },
  { key: 'dithering', label: 'Bayer Dithering', note: '4x4 Ordered' },
  { key: 'colorGrading', label: 'Color Grading', note: 'ACES + Cool' },
];

export const DebugPanel: React.FC<DebugPanelProps> = ({
  flags,
  isHdrTarget,
  onChange,
  onClose,
}) => {
  const toggle = (key: keyof DebugVisualFlags) => {
    onChange({ ...flags, [key]: !flags[key] });
  };

  return (
    <div
      role="dialog"
      aria-label="Developer Lighting Debug Panel"
      className="fixed top-16 right-3 sm:right-4 z-30 w-64 rounded-xl bg-neutral-950/95 border border-cyan-500/40 p-3.5 shadow-2xl text-neutral-100 pointer-events-auto"
    >
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300 block">
            Dev Lighting Debug
          </span>
          <span className="text-[9px] text-neutral-400">
            {isHdrTarget ? 'HalfFloat HDR · ACES Filmic' : 'LDR Target · ACES Filmic'}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close debug panel"
          onClick={onClose}
          className="w-6 h-6 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-1.5 mb-3">
        {DEBUG_SWITCHES.map(({ key, label, note }) => {
          const active = flags[key];
          return (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => toggle(key)}
              className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-left cursor-pointer ${
                active
                  ? 'bg-cyan-950/70 border-cyan-500/60 text-cyan-100'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-500'
              }`}
            >
              <div>
                <div className="text-[10px] font-bold leading-tight">{label}</div>
                <div className="text-[9px] opacity-75 leading-tight">{note}</div>
              </div>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                  active ? 'bg-cyan-400 text-neutral-950' : 'bg-neutral-800 text-neutral-400'
                }`}
              >
                {active ? 'ON' : 'OFF'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
        <span className="text-[9px] text-neutral-500">Toggle: F9 or `</span>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_DEBUG_FLAGS })}
          className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[10px] font-bold text-neutral-200 flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};
