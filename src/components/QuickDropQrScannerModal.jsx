import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, AlertCircle, X, Loader2 } from 'lucide-react';

export default function QuickDropQrScannerModal({ isOpen, onClose, onDetected }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const detectedRef = useRef(false);
  const [status, setStatus] = useState('starting'); // starting | scanning | unsupported | denied
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;

    detectedRef.current = false;
    let active = true;
    const stopStream = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startScanner = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('unsupported');
        setMessage('Camera access is not supported in this browser. Enter the 6-digit code instead.');
        return;
      }

      if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
        setStatus('unsupported');
        setMessage(
          'In-browser QR scanning is not supported on this browser. Use your phone camera app to scan the QR code or enter the 6-digit code.'
        );
        return;
      }

      try {
        setStatus('starting');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('scanning');

        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const scanFrame = async () => {
          if (!active || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes && codes.length > 0 && codes[0].rawValue && !detectedRef.current) {
                detectedRef.current = true;
                stopStream();
                onDetected?.(codes[0].rawValue);
                return;
              }
            } catch {
              // Continue scanning frames
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (!active) return;
        setStatus('denied');
        setMessage(
          err?.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access or enter the 6-digit code manually.'
            : 'Unable to access camera. Please enter the 6-digit code or paste the transfer link.'
        );
      }
    };

    startScanner();
    return () => {
      active = false;
      stopStream();
    };
  }, [isOpen, onDetected]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan QuickDrop QR code"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#FF6D00] to-[#F4511E] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4" />
            <span className="font-semibold text-sm">Scan QuickDrop QR Code</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {status === 'starting' || status === 'scanning' ? (
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-square flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {status === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-white text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-[#F4511E]" />
                  <span>Starting camera...</span>
                </div>
              )}
              {status === 'scanning' && (
                <div className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-[#FF6D00]/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 text-[#F4511E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{message}</p>
            </div>
          )}

          <p className="text-[11.5px] text-center text-slate-500 dark:text-slate-400">
            Point your camera at the sender&apos;s QR code, or close and enter the 6-digit code.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
