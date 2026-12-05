import React from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Pause,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CameraMode } from '../scene/CameraController';
import { HeadlightMode, IndicatorState } from '../scene/VisualSettings';
import { VehicleTelemetry } from '../sim/VehicleController';

export interface HudToastAlert {
  text: string;
  tone: 'rose' | 'amber' | 'sky';
}

interface DashboardUIProps {
  telemetry: VehicleTelemetry;
  cameraMode: CameraMode;
  headlights: HeadlightMode;
  indicators: IndicatorState;
  blinkOn: boolean;
  muted: boolean;
  hudHidden: boolean;
  settingsOpen: boolean;
  impairedSway: boolean;
  toastAlert: HudToastAlert | null;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onToggleHud: () => void;
  onToggleSettings: () => void;
  onPause: () => void;
}

export const DashboardUI: React.FC<DashboardUIProps> = ({
  telemetry,
  cameraMode,
  headlights,
  indicators,
  blinkOn,
  muted,
  hudHidden,
  settingsOpen,
  impairedSway,
  toastAlert,
  onCycleCamera,
  onToggleMute,
  onToggleHud,
  onToggleSettings,
  onPause,
}) => {
  const rpmClamped = Math.max(0, Math.min(7000, telemetry.rpm));
  const needleDeg = -125 + (rpmClamped / 7000) * 250;
  const speedInt = Math.round(telemetry.speedKmh);
  const rpmInt = Math.round(rpmClamped);
  const clutchPct = Math.round(telemetry.clutchPedal * 100);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-start gap-2 p-2.5 sm:p-4">
      {/* Top Row: Compact Gauge Cluster (left) + Utility Icons (right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {!hudHidden ? (
          <div className="flex items-center gap-2 sm:gap-3 bg-neutral-950/88 border border-neutral-700/80 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
            {/* Analog Tachometer SVG */}
            <div className="relative w-18 h-18 sm:w-28 sm:h-28 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="#0b0d11"
                  stroke="#334155"
                  strokeWidth="2.5"
                />
                <path
                  d="M 99 88 A 44 44 0 0 0 103 73"
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const deg = -125 + (n / 7) * 250;
                  const rad = ((deg - 90) * Math.PI) / 180;
                  const x1 = 60 + Math.cos(rad) * 40;
                  const y1 = 60 + Math.sin(rad) * 40;
                  const x2 = 60 + Math.cos(rad) * 48;
                  const y2 = 60 + Math.sin(rad) * 48;
                  const tx = 60 + Math.cos(rad) * 31;
                  const ty = 60 + Math.sin(rad) * 31 + 3.5;
                  return (
                    <g key={n}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={n >= 6 ? '#ef4444' : '#f59e0b'}
                        strokeWidth="2"
                      />
                      <text
                        x={tx}
                        y={ty}
                        textAnchor="middle"
                        fill={n >= 6 ? '#f87171' : '#cbd5e1'}
                        fontSize="9"
                        fontWeight="700"
                      >
                        {n}
                      </text>
                    </g>
                  );
                })}
                <g transform={`rotate(${needleDeg} 60 60)`}>
                  <polygon points="58,64 62,64 60.5,16 59.5,16" fill="#f59e0b" />
                </g>
                <circle cx="60" cy="60" r="6" fill="#475569" stroke="#0f172a" strokeWidth="2" />
                <text
                  x="60"
                  y="95"
                  textAnchor="middle"
                  fill="#d97706"
                  fontSize="8.5"
                  fontWeight="700"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {rpmInt} RPM
                </text>
              </svg>
            </div>

            {/* Digital Speed + Gear + Clutch Bite Bar + Warning Lights */}
            <div className="flex flex-col gap-1 sm:gap-1.5 min-w-[116px] sm:min-w-[164px]">
              <div className="flex items-baseline justify-between gap-2 sm:gap-3">
                <div>
                  <div
                    className="text-2xl sm:text-4xl font-black text-amber-50 leading-none tracking-tight"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {speedInt}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    KM/H
                  </div>
                </div>

                <div className="flex flex-col items-center">
                  <div
                    data-testid="gear-display"
                    className={`w-9 h-9 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center text-xl sm:text-2xl font-black border ${
                      telemetry.grindActive
                        ? 'bg-amber-600/90 border-amber-300 text-white'
                        : telemetry.gear === 'R'
                          ? 'bg-rose-950 border-rose-500 text-rose-300'
                          : telemetry.gear === 'N'
                            ? 'bg-neutral-800 border-neutral-500 text-emerald-400'
                            : 'bg-neutral-900 border-amber-400/80 text-amber-300'
                    }`}
                  >
                    {telemetry.gear}
                  </div>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-neutral-400 mt-0.5">
                    GEAR
                  </span>
                </div>
              </div>

              {/* Clutch Bite-Point Helper Bar */}
              <div>
                <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">
                  <span>CLUTCH {clutchPct}%</span>
                  <span className={telemetry.inBiteZone ? 'text-emerald-400' : 'text-neutral-500'}>
                    {telemetry.inBiteZone ? 'BITE ZONE' : telemetry.clutchPedal > 0.65 ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <div className="relative h-2 bg-neutral-800 rounded-sm overflow-hidden border border-neutral-700">
                  <div
                    className="absolute inset-y-0 bg-emerald-500/30 border-x border-emerald-400/70"
                    style={{ left: '24%', width: '34%' }}
                  />
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      telemetry.inBiteZone ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${clutchPct}%` }}
                  />
                </div>
              </div>

              {/* Warning Lights + Beam + Turn Signals */}
              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                <span
                  data-testid="warn-stall"
                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider uppercase border ${
                    telemetry.stalled
                      ? 'bg-rose-600 text-white border-rose-300'
                      : 'bg-neutral-900 text-neutral-600 border-neutral-800'
                  }`}
                >
                  STALL
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider uppercase border ${
                    telemetry.handbrake
                      ? 'bg-red-700 text-white border-red-400'
                      : 'bg-neutral-900 text-neutral-600 border-neutral-800'
                  }`}
                >
                  PARK
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider uppercase border ${
                    headlights === 'high'
                      ? 'bg-sky-600 text-white border-sky-300'
                      : headlights === 'low'
                        ? 'bg-emerald-800 text-emerald-200 border-emerald-500'
                        : 'bg-neutral-900 text-neutral-600 border-neutral-800'
                  }`}
                >
                  {headlights === 'high' ? 'HI' : headlights === 'low' ? 'LO' : 'OFF'}
                </span>
                <span
                  className={`px-1 py-0.5 rounded text-[9px] font-black border ${
                    indicators === 'left' && blinkOn
                      ? 'bg-amber-500 text-neutral-950 border-amber-200'
                      : 'bg-neutral-900 text-neutral-600 border-neutral-800'
                  }`}
                >
                  ◀
                </span>
                <span
                  className={`px-1 py-0.5 rounded text-[9px] font-black border ${
                    indicators === 'right' && blinkOn
                      ? 'bg-amber-500 text-neutral-950 border-amber-200'
                      : 'bg-neutral-900 text-neutral-600 border-neutral-800'
                  }`}
                >
                  ▶
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="bg-neutral-950/75 border border-neutral-700/70 rounded-lg px-3 py-1.5 text-sm font-bold text-white"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {speedInt} KM/H · {telemetry.gear}
          </div>
        )}

        {/* Top-Right Compact Utility Controls */}
        <div className="grid grid-cols-3 sm:flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Camera mode: ${cameraMode}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="w-9 h-9 sm:w-auto sm:h-10 sm:px-2.5 rounded-lg bg-neutral-950/88 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">{cameraMode}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Visual settings"
            aria-expanded={settingsOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSettings();
            }}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg border flex items-center justify-center cursor-pointer ${
              settingsOpen
                ? 'bg-amber-600 border-amber-300 text-neutral-950'
                : 'bg-neutral-950/88 hover:bg-neutral-800 border-neutral-700 text-neutral-100'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hudHidden ? 'Show HUD' : 'Hide HUD'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHud();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-neutral-950/88 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 flex items-center justify-center cursor-pointer"
          >
            {hudHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-neutral-950/88 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause simulation"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-neutral-950/88 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!hudHidden && telemetry.stalled && (
        <div className="self-center bg-rose-950/92 border border-rose-500 text-rose-100 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide shadow-lg">
          Engine Stalled — Press Clutch &amp; Tap IGN (I) to Restart
        </div>
      )}
      {!hudHidden && !telemetry.stalled && telemetry.grindActive && (
        <div className="self-center bg-amber-950/92 border border-amber-500 text-amber-100 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide shadow-lg">
          Gear Grind! Press Clutch before shifting
        </div>
      )}
      {!hudHidden && !telemetry.stalled && !telemetry.grindActive && toastAlert && (
        <div
          className={`self-center px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide shadow-lg border ${
            toastAlert.tone === 'rose'
              ? 'bg-rose-950/92 border-rose-500 text-rose-100'
              : toastAlert.tone === 'amber'
                ? 'bg-amber-950/92 border-amber-500 text-amber-100'
                : 'bg-sky-950/92 border-sky-500 text-sky-100'
          }`}
        >
          {toastAlert.text}
        </div>
      )}
      {!hudHidden && !telemetry.stalled && !telemetry.grindActive && !toastAlert && impairedSway && (
        <div className="self-center bg-rose-950/88 border border-rose-500/70 text-rose-200 px-3 py-1 rounded-lg text-[11px] font-bold tracking-wide shadow">
          Impaired Sway Active — Steering Drift Engaged
        </div>
      )}
    </div>
  );
};
