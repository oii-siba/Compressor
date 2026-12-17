import React from 'react';
import { ShieldCheck, Lock } from 'lucide-react';

/**
 * 3D Neumorphic Padlock illustration that stays stationary while idle,
 * shakes on error, and rotates 360deg while morphing into a 3D checkmark
 * on successful Firebase authentication.
 * status: 'idle' | 'loading' | 'unlocked' | 'error'
 */
export default function NeumorphicLock3D({ status = 'idle', shakeKey = 0 }) {
  const isUnlocked = status === 'unlocked';
  const isLoading = status === 'loading';
  const isError = status === 'error';

  const statusText = isUnlocked
    ? 'Authentication Successful'
    : isLoading
      ? 'Verifying credentials...'
      : isError
        ? 'Authentication failed'
        : 'Waiting for authentication';

  const badgeText = isUnlocked ? 'ACCESS GRANTED' : 'SECURE ACCESS';

  return (
    <div className="flex flex-col items-center justify-center text-center select-none py-4 sm:py-6">
      {/* Circular Neumorphic Well + Subtle Ambient Glow */}
      <div className="relative flex items-center justify-center w-52 h-52 sm:w-60 sm:h-60 rounded-full neu-well">
        <div
          className={`absolute inset-4 rounded-full blur-2xl transition-all duration-700 pointer-events-none ${
            isUnlocked
              ? 'bg-gradient-to-tr from-[#FF6D00]/35 via-emerald-400/35 to-[#F4511E]/30 animate-success-glow'
              : isError
                ? 'bg-red-400/20 scale-95'
                : 'bg-gradient-to-tr from-[#FF6D00]/20 via-[#F4511E]/15 to-amber-300/20'
          }`}
        />

        {/* 3D Perspective Stage */}
        <div
          key={isError ? `shake-${shakeKey}` : 'steady'}
          className={`lock-stage relative z-10 w-40 h-40 flex items-center justify-center ${
            isError ? 'animate-lock-shake' : ''
          }`}
        >
          {/* Layer 1: Closed 3D Neumorphic Lock (rotates 360deg and fades out on unlock) */}
          <div
            className={`lock-morph-lock absolute inset-0 flex flex-col items-center justify-center ${
              isUnlocked ? 'is-transforming pointer-events-none' : ''
            }`}
          >
            {/* 3D Metallic Shackle */}
            <div
              className="w-20 h-14 sm:w-24 sm:h-16 rounded-t-full border-[10px] sm:border-[12px] border-b-0 -mb-3 relative z-0"
              style={{
                borderColor: '#cbd5e1',
                boxShadow:
                  'inset 0 3px 6px rgba(255,255,255,0.9), 0 6px 14px rgba(15,23,42,0.12)',
              }}
            />

            {/* 3D Neumorphic Lock Body */}
            <div
              className="relative z-10 w-32 h-28 sm:w-36 sm:h-32 rounded-[26px] flex items-center justify-center"
              style={{
                background: 'linear-gradient(145deg, #ffffff 0%, #eef2f8 100%)',
                boxShadow:
                  '12px 16px 30px rgba(15, 23, 42, 0.14), -8px -8px 20px rgba(255,255,255,0.95), inset 0 2px 4px rgba(255,255,255,0.95)',
              }}
            >
              {/* Inner Keyhole Medallion */}
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center transition-colors duration-300 ${
                  isError
                    ? 'bg-gradient-to-br from-red-500 to-rose-600 shadow-[0_6px_16px_rgba(239,68,68,0.28)]'
                    : 'bg-gradient-to-br from-[#FF6D00] to-[#F4511E] shadow-[0_8px_18px_rgba(244,81,30,0.32)]'
                }`}
              >
                <Lock className="w-7 h-7 text-white" />
              </div>
            </div>
          </div>

          {/* Layer 2: Large 3D Checkmark Badge (rotates & scales into place during the 360deg turn) */}
          <div
            className={`lock-morph-check absolute inset-0 flex items-center justify-center ${
              isUnlocked ? 'is-transforming' : 'opacity-0 pointer-events-none'
            }`}
          >
            {/* Outer Neumorphic Ring with Orange Gradient Accent */}
            <div
              className="w-32 h-32 sm:w-36 sm:h-36 rounded-full p-2.5 flex items-center justify-center"
              style={{
                background: 'linear-gradient(145deg, #ffffff 0%, #eef2f8 100%)',
                boxShadow:
                  '14px 18px 36px rgba(16, 185, 129, 0.24), -8px -8px 22px rgba(255, 255, 255, 0.96), 0 0 0 3px rgba(255, 109, 0, 0.18)',
              }}
            >
              <div className="w-full h-full rounded-full bg-gradient-to-br from-emerald-500 via-emerald-500 to-[#FF6D00] flex items-center justify-center shadow-[inset_0_3px_8px_rgba(255,255,255,0.35),0_10px_24px_rgba(16,185,129,0.35)]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-14 h-14 sm:w-16 sm:h-16 text-white drop-shadow-sm"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M5 12.5l4.5 4.5L19 7"
                    className={isUnlocked ? 'animate-check-draw' : ''}
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Status Badge & Live Indicator */}
      <div className="mt-6 space-y-2">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-extrabold uppercase tracking-[0.14em] transition-colors ${
            isUnlocked
              ? 'bg-emerald-100 text-emerald-700'
              : isError
                ? 'bg-red-100 text-red-600'
                : 'bg-orange-100/90 text-[#F4511E]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{badgeText}</span>
        </span>

        <div
          className={`flex items-center justify-center gap-2 text-xs font-semibold transition-colors ${
            isUnlocked
              ? 'text-emerald-600'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isUnlocked
                ? 'bg-emerald-500'
                : isLoading
                  ? 'bg-[#F4511E] animate-ping'
                  : isError
                    ? 'bg-red-500'
                    : 'bg-amber-400'
            }`}
          />
          <span>{statusText}</span>
        </div>
      </div>
    </div>
  );
}
