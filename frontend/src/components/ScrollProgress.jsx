import React, { useRef, useState, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const ScrollProgress = () => {
  const barRef = useRef(null);
  const [showTop, setShowTop] = useState(false);

  useGSAP(() => {
    gsap.fromTo(
      barRef.current,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.25,
        },
      }
    );
  });

  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 480);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Fixed hairline scroll indicator */}
      <div className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none bg-white/[0.04]">
        <div
          ref={barRef}
          className="h-full origin-left bg-gradient-to-r from-[#e6dec8] via-[#b8a9f5] to-[#7dd3fc] will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Floating liquid-glass Return to Top control */}
      <button
        onClick={scrollToTop}
        aria-label="Return to top"
        className={`fixed bottom-24 right-4 sm:right-8 z-30 w-10 h-10 rounded-full water-surface-clear flex items-center justify-center text-white/80 hover:text-white hover:scale-110 transition-all duration-500 ${
          showTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
        </svg>
      </button>
    </>
  );
};

export default ScrollProgress;
