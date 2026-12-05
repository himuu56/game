import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart }) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10">
      {/* Top-left title lockup over calm midnight sky negative space */}
      <div className="max-w-md pointer-events-auto">
        <div className="mb-5">
          <svg
            viewBox="0 0 445 112"
            className="w-80 sm:w-[26rem] h-auto drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]"
            role="img"
            aria-label="Clutch Master"
          >
            <g transform="translate(8, 12)">
              <rect
                x="0"
                y="0"
                width="76"
                height="76"
                rx="12"
                fill="#0b121b"
                stroke="#f59e0b"
                strokeWidth="3"
              />
              {/* 5-Speed + R H-Pattern Gate */}
              <path
                d="M20 20 V56 M38 20 V56 M56 20 V56 M20 38 H56"
                stroke="#e2e8f0"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <circle cx="20" cy="20" r="4" fill="#f59e0b" />
              <circle cx="38" cy="20" r="4" fill="#e2e8f0" />
              <circle cx="56" cy="20" r="4" fill="#e2e8f0" />
              <circle cx="20" cy="56" r="4" fill="#e2e8f0" />
              <circle cx="38" cy="56" r="4" fill="#e2e8f0" />
              <circle cx="56" cy="56" r="4" fill="#ef4444" />
            </g>

            <text
              x="100"
              y="48"
              fill="#fff7ed"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="33"
              letterSpacing="1.5"
              stroke="#05080d"
              strokeWidth="4"
              paintOrder="stroke fill"
            >
              CLUTCH MASTER
            </text>
            <text
              x="102"
              y="78"
              fill="#f59e0b"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="800"
              fontSize="18"
              letterSpacing="3.5"
              stroke="#05080d"
              strokeWidth="3.5"
              paintOrder="stroke fill"
            >
              NIGHT DRIVE · PIXEL LAB
            </text>
          </svg>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="px-7 py-3.5 rounded-md bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-neutral-950 font-black tracking-wider uppercase text-sm sm:text-base shadow-[0_6px_20px_rgba(0,0,0,0.65)] border border-amber-300/60 transition-transform active:scale-95 cursor-pointer"
        >
          Enter Cockpit
        </button>
      </div>

      {/* Single flat bottom control-hint line */}
      <div className="w-full text-center">
        <p className="inline-block px-4 py-1.5 rounded bg-neutral-950/85 text-neutral-300 text-xs sm:text-sm tracking-wide font-medium border border-neutral-800">
          W/S Gas &amp; Brake · A/D Steer · Shift Clutch · E/Q Gears · I Ignition · H Park · L Lights · Z/X Signals · T Wipers · F Horn
        </p>
      </div>
    </div>
  );
};
