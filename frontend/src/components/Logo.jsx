import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const Logo = ({ size = 'md', linkTo = '/' }) => {
  const logoRef = useRef(null);
  const sBoxRef = useRef(null);
  const sparkleRef = useRef(null);

  useGSAP(() => {
    // Continuous subtle breathing hover animation
    gsap.to(sBoxRef.current, {
      y: -2,
      rotation: 3,
      duration: 2.4,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut"
    });

    gsap.to(sparkleRef.current, {
      scale: 1.25,
      rotation: 180,
      opacity: 0.9,
      duration: 3,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut"
    });
  }, { scope: logoRef });

  const handleMouseEnter = () => {
    gsap.to(sBoxRef.current, {
      scale: 1.15,
      rotation: -12,
      duration: 0.4,
      ease: "back.out(2)"
    });
  };

  const handleMouseLeave = () => {
    gsap.to(sBoxRef.current, {
      scale: 1,
      rotation: 0,
      duration: 0.5,
      ease: "power2.out"
    });
  };

  const isLg = size === 'lg';
  const boxDim = isLg ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-9 h-9 sm:w-11 sm:h-11';
  const sSize = isLg ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl';
  const textTracking = isLg ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base';

  return (
    <Link 
      to={linkTo} 
      ref={logoRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="flex items-center gap-2.5 sm:gap-3 group select-none transition-transform"
      title="SWIFtAY — The Ultimate Taylor Swift Fan Hub"
    >
      {/* Animated Stylish "S" Emblem */}
      <div 
        ref={sBoxRef}
        className={`relative ${boxDim} rounded-2xl logo-s-badge flex items-center justify-center cursor-pointer`}
      >
        {/* Floating Sparkle accent */}
        <span 
          ref={sparkleRef} 
          className="absolute -top-1 -right-1 text-[10px] sm:text-xs text-amber-300 pointer-events-none drop-shadow-[0_0_8px_rgba(253,224,71,0.8)]"
        >
          ✨
        </span>
        
        {/* Inner Glass Highlight */}
        <div className="absolute inset-[1px] rounded-[15px] bg-gradient-to-b from-white/25 via-transparent to-black/30 pointer-events-none"></div>

        {/* The Stylish "S" */}
        <span className={`relative z-10 ${sSize} font-serif font-black text-white italic tracking-tighter drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)] transform -rotate-2`}>
          S
        </span>
      </div>

      {/* "WIFtAY" Brand Typography */}
      <div className="flex flex-col leading-none">
        <div className={`font-black tracking-widest uppercase ${textTracking} flex items-center`}>
          <span className="text-white group-hover:text-slate-100 transition-colors drop-shadow-md">
            WIFt
          </span>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 via-fuchsia-400 to-cyan-400 group-hover:brightness-125 transition-all">
            AY
          </span>
        </div>
        <span className="text-[7px] sm:text-[8px] tracking-[0.35em] text-violet-400/70 font-semibold uppercase mt-0.5">
          Taylor Swift Hub
        </span>
      </div>
    </Link>
  );
};

export default Logo;
