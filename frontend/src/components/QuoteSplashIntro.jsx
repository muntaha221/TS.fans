import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { SWIFT_QUOTES } from '../data/journeyData';

let hasPlayedThisLoad = false;

const QuoteSplashIntro = () => {
  const [visible, setVisible] = useState(() => !hasPlayedThisLoad);
  const [quote] = useState(() => {
    const idx = Math.floor(Math.random() * SWIFT_QUOTES.length);
    return SWIFT_QUOTES[idx] || SWIFT_QUOTES[0];
  });

  const overlayRef = useRef(null);
  const tlRef = useRef(null);

  const dismissNow = () => {
    hasPlayedThisLoad = true;
    if (tlRef.current) {
      tlRef.current.kill();
    }
    if (!overlayRef.current) {
      setVisible(false);
      return;
    }
    gsap.to(overlayRef.current, {
      opacity: 0,
      scale: 1.03,
      duration: 0.45,
      ease: 'power2.inOut',
      onComplete: () => setVisible(false),
    });
  };

  useGSAP(() => {
    if (!visible || !overlayRef.current) return;
    hasPlayedThisLoad = true;

    const tl = gsap.timeline({
      onComplete: () => setVisible(false),
    });
    tlRef.current = tl;

    tl.fromTo(
      '.splash-badge',
      { y: 18, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out' }
    )
      .fromTo(
        '.splash-word',
        { y: 26, opacity: 0, filter: 'blur(6px)' },
        {
          y: 0,
          opacity: 1,
          filter: 'blur(0px)',
          duration: 0.65,
          stagger: 0.035,
          ease: 'power3.out',
        },
        '-=0.35'
      )
      .fromTo(
        '.splash-rule',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.85, ease: 'expo.out' },
        '-=0.35'
      )
      .fromTo(
        '.splash-meta',
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, ease: 'power2.out' },
        '-=0.55'
      )
      .to(
        '.splash-content',
        { y: -18, opacity: 0, duration: 0.65, ease: 'power2.in' },
        '+=1.35'
      )
      .to(
        overlayRef.current,
        { opacity: 0, duration: 0.65, ease: 'power2.inOut' },
        '-=0.35'
      );
  }, { scope: overlayRef, dependencies: [visible] });

  if (!visible) return null;

  const words = quote.text.split(' ');

  return (
    <div
      ref={overlayRef}
      onClick={dismissNow}
      role="dialog"
      aria-label="Opening Taylor Swift quote"
      className="fixed inset-0 z-[75] flex items-center justify-center px-6 bg-[#10152b]/88 backdrop-blur-2xl cursor-pointer select-none"
    >
      {/* Subtle radial glow behind typography */}
      <div
        aria-hidden="true"
        className="absolute w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-[#9b87f5]/20 via-[#7dd3fc]/15 to-[#f1e8d3]/15 blur-[110px] pointer-events-none"
      />

      <div className="splash-content relative z-10 max-w-3xl text-center space-y-7">
        <div className="splash-badge inline-flex items-center gap-3 px-4 py-1.5 rounded-full water-surface-clear">
          <span className="w-1.5 h-1.5 rounded-full bg-[#f1e8d3]" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.34em] text-[#f1e8d3]">
            {quote.era} &bull; {quote.year}
          </span>
        </div>

        <blockquote className="text-2xl sm:text-4xl md:text-5xl font-serif italic text-white leading-snug tracking-tight">
          &ldquo;
          {words.map((word, idx) => (
            <span key={idx} className="splash-word inline-block mr-[0.26em] will-change-transform">
              {word}
            </span>
          ))}
          &rdquo;
        </blockquote>

        <div className="splash-rule mx-auto w-28 h-[1px] origin-center bg-gradient-to-r from-transparent via-[#f1e8d3]/80 to-transparent" />

        <div className="splash-meta flex flex-col items-center gap-2">
          <span className="text-xs uppercase tracking-[0.32em] font-semibold text-slate-300">
            Taylor Swift
          </span>
          <span className="text-[10px] uppercase tracking-[0.24em] text-slate-400/80">
            Click anywhere to skip
          </span>
        </div>
      </div>
    </div>
  );
};

export default QuoteSplashIntro;
