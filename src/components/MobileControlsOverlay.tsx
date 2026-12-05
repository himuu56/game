import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lightbulb,
  Power,
  Volume2,
} from 'lucide-react';
import { MobileInputManager } from '../input/MobileInputManager';
import { HeadlightMode, IndicatorState } from '../scene/VisualSettings';
import { VehicleTelemetry } from '../sim/VehicleController';

interface MobileControlsOverlayProps {
  input: MobileInputManager;
  telemetry: VehicleTelemetry;
  headlights: HeadlightMode;
  indicators: IndicatorState;
  wipersActive: boolean;
  cigaretteEnabled: boolean;
  hudHidden: boolean;
}

export const MobileControlsOverlay: React.FC<MobileControlsOverlayProps> = ({
  input,
  telemetry,
  headlights,
  indicators,
  wipersActive,
  cigaretteEnabled,
  hudHidden,
}) => {
  const clutchTrackRef = useRef<HTMLDivElement | null>(null);
  const [clutchDragActive, setClutchDragActive] = useState(false);

  if (hudHidden) return null;

  const updateClutchFromPointer = (clientY: number) => {
    const el = clutchTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const val = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    input.setTouchClutch(val);
  };

  const clutchPercent = Math.round(telemetry.clutchPedal * 100);

  return (
    <div className="fixed inset-x-0 bottom-0 z-10 pointer-events-none p-2 sm:p-5 flex items-end justify-between gap-1.5 sm:gap-2">
      {/* Left Cluster: Cabin Switches + Ignition/Park + Steering Arrows */}
      <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 shrink-0">
        {/* Compact Stalk & Horn Row */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle headlights"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleHeadlights');
            }}
            className={`h-8 px-1.5 sm:px-2 rounded border text-[9px] sm:text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${
              headlights !== 'off'
                ? 'bg-amber-900/90 border-amber-400 text-amber-200'
                : 'bg-neutral-900/90 border-neutral-700 text-neutral-400'
            }`}
          >
            <Lightbulb className="w-3 h-3" />
            <span>{headlights === 'high' ? 'HI' : headlights === 'low' ? 'LO' : 'OFF'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Left indicator"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleLeftIndicator');
            }}
            className={`w-7 h-8 rounded border text-[10px] font-black cursor-pointer ${
              indicators === 'left'
                ? 'bg-amber-500 border-amber-200 text-neutral-950'
                : 'bg-neutral-900/90 border-neutral-700 text-neutral-300'
            }`}
          >
            ◀
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Right indicator"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleRightIndicator');
            }}
            className={`w-7 h-8 rounded border text-[10px] font-black cursor-pointer ${
              indicators === 'right'
                ? 'bg-amber-500 border-amber-200 text-neutral-950'
                : 'bg-neutral-900/90 border-neutral-700 text-neutral-300'
            }`}
          >
            ▶
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle wipers"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleWipers');
            }}
            className={`h-8 px-1.5 rounded border text-[9px] font-bold uppercase cursor-pointer ${
              wipersActive
                ? 'bg-sky-700/90 border-sky-300 text-white'
                : 'bg-neutral-900/90 border-neutral-700 text-neutral-400'
            }`}
          >
            WIP
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Car horn"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              input.setTouchHorn(true);
            }}
            onPointerUp={() => input.setTouchHorn(false)}
            onPointerCancel={() => input.setTouchHorn(false)}
            className="w-8 h-8 rounded border bg-neutral-900/90 active:bg-amber-600 border-neutral-700 text-neutral-200 flex items-center justify-center touch-none cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Ignition start or stop engine"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleIgnition');
            }}
            className={`h-8 sm:h-10 px-1.5 sm:px-2.5 rounded-lg border font-bold text-[9px] sm:text-xs uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
              telemetry.stalled
                ? 'bg-rose-600 border-rose-300 text-white'
                : telemetry.running
                  ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                  : 'bg-neutral-900/90 border-neutral-600 text-neutral-200'
            }`}
          >
            <Power className="w-3 h-3 sm:w-4 sm:h-4" />
            <span>IGN</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle handbrake"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('toggleHandbrake');
            }}
            className={`h-8 sm:h-10 px-1.5 sm:px-2.5 rounded-lg border font-bold text-[9px] sm:text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer ${
              telemetry.handbrake
                ? 'bg-red-700/95 border-red-400 text-white'
                : 'bg-neutral-900/90 border-neutral-600 text-neutral-300'
            }`}
          >
            <span className="sm:hidden">{telemetry.handbrake ? 'PARK' : 'PRK'}</span>
            <span className="hidden sm:inline">P-BRAKE {telemetry.handbrake ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Smoke cigarette puff"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('triggerPuff');
            }}
            className={`h-8 sm:h-10 px-1.5 sm:px-2 rounded-lg border font-bold text-[9px] sm:text-[11px] uppercase cursor-pointer ${
              cigaretteEnabled
                ? 'bg-amber-900/90 border-amber-400 text-amber-200'
                : 'bg-neutral-900/90 border-neutral-700 text-neutral-400'
            }`}
          >
            SMK
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Take a drink from cupholder bottle"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('triggerDrink');
            }}
            className="h-8 sm:h-10 px-1.5 sm:px-2 rounded-lg border bg-neutral-900/90 active:bg-emerald-700 border-neutral-700 text-emerald-300 font-bold text-[9px] sm:text-[11px] uppercase cursor-pointer"
          >
            DRK
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Steer left"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              input.setTouchSteerLeft(true);
            }}
            onPointerUp={() => input.setTouchSteerLeft(false)}
            onPointerCancel={() => input.setTouchSteerLeft(false)}
            className="w-13 h-13 sm:w-18 sm:h-18 rounded-xl bg-neutral-950/88 active:bg-neutral-700 border border-neutral-600 text-white flex items-center justify-center shadow-lg touch-none cursor-pointer"
          >
            <ChevronLeft className="w-7 h-7 sm:w-8 sm:h-8" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Steer right"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              input.setTouchSteerRight(true);
            }}
            onPointerUp={() => input.setTouchSteerRight(false)}
            onPointerCancel={() => input.setTouchSteerRight(false)}
            className="w-13 h-13 sm:w-18 sm:h-18 rounded-xl bg-neutral-950/88 active:bg-neutral-700 border border-neutral-600 text-white flex items-center justify-center shadow-lg touch-none cursor-pointer"
          >
            <ChevronRight className="w-7 h-7 sm:w-8 sm:h-8" />
          </button>
        </div>
      </div>

      {/* Right Cluster: Gear Shifter Buttons + Analog Clutch Slider + Brake + Gas */}
      <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-3 shrink-0">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Shift gear up"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('shiftUp');
            }}
            className="w-11 sm:w-13 h-10 sm:h-12 rounded-lg bg-neutral-950/90 hover:bg-neutral-800 active:bg-amber-600 border border-neutral-600 text-white flex flex-col items-center justify-center shadow cursor-pointer"
          >
            <ChevronUp className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[8px] sm:text-[9px] font-bold leading-none">GEAR+</span>
          </button>

          <div className="flex gap-1">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Shift to Neutral"
              onClick={(e) => {
                e.currentTarget.blur();
                input.queueAction('shiftNeutral');
              }}
              className="w-5 sm:w-6 h-7 sm:h-8 rounded bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-600 text-emerald-400 text-[10px] font-black cursor-pointer"
            >
              N
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Shift to Reverse"
              onClick={(e) => {
                e.currentTarget.blur();
                input.queueAction('shiftReverse');
              }}
              className="w-5 sm:w-6 h-7 sm:h-8 rounded bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-600 text-rose-400 text-[10px] font-black cursor-pointer"
            >
              R
            </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Shift gear down"
            onClick={(e) => {
              e.currentTarget.blur();
              input.queueAction('shiftDown');
            }}
            className="w-11 sm:w-13 h-10 sm:h-12 rounded-lg bg-neutral-950/90 hover:bg-neutral-800 active:bg-amber-600 border border-neutral-600 text-white flex flex-col items-center justify-center shadow cursor-pointer"
          >
            <span className="text-[8px] sm:text-[9px] font-bold leading-none">GEAR-</span>
            <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Analog Vertical Clutch Pedal Slider */}
        <div className="flex flex-col items-center gap-1">
          <div
            ref={clutchTrackRef}
            role="slider"
            tabIndex={-1}
            aria-label="Analog clutch pedal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clutchPercent}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setClutchDragActive(true);
              updateClutchFromPointer(e.clientY);
            }}
            onPointerMove={(e) => {
              if (clutchDragActive) updateClutchFromPointer(e.clientY);
            }}
            onPointerUp={() => setClutchDragActive(false)}
            onPointerCancel={() => setClutchDragActive(false)}
            className="relative w-10 sm:w-14 h-28 sm:h-36 rounded-xl bg-neutral-950/90 border border-neutral-600 overflow-hidden touch-none cursor-ns-resize shadow-lg"
          >
            <div
              className="absolute inset-x-0 bg-emerald-500/25 border-y border-emerald-400/60 pointer-events-none"
              style={{ top: '24%', height: '34%' }}
            />
            <div
              className={`absolute inset-x-0 top-0 pointer-events-none ${
                telemetry.inBiteZone ? 'bg-emerald-500/50' : 'bg-sky-500/40'
              }`}
              style={{ height: `${clutchPercent}%` }}
            />
            <div
              className="absolute inset-x-1 h-3.5 sm:h-4 -mt-2 rounded bg-sky-300 border border-white shadow pointer-events-none"
              style={{ top: `${Math.max(8, Math.min(92, clutchPercent))}%` }}
            />
            <span className="absolute bottom-1 inset-x-0 text-center text-[8px] sm:text-[9px] font-extrabold text-neutral-300 pointer-events-none">
              CLU
            </span>
          </div>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Release clutch pedal"
            onClick={(e) => {
              e.currentTarget.blur();
              input.setTouchClutch(null);
            }}
            className="px-1.5 sm:px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[8px] sm:text-[9px] font-bold text-neutral-300 hover:text-white cursor-pointer"
          >
            REL
          </button>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Brake pedal"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            input.setTouchBrake(1);
          }}
          onPointerUp={() => input.setTouchBrake(0)}
          onPointerCancel={() => input.setTouchBrake(0)}
          className={`w-11 sm:w-16 h-22 sm:h-28 rounded-xl border flex flex-col items-center justify-end pb-1.5 sm:pb-2 shadow-lg touch-none cursor-pointer ${
            telemetry.brake > 0.1
              ? 'bg-rose-700/95 border-rose-300 text-white'
              : 'bg-neutral-950/90 border-neutral-600 text-rose-300'
          }`}
        >
          <div className="w-6 sm:w-8 h-1.5 bg-rose-400/60 rounded mb-1 sm:mb-1.5" />
          <span className="text-[9px] sm:text-[10px] font-black tracking-wider">BRK</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Accelerator pedal"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            input.setTouchThrottle(1);
          }}
          onPointerUp={() => input.setTouchThrottle(0)}
          onPointerCancel={() => input.setTouchThrottle(0)}
          className={`w-11 sm:w-16 h-28 sm:h-36 rounded-xl border flex flex-col items-center justify-end pb-1.5 sm:pb-2 shadow-lg touch-none cursor-pointer ${
            telemetry.throttle > 0.1
              ? 'bg-emerald-700/95 border-emerald-300 text-white'
              : 'bg-neutral-950/90 border-neutral-600 text-emerald-300'
          }`}
        >
          <div className="w-6 sm:w-8 h-1.5 bg-emerald-400/60 rounded mb-1 sm:mb-1.5" />
          <span className="text-[9px] sm:text-[10px] font-black tracking-wider">GAS</span>
        </button>
      </div>
    </div>
  );
};
