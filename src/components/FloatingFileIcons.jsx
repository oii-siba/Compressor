import React, { useEffect, useRef } from 'react';

const FLOATING_TILES = [
  // Hero & Main Upload Area (Top 3% - 26%)
  {
    label: 'PDF',
    side: 'left',
    bg: 'from-[#ef4444] to-[#dc2626]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(220,38,38,0.45)]',
    pos: 'top-[3.5%] left-[2%] xl:left-[3%]',
    rot: '-12deg',
    driftX: '7px',
    dur: '5.2s',
    delay: '0s',
    showOnMobile: true,
  },
  {
    label: 'WAV',
    side: 'left',
    bg: 'from-[#a855f7] to-[#7c3aed]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(124,58,237,0.42)]',
    pos: 'top-[6%] left-[15%] xl:left-[17%]',
    rot: '-8deg',
    driftX: '-6px',
    dur: '6.4s',
    delay: '0.6s',
    showOnMobile: false,
  },
  {
    label: 'JPG',
    side: 'left',
    bg: 'from-[#f43f5e] to-[#db2777]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(219,39,119,0.42)]',
    pos: 'top-[13%] left-[3%] xl:left-[4.5%]',
    rot: '-10deg',
    driftX: '8px',
    dur: '5.8s',
    delay: '1.1s',
    showOnMobile: true,
  },
  {
    label: 'PNG',
    side: 'left',
    bg: 'from-[#38bdf8] to-[#0284c7]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(2,132,199,0.42)]',
    pos: 'top-[22%] left-[2%] xl:left-[2.8%]',
    rot: '-14deg',
    driftX: '-7px',
    dur: '6.8s',
    delay: '0.3s',
    showOnMobile: false,
  },
  {
    label: 'HTML',
    side: 'right',
    bg: 'from-[#3b82f6] to-[#1d4ed8]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(29,78,216,0.42)]',
    pos: 'top-[4.5%] right-[19%] xl:right-[21%]',
    rot: '9deg',
    driftX: '6px',
    dur: '5.6s',
    delay: '0.4s',
    showOnMobile: false,
  },
  {
    label: 'AVI',
    side: 'right',
    bg: 'from-[#6366f1] to-[#4338ca]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(67,56,202,0.42)]',
    pos: 'top-[3.5%] right-[2%] xl:right-[3%]',
    rot: '13deg',
    driftX: '-8px',
    dur: '6.5s',
    delay: '0.8s',
    showOnMobile: true,
  },
  {
    label: 'MOV',
    side: 'right',
    bg: 'from-[#f59e0b] to-[#d97706]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(217,119,6,0.42)]',
    pos: 'top-[9%] right-[12%] xl:right-[14%]',
    rot: '7deg',
    driftX: '7px',
    dur: '6.0s',
    delay: '1.2s',
    showOnMobile: false,
  },
  {
    label: 'SVG',
    side: 'right',
    bg: 'from-[#14b8a6] to-[#0d9488]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(13,148,136,0.42)]',
    pos: 'top-[15%] right-[3%] xl:right-[4%]',
    rot: '11deg',
    driftX: '-6px',
    dur: '5.4s',
    delay: '0.2s',
    showOnMobile: true,
  },
  {
    label: 'MP4',
    side: 'right',
    bg: 'from-[#84cc16] to-[#65a30d]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(101,163,13,0.42)]',
    pos: 'top-[24%] right-[2%] xl:right-[3%]',
    rot: '12deg',
    driftX: '8px',
    dur: '6.9s',
    delay: '1.0s',
    showOnMobile: false,
  },

  // Between Trusted Brands & How Compressor Works (33% - 46%)
  {
    label: 'DOCX',
    side: 'left',
    bg: 'from-[#60a5fa] to-[#2563eb]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(37,99,235,0.42)]',
    pos: 'top-[34%] left-[2.5%] xl:left-[3.5%]',
    rot: '8deg',
    driftX: '6px',
    dur: '5.1s',
    delay: '1.4s',
    showOnMobile: false,
  },
  {
    label: 'ZIP',
    side: 'right',
    bg: 'from-[#fb923c] to-[#ea580c]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(234,88,12,0.42)]',
    pos: 'top-[36%] right-[2.5%] xl:right-[3.5%]',
    rot: '-9deg',
    driftX: '-7px',
    dur: '6.1s',
    delay: '0.9s',
    showOnMobile: false,
  },
  {
    label: 'CSV',
    side: 'left',
    bg: 'from-[#10b981] to-[#059669]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(5,150,105,0.42)]',
    pos: 'top-[45%] left-[3%] xl:left-[4%]',
    rot: '-7deg',
    driftX: '7px',
    dur: '5.9s',
    delay: '0.5s',
    showOnMobile: false,
  },

  // Around How Compressor Works Section (52% - 66%)
  {
    label: 'PDF',
    side: 'right',
    bg: 'from-[#ef4444] to-[#dc2626]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(220,38,38,0.42)]',
    pos: 'top-[53%] right-[2.5%] xl:right-[3.5%]',
    rot: '10deg',
    driftX: '-6px',
    dur: '6.6s',
    delay: '0.7s',
    showOnMobile: true,
  },
  {
    label: 'WAV',
    side: 'left',
    bg: 'from-[#a855f7] to-[#7c3aed]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(124,58,237,0.42)]',
    pos: 'top-[60%] left-[2%] xl:left-[3%]',
    rot: '-11deg',
    driftX: '8px',
    dur: '5.5s',
    delay: '1.3s',
    showOnMobile: false,
  },
  {
    label: 'MP4',
    side: 'right',
    bg: 'from-[#84cc16] to-[#65a30d]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(101,163,13,0.42)]',
    pos: 'top-[64%] right-[2%] xl:right-[3%]',
    rot: '9deg',
    driftX: '-8px',
    dur: '7.1s',
    delay: '0.4s',
    showOnMobile: false,
  },

  // Near FAQ Section (72% - 83%)
  {
    label: 'JPG',
    side: 'left',
    bg: 'from-[#f43f5e] to-[#db2777]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(219,39,119,0.42)]',
    pos: 'top-[73%] left-[2.5%] xl:left-[4%]',
    rot: '-8deg',
    driftX: '6px',
    dur: '6.2s',
    delay: '0.9s',
    showOnMobile: true,
  },
  {
    label: 'PNG',
    side: 'right',
    bg: 'from-[#38bdf8] to-[#0284c7]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(2,132,199,0.42)]',
    pos: 'top-[76%] right-[2.5%] xl:right-[4%]',
    rot: '12deg',
    driftX: '-7px',
    dur: '5.7s',
    delay: '0.2s',
    showOnMobile: false,
  },
  {
    label: 'MOV',
    side: 'left',
    bg: 'from-[#f59e0b] to-[#d97706]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(217,119,6,0.42)]',
    pos: 'top-[83%] left-[3%] xl:left-[4.5%]',
    rot: '7deg',
    driftX: '7px',
    dur: '6.7s',
    delay: '1.1s',
    showOnMobile: false,
  },

  // Near Bottom CTA & Footer (88% - 95%)
  {
    label: 'DOC',
    side: 'right',
    bg: 'from-[#60a5fa] to-[#2563eb]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(37,99,235,0.42)]',
    pos: 'top-[88%] right-[3%] xl:right-[4.5%]',
    rot: '-10deg',
    driftX: '-6px',
    dur: '5.4s',
    delay: '0.6s',
    showOnMobile: false,
  },
  {
    label: 'ZIP',
    side: 'left',
    bg: 'from-[#fb923c] to-[#ea580c]',
    shadow: 'shadow-[0_12px_24px_-6px_rgba(234,88,12,0.42)]',
    pos: 'top-[92%] left-[2.5%] xl:left-[3.5%]',
    rot: '-12deg',
    driftX: '8px',
    dur: '6.3s',
    delay: '1.5s',
    showOnMobile: false,
  },
];

const REPULSION_RADIUS = 200;
const MAX_DISPLACEMENT = 100;
const DAMPING = 0.16;

export default React.memo(function FloatingFileIcons() {
  const wrapperRefs = useRef([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const offsets = FLOATING_TILES.map(() => ({ x: 0, y: 0, tx: 0, ty: 0 }));
    let mouseX = -9999;
    let mouseY = -9999;
    let rafId = null;

    const tick = () => {
      let needsMore = false;
      const enabled = window.innerWidth >= 768;

      wrapperRefs.current.forEach((el, idx) => {
        if (!el) return;
        const state = offsets[idx];
        const tile = FLOATING_TILES[idx];

        if (enabled && mouseX > -9000) {
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2 - state.x;
          const cy = rect.top + rect.height / 2 - state.y;
          const dx = cx - mouseX;
          const dy = cy - mouseY;
          const dist = Math.hypot(dx, dy);

          if (dist < REPULSION_RADIUS && dist > 0.5) {
            const force = ((REPULSION_RADIUS - dist) / REPULSION_RADIUS) * MAX_DISPLACEMENT;
            let tx = (dx / dist) * force;
            const ty = (dy / dist) * force;

            // Keep icons along the margins so they never drift over central text/upload box
            if (tile.side === 'left' && tx > 18) tx = 18;
            if (tile.side === 'right' && tx < -18) tx = -18;

            state.tx = tx;
            state.ty = ty;
          } else {
            state.tx = 0;
            state.ty = 0;
          }
        } else {
          state.tx = 0;
          state.ty = 0;
        }

        state.x += (state.tx - state.x) * DAMPING;
        state.y += (state.ty - state.y) * DAMPING;

        if (
          Math.abs(state.x) > 0.1 ||
          Math.abs(state.y) > 0.1 ||
          state.tx !== 0 ||
          state.ty !== 0
        ) {
          needsMore = true;
          el.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0)`;
        } else if (state.x !== 0 || state.y !== 0) {
          state.x = 0;
          state.y = 0;
          el.style.transform = 'translate3d(0px, 0px, 0)';
        }
      });

      if (needsMore) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const startLoop = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMouseMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      startLoop();
    };

    const onMouseLeave = () => {
      mouseX = -9999;
      mouseY = -9999;
      startLoop();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      style={{ contain: 'layout style' }}
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px] z-10"
      aria-hidden="true"
    >
      {FLOATING_TILES.map((tile, idx) => (
        /* Outer wrapper: handles mouse repulsion (translate3d) */
        <div
          key={`${tile.label}-${idx}`}
          ref={(el) => {
            wrapperRefs.current[idx] = el;
          }}
          style={{ willChange: 'transform' }}
          className={`absolute ${tile.pos} ${
            tile.showOnMobile ? 'block opacity-75 sm:opacity-100' : 'hidden lg:block'
          }`}
        >
          {/* Inner wrapper: handles continuous floating, scaling (0.85->1.12), and rotation */}
          <div
            style={{
              '--tile-rot': tile.rot,
              '--drift-x': tile.driftX,
              '--float-dur': tile.dur,
              '--float-delay': tile.delay,
            }}
            className={`floating-tile flex flex-col justify-between w-[38px] h-[46px] sm:w-[44px] sm:h-[52px] xl:w-[50px] xl:h-[58px] rounded-[10px] bg-gradient-to-br ${tile.bg} ${tile.shadow} p-1.5 sm:p-2 select-none border border-white/25`}
          >
            <span className="file-tile-corner" />
            <span className="text-[9px] sm:text-[10px] xl:text-[11px] font-extrabold tracking-tight text-white leading-none mt-0.5 drop-shadow-sm">
              {tile.label}
            </span>
            <div className="flex flex-col gap-[3px] mt-1">
              <span className="h-[2.5px] w-full rounded-full bg-white/35" />
              <span className="h-[2.5px] w-[72%] rounded-full bg-white/25" />
              <span className="h-[2.5px] w-[85%] rounded-full bg-white/20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});
