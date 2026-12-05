import React from 'react';
import { VehicleTelemetry } from '../sim/VehicleController';

interface PauseModalProps {
  telemetry: VehicleTelemetry;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  telemetry,
  onResume,
  onRestart,
  onReturnToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 bg-neutral-950/70 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Simulation Paused"
        className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-neutral-700 p-6 shadow-2xl text-neutral-100"
      >
        <h2 className="text-xl font-black tracking-wide uppercase text-white mb-1">
          Simulation Paused
        </h2>
        <p className="text-xs text-neutral-400 mb-5">
          Clutch Master · Night Proving Ground
        </p>

        <div className="grid grid-cols-3 gap-2.5 mb-6">
          <div className="rounded-lg bg-neutral-950 border border-neutral-800 p-2.5 text-center">
            <div className="text-lg font-black text-white" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {Math.round(telemetry.distanceM)}m
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Distance
            </div>
          </div>
          <div className="rounded-lg bg-neutral-950 border border-neutral-800 p-2.5 text-center">
            <div className="text-lg font-black text-amber-400" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {telemetry.gear}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Gear
            </div>
          </div>
          <div className="rounded-lg bg-neutral-950 border border-neutral-800 p-2.5 text-center">
            <div className="text-lg font-black text-rose-400" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {telemetry.stallCount}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Stalls
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold uppercase tracking-wider text-sm cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-100 font-bold uppercase tracking-wider text-sm cursor-pointer"
          >
            Reset Car
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full py-2.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 font-bold uppercase tracking-wider text-sm cursor-pointer"
          >
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
