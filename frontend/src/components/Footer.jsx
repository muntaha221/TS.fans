import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Logo from './Logo';

gsap.registerPlugin(ScrollTrigger);

const LYRIC_RIBBON = [
  "BAND-AIDS DON'T FIX BULLET HOLES",
  'LONG LIVE ALL THE MAGIC WE MADE',
  'MAKE THE FRIENDSHIP BRACELETS',
  'MEET ME AT MIDNIGHT',
  'I ONLY SEE DAYLIGHT',
  "ALL'S FAIR IN LOVE AND POETRY",
];

const Footer = () => {
  const footerRef = useRef(null);

  useGSAP(() => {
    // 1. Staggered reveal of footer architectural columns on scroll
    gsap.fromTo(
      '.footer-reveal-item',
      { y: 28, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: footerRef.current,
          start: 'top 92%',
        },
      }
    );

    // 2. Smooth ambient drifting luminescence orbs in the footer stage
    gsap.to('.footer-orb-left', {
      x: 55,
      y: -18,
      scale: 1.18,
      duration: 5.5,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    gsap.to('.footer-orb-right', {
      x: -55,
      y: 16,
      scale: 1.22,
      duration: 6.5,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    // 3. Continuous subtle marquee drift for the lyric curtain ribbon
    gsap.to('.footer-lyric-track', {
      xPercent: -50,
      duration: 28,
      repeat: -1,
      ease: 'none',
    });

    // 4. Specular top hairline light sweep
    gsap.fromTo(
      '.footer-horizon-beam',
      { xPercent: -100 },
      {
        xPercent: 220,
        duration: 4.2,
        repeat: -1,
        repeatDelay: 1.5,
        ease: 'power2.inOut',
      }
    );
  }, { scope: footerRef });

  return (
    <footer
      ref={footerRef}
      className="relative z-10 mt-20 bg-[#11162b]/75 backdrop-blur-2xl border-t border-white/[0.14] overflow-hidden"
    >
      {/* Animated Specular Horizon Beam */}
      <div className="absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden pointer-events-none">
        <div className="footer-horizon-beam w-1/2 h-full bg-gradient-to-r from-transparent via-[#f1e8d3] to-transparent opacity-80" />
      </div>

      {/* Drifting Twilight Bioluminescence Orbs */}
      <div className="footer-orb-left absolute -top-12 left-[12%] w-96 h-44 bg-[#9b87f5]/22 blur-[95px] pointer-events-none rounded-full" />
      <div className="footer-orb-right absolute -bottom-10 right-[12%] w-96 h-44 bg-[#7dd3fc]/18 blur-[95px] pointer-events-none rounded-full" />

      {/* Continuous Kinetic Lyric Strip */}
      <div className="border-b border-white/[0.08] py-3.5 overflow-hidden select-none bg-white/[0.025]">
        <div className="footer-lyric-track flex w-max items-center gap-10 whitespace-nowrap will-change-transform">
          {[...LYRIC_RIBBON, ...LYRIC_RIBBON].map((line, idx) => (
            <div key={idx} className="flex items-center gap-10">
              <span className="text-[11px] font-semibold tracking-[0.28em] text-slate-300/75 hover:text-[#f1e8d3] transition-colors">
                {line}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#c4b5fd]/60" />
            </div>
          ))}
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-12 py-12 md:py-16 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="footer-reveal-item lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left">
            <Logo size="lg" linkTo="/" />
            <p className="text-slate-300/85 mt-4 text-xs sm:text-sm max-w-md leading-relaxed font-light">
              An editorial sanctuary celebrating Taylor Swift&apos;s twelve studio eras, live performances, spoken addresses, lyric anthology, and interactive vocal booth.
            </p>
          </div>

          {/* Interactive Stage Action Card */}
          <div className="footer-reveal-item lg:col-span-4 flex justify-center">
            <div className="w-full max-w-sm p-5 rounded-2xl water-surface-clear water-caustic text-center lg:text-left">
              <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f1e8d3] mb-1.5">
                Encore &amp; Vocal Stage
              </div>
              <p className="text-sm font-serif italic text-white mb-4">
                &ldquo;Band-aids don&apos;t fix bullet holes &mdash; step onto the stage and sing your favorite verse.&rdquo;
              </p>
              <Link
                to="/sing"
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#f5f2eb] text-[#0c0e1c] font-bold text-[11px] uppercase tracking-[0.16em] hover:bg-white transition-all shadow-lg"
              >
                <span>Open Sing Studio</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </Link>
            </div>
          </div>

          <div className="footer-reveal-item lg:col-span-3 flex flex-wrap justify-center lg:justify-end gap-x-6 gap-y-3 text-xs uppercase tracking-[0.18em] font-semibold">
            <Link to="/" className="text-slate-300 hover:text-white transition-colors">Home</Link>
            <Link to="/journey" className="text-[#f1e8d3] hover:text-white transition-colors">Her Journey</Link>
            <Link to="/sing" className="text-[#c4b5fd] hover:text-white transition-colors">Sing Studio</Link>
            <Link to="/albums" className="text-slate-300 hover:text-white transition-colors">Discography</Link>
            <Link to="/about" className="text-slate-300 hover:text-white transition-colors">Biography</Link>
            <Link to="/community" className="text-slate-300 hover:text-white transition-colors">Registry</Link>
          </div>
        </div>

        <div className="footer-reveal-item mt-10 border-t border-white/[0.1] pt-7 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-slate-400 tracking-wide">
          <p>
            &copy; {new Date().getFullYear()} SWIFtAY &mdash; The Eras Archive. Independent Fan Anthology.
          </p>
          <p className="font-serif italic text-slate-200/85">
            Long Live All The Magic We Made
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
