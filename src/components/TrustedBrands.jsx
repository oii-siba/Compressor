import React from 'react';

export default React.memo(function TrustedBrands() {
  return (
    <section
      aria-label="Trusted brands placeholder showcase"
      className="relative z-20 w-full max-w-[920px] mx-auto px-4 sm:px-6 pt-7 sm:pt-9 pb-5 sm:pb-6"
    >
      {/* Muted slate company-style placeholder wordmarks */}
      <div className="flex flex-wrap items-center justify-center gap-x-7 sm:gap-x-10 gap-y-3 text-[#7a8494]">
        {/* instacart */}
        <div className="flex items-center gap-1.5 select-none opacity-85">
          <svg className="w-3.5 h-3.5 text-[#7a8494]" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L14.5 9H21L15.8 13.2L17.8 20L12 15.8L6.2 20L8.2 13.2L3 9H9.5L12 2Z" />
          </svg>
          <span className="text-[15px] font-bold tracking-tight">instacart</span>
        </div>

        {/* twilio */}
        <div className="flex items-center gap-1.5 select-none opacity-85">
          <svg className="w-4 h-4 text-[#7a8494]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="12" cy="12" r="9" />
            <circle cx="9.2" cy="9.2" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="14.8" cy="9.2" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="9.2" cy="14.8" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="14.8" cy="14.8" r="1.4" fill="currentColor" stroke="none" />
          </svg>
          <span className="text-[15px] font-bold tracking-tight">twilio</span>
        </div>

        {/* upwork */}
        <div className="select-none opacity-85">
          <span className="text-[16px] font-bold tracking-[-0.03em]">upwork</span>
        </div>

        {/* Telia */}
        <div className="flex items-center gap-1.5 select-none opacity-85">
          <span className="w-4 h-3.5 rounded-[45%_55%_50%_50%/55%_45%_55%_45%] bg-[#7a8494] inline-block" />
          <span className="text-[15px] font-semibold tracking-tight">Telia</span>
        </div>

        {/* SIXT */}
        <div className="select-none opacity-85">
          <span className="text-[16px] font-black italic tracking-tight">SIXT</span>
        </div>

        {/* DECATHLON */}
        <div className="select-none opacity-85">
          <span className="inline-block bg-[#7a8494] text-white text-[11px] font-extrabold tracking-wider px-2.5 py-1 rounded-[2px]">
            DECATHLON
          </span>
        </div>

        {/* Booking.com */}
        <div className="select-none opacity-85">
          <span className="text-[15px] font-bold tracking-tight">Booking.com</span>
        </div>
      </div>

      {/* Small uppercase caption */}
      <p className="mt-3.5 text-center text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
        TRUSTED BY INDUSTRY LEADERS WORLDWIDE
      </p>
    </section>
  );
});
