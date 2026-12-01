import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const Logo = ({ size = 'md', linkTo = '/' }) => {
  const logoRef = useRef(null);
  const badgeRef = useRef(null);
  const sGlyphRef = useRef(null);
  const sheenRef = useRef(null);

  useGSAP(() => {
    // Subtle organic breathing levitation on the S emblem
    gsap.to(badgeRef.current, {
      y: -2.5,
      duration: 2.8,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    // Subtle periodic liquid light sheen sweep across the glass emblem
    gsap.fromTo(
      sheenRef.current,
      { xPercent: -140 },
      {
        xPercent: 180,
        duration: 2.2,
        repeat: -1,
        repeatDelay: 4.5,
        ease: 'power2.inOut',
      }
    );
  }, { scope: logoRef });

  const handleMouseEnter = () => {
    gsap.to(badgeRef.current, {
      scale: 1.08,
      rotateY: -12,
      rotateX: 8,
      duration: 0.45,
      ease: 'power3.out',
    });
    gsap.to(sGlyphRef.current, {
      scale: 1.06,
      duration: 0.45,
      ease: 'power3.out',
    });
  };

  const handleMouseLeave = () => {
    gsap.to(badgeRef.current, {
      scale: 1,
      rotateY: 0,
      rotateX: 0,
      duration: 0.6,
      ease: 'power3.out',
    });
    gsap.to(sGlyphRef.current, {
      scale: 1,
      duration: 0.6,
      ease: 'power3.out',
    });
  };

  const isLg = size === 'lg';
  const boxDim = isLg ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10 sm:w-11 sm:h-11';
  const wordSize = isLg ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg';

  return (
    <Link
      to={linkTo}
      ref={logoRef}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '600px' }}
      className="inline-flex items-center gap-3 group select-none"
      title="SWIFtAY — The Eras Archive"
    >
      {/* Sculpted Animated "S" Monogram Emblem */}
      <div
        ref={badgeRef}
        className={`relative ${boxDim} rounded-2xl logo-s-badge flex items-center justify-center overflow-hidden`}
      >
        {/* Continuous animated optical perimeter light-trace */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 48 48"
          fill="none"
        >
          <defs>
            <linearGradient id="logoTraceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3efe6" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#b8a9f5" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <rect
            x="1.25"
            y="1.25"
            width="45.5"
            height="45.5"
            rx="14.5"
            stroke="url(#logoTraceGrad)"
            strokeWidth="1.25"
            className="logo-orbit-stroke"
          />
        </svg>

        {/* Glass sheen sweep */}
        <div
          ref={sheenRef}
          className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12 pointer-events-none"
        />

        {/* Custom Calligraphy / Editorial Vector "S" */}
        <svg
          ref={sGlyphRef}
          viewBox="0 0 40 40"
          className="relative z-10 w-[56%] h-[56%] drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
          fill="none"
        >
          <defs>
            <linearGradient id="sMonogramGrad" x1="10%" y1="5%" x2="90%" y2="95%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="52%" stopColor="#e6dec8" />
              <stop offset="100%" stopColor="#b8a9f5" />
            </linearGradient>
          </defs>
          <path
            d="M27.5 11.5C27.5 7.9 24.1 5.5 19.8 5.5C15.1 5.5 11.8 8.2 11.8 11.8C11.8 16.3 16.4 17.8 20.5 19.1C24.9 20.5 29.2 22.1 29.2 27.2C29.2 31.6 25.1 34.5 19.6 34.5C14.7 34.5 11.1 31.9 10.5 27.9"
            stroke="url(#sMonogramGrad)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="28.2" cy="11.5" r="1.5" fill="#e6dec8" />
          <circle cx="10.8" cy="27.8" r="1.5" fill="#b8a9f5" />
        </svg>
      </div>

      {/* Architectural "WIFtAY" Wordmark */}
      <div className="flex flex-col leading-none">
        <div className={`font-black tracking-[0.14em] ${wordSize} flex items-baseline`}>
          <span className="text-[#f8f6f2] group-hover:text-white transition-colors">
            WIFt
          </span>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#e6dec8] via-[#c4b5fd] to-[#93c5fd] group-hover:brightness-110 transition-all">
            AY
          </span>
        </div>
        <span className="text-[8px] sm:text-[9px] tracking-[0.34em] text-slate-400/80 font-medium uppercase mt-1">
          The Eras Archive
        </span>
      </div>
    </Link>
  );
};

export default Logo;
