import React from 'react';

/**
 * Exact custom compressor logo mark:
 * Four interlocking colorful curved arcs (pink, cyan, violet, amber-orange)
 * surrounding a dark charcoal 4-pointed rounded star center.
 */
export function CompressorLogoMark({ className = 'w-7 h-7' }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="comp-pink" x1="10" y1="10" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff2e7e" />
          <stop offset="100%" stopColor="#ff4d8d" />
        </linearGradient>
        <linearGradient id="comp-cyan" x1="50" y1="8" x2="92" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#00d2ff" />
        </linearGradient>
        <linearGradient id="comp-purple" x1="52" y1="50" x2="90" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <linearGradient id="comp-orange" x1="10" y1="52" x2="50" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffbe0b" />
          <stop offset="100%" stopColor="#ff6b00" />
        </linearGradient>
      </defs>

      {/* Top-Left Pink Arc */}
      <path
        d="M32 14C20.5 14 13 22.5 13 34C13 43.5 19.5 51 28.5 53.5C26 44 28.5 34.5 35.5 28.5C41 23.8 48.5 22 55 24C52.5 17.5 43.5 14 32 14Z"
        fill="url(#comp-pink)"
      />
      <path
        d="M27 52C17.5 52 13 44 13 33.5C13 21.5 22 13 33.5 13C41.5 13 48.5 17.5 51.5 24"
        stroke="url(#comp-pink)"
        strokeWidth="13"
        strokeLinecap="round"
      />

      {/* Top-Right Cyan Arc */}
      <path
        d="M47 26C47 17.5 55.5 13 66 13C78 13 87 22 87 33.5C87 41.5 82.5 48.5 76 51.5"
        stroke="url(#comp-cyan)"
        strokeWidth="13"
        strokeLinecap="round"
      />

      {/* Bottom-Right Purple Arc */}
      <path
        d="M74 47C82.5 47 87 55.5 87 66C87 78 78 87 66.5 87C58.5 87 51.5 82.5 48.5 76"
        stroke="url(#comp-purple)"
        strokeWidth="13"
        strokeLinecap="round"
      />

      {/* Bottom-Left Amber-Orange Arc */}
      <path
        d="M53 74C53 82.5 44.5 87 34 87C22 87 13 78 13 66.5C13 58.5 17.5 51.5 24 48.5"
        stroke="url(#comp-orange)"
        strokeWidth="13"
        strokeLinecap="round"
      />

      {/* White halo separator around the center 4-point star */}
      <path
        d="M50 28C53.5 38.5 61.5 46.5 72 50C61.5 53.5 53.5 61.5 50 72C46.5 61.5 38.5 53.5 28 50C38.5 46.5 46.5 38.5 50 28Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="7"
        strokeLinejoin="round"
      />

      {/* Dark charcoal 4-pointed rounded star center */}
      <path
        d="M50 32.5C52.8 41.2 58.8 47.2 67.5 50C58.8 52.8 52.8 58.8 50 67.5C47.2 58.8 41.2 52.8 32.5 50C41.2 47.2 47.2 41.2 50 32.5Z"
        fill="#2F343E"
        stroke="#2F343E"
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Exact custom SVG vector wordmark matching the reference "compressor" typography:
 * Uniform monolinear strokes with rounded pill terminals and circular geometric bowls.
 */
export function CompressorWordmark({ className = 'h-[19px] sm:h-[21px] w-auto' }) {
  return (
    <svg
      viewBox="0 0 600 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="compressor"
    >
      <g
        stroke="currentColor"
        strokeWidth="12.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* c */}
        <path d="M53 33.5C47.5 27.5 39.5 25 31 25C17 25 7.5 35.5 7.5 50C7.5 64.5 17 75 31 75C39.5 75 47.5 72.5 53 66.5" />

        {/* o */}
        <circle cx="94" cy="50" r="24.5" />

        {/* m */}
        <path d="M138 74V38C138 29.5 144.5 25 153.5 25C163 25 170 30.5 170 40V74M170 40C170 30.5 177 25 186.5 25C195.5 25 202 29.5 202 38V74" />

        {/* p */}
        <circle cx="248" cy="50" r="24.5" />
        <path d="M223.5 50V91" />

        {/* r */}
        <path d="M293 74V39C293 30 300 25 310 25C314 25 317.5 26 320 27.5" />

        {/* e */}
        <path d="M337 50H384C384 35.5 374 25 360 25C346 25 336 36 336 50C336 64.5 346 75 361 75C370 75 377.5 71.5 382 66" />

        {/* s */}
        <path d="M438 32C433.5 27 426.5 25 419 25C409 25 402 30.5 402 37.5C402 45 409 47.5 420.5 49.5C432.5 51.5 440 54.5 440 62.5C440 70 432 75 420.5 75C412 75 404.5 72 400 66.5" />

        {/* s */}
        <path d="M495 32C490.5 27 483.5 25 476 25C466 25 459 30.5 459 37.5C459 45 466 47.5 477.5 49.5C489.5 51.5 497 54.5 497 62.5C497 70 489 75 477.5 75C469 75 461.5 72 457 66.5" />

        {/* o */}
        <circle cx="539" cy="50" r="24.5" />

        {/* r */}
        <path d="M582 74V39C582 30 589 25 599 25" />
      </g>
    </svg>
  );
}
