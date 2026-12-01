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

  const cardRef = useRef(null);
  const tlRef = useRef(null);

  const dismissNow = () => {
    hasPlayedThisLoad = true;
    if (tlRef.current) tlRef.current.kill();
    if (!cardRef.current) {
      setVisible(false);
      return;
    }
    gsap.to(cardRef.current, {
      opacity: 0,
      y: 16,
      duration: 0.35,
      ease: 'power2.in',
      onComplete: () => setVisible(false),
    });
  };

  useGSAP(() => {
    if (!visible || !cardRef.current) return;
    hasPlayedThisLoad = true;

    const tl = gsap.timeline({
      onComplete: () => setVisible(false),
    });
    tlRef.current = tl;

    tl.fromTo(
      cardRef.current,
      { y: 24, opacity: 0, scale: 0.96 },
      { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'power3.out' }
    ).to(
      cardRef.current,
      { y: 14, opacity: 0, duration: 0.55, ease: 'power2.in' },
      '+=2.8'
    );
  }, { scope: cardRef, dependencies: [visible] });

  if (!visible) return null;

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[65] w-[92vw] max-w-2xl pointer-events-none">
      <div
        ref={cardRef}
        onClick={dismissNow}
        role="status"
        aria-label="Taylor Swift quote"
        className="pointer-events-auto cursor-pointer rounded-2xl bg-[#0c0e18]/88 backdrop-blur-md border border-white/[0.15] px-5 py-4 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)] flex items-start justify-between gap-4"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e6dec8]">
            <span>{quote.era}</span>
            <span className="w-1 h-1 rounded-full bg-white/30" />
            <span>{quote.year}</span>
          </div>
          <p className="text-sm sm:text-base font-serif italic text-white leading-snug">
            &ldquo;{quote.text}&rdquo;
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismissNow();
          }}
          aria-label="Dismiss quote"
          className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded-lg hover:bg-white/[0.08] flex-shrink-0"
        >
          &times;
        </button>
      </div>
    </div>
  );
};

export default QuoteSplashIntro;
