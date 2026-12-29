import React from 'react';

/**
 * Editorial isometric studio desk backdrop rendered behind the radar stage
 * when a custom /studio-bg.png asset is not present.
 */
export const StudioBackdrop: React.FC = () => {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 810"
      preserveAspectRatio="xMidYMid slice"
      className="hidden md:block absolute inset-0 w-full h-full pointer-events-none select-none z-0 opacity-85"
      fill="none"
    >
      <defs>
        <linearGradient id="deskTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D8BFA3" />
          <stop offset="100%" stopColor="#B99672" />
        </linearGradient>
        <linearGradient id="deskSide" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9E7B56" />
          <stop offset="100%" stopColor="#7C5E40" />
        </linearGradient>
      </defs>

      {/* Subtle Architectural Grid & Circuit Traces */}
      <g stroke="#D6CEC2" strokeWidth="1" opacity="0.55">
        <path d="M260 230 L470 230 L520 280 L590 280" />
        <path d="M260 580 L450 580 L510 520 L590 520" />
        <path d="M1180 230 L970 230 L920 280 L850 280" />
        <path d="M1180 580 L990 580 L930 520 L850 520" />
        <path d="M320 405 L500 405" />
        <path d="M940 405 L1120 405" />
        <circle cx="520" cy="280" r="3" fill="#FAF7F2" />
        <circle cx="510" cy="520" r="3" fill="#FAF7F2" />
        <circle cx="920" cy="280" r="3" fill="#FAF7F2" />
        <circle cx="930" cy="520" r="3" fill="#FAF7F2" />
      </g>

      {/* Top-Left Isometric Desk (Camera & Film) */}
      <g stroke="#5C4938" strokeWidth="1.5" strokeLinejoin="round">
        <polygon points="0,40 310,195 190,285 0,190" fill="url(#deskTop)" />
        <polygon points="0,190 190,285 190,305 0,210" fill="url(#deskSide)" />
        <polygon points="190,285 310,195 310,215 190,305" fill="#8C6B4B" />
        {/* Camera body */}
        <rect x="115" y="128" width="54" height="36" rx="4" fill="#E7E2D8" />
        <circle cx="142" cy="146" r="11" fill="#44403C" />
        <circle cx="142" cy="146" r="5" fill="#78716C" />
        {/* Film canister & polaroids */}
        <ellipse cx="205" cy="175" rx="14" ry="8" fill="#57534E" />
        <rect x="20" y="125" width="38" height="32" rx="2" fill="#FAF7F2" transform="rotate(-14 39 141)" />
        <rect x="75" y="175" width="36" height="30" rx="2" fill="#FAF7F2" transform="rotate(12 93 190)" />
      </g>

      {/* Bottom-Left Isometric Desk (Radio & Audio) */}
      <g stroke="#5C4938" strokeWidth="1.5" strokeLinejoin="round">
        <polygon points="0,630 190,525 320,605 130,810 0,810" fill="url(#deskTop)" />
        <polygon points="190,525 320,605 320,625 190,545" fill="url(#deskSide)" />
        {/* Retro Radio */}
        <rect x="115" y="535" width="66" height="42" rx="5" fill="#D6D0C4" />
        <circle cx="135" cy="558" r="10" fill="#78716C" />
        <rect x="152" y="546" width="22" height="10" rx="2" fill="#FAF7F2" />
        {/* Open Notebook */}
        <polygon points="110,635 165,610 215,642 160,668" fill="#FAF7F2" />
      </g>

      {/* Top-Right Isometric Desk (Cryptex & Journal) */}
      <g stroke="#5C4938" strokeWidth="1.5" strokeLinejoin="round">
        <polygon points="1440,40 1130,195 1250,285 1440,190" fill="url(#deskTop)" />
        <polygon points="1130,195 1250,285 1250,305 1130,215" fill="url(#deskSide)" />
        <polygon points="1250,285 1440,190 1440,210 1250,305" fill="#8C6B4B" />
        {/* Lockbox / Cryptex */}
        <rect x="1220" y="135" width="62" height="38" rx="4" fill="#A88B68" />
        <rect x="1232" y="144" width="38" height="14" rx="3" fill="#D6C5AE" />
        {/* Journal */}
        <polygon points="1185,205 1235,180 1275,205 1225,230" fill="#855E42" />
      </g>

      {/* Bottom-Right Isometric Desk (Projector & 4K Reels) */}
      <g stroke="#5C4938" strokeWidth="1.5" strokeLinejoin="round">
        <polygon points="1440,630 1250,525 1120,605 1310,810 1440,810" fill="url(#deskTop)" />
        <polygon points="1120,605 1250,525 1250,545 1120,625" fill="url(#deskSide)" />
        {/* Projector */}
        <rect x="1250" y="540" width="64" height="38" rx="5" fill="#D6D0C4" />
        <circle cx="1250" cy="558" r="10" fill="#44403C" />
        {/* Film Reel */}
        <ellipse cx="1240" cy="655" rx="34" ry="20" fill="#A8A29E" />
        <ellipse cx="1240" cy="652" rx="34" ry="20" fill="#E7E5E4" />
        <circle cx="1240" cy="652" r="7" fill="#57534E" />
      </g>
    </svg>
  );
};
