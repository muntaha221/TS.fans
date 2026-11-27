import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const journeyHighlights = [
  {
    year: '2006',
    title: 'Nashville Roots',
    desc: "At sixteen, Taylor released her self-titled debut album. Led by 'Tim McGraw' and 'Teardrops on My Guitar', she introduced teenage diary candor into country storytelling.",
  },
  {
    year: '2008',
    title: 'Fearless Crossover',
    desc: "Fearless carried her from amphitheaters to global arenas, earning Album of the Year at the Grammys behind cultural landmarks 'Love Story' and 'You Belong With Me'.",
  },
  {
    year: '2014',
    title: 'The 1989 Reinvention',
    desc: "Moving to New York and embracing 1980s synth-pop architecture, 1989 swept Album of the Year again and cemented her as one of modern pop's defining songwriters.",
  },
  {
    year: '2020',
    title: 'folklore & evermore',
    desc: "Crafted remotely during global isolation, these indie chamber-folk sister records widened her literary voice and earned a historic third Album of the Year trophy.",
  },
  {
    year: '2023–2026',
    title: 'The Eras Tour & Vault',
    desc: "Uniting all twelve studio chapters on one monumental five-continent tour while reclaiming her masters and unlocking vault anthologies.",
  },
];

const About = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);

  useGSAP(() => {
    gsap.from('.about-reveal', {
      opacity: 0,
      y: 32,
      stagger: 0.12,
      duration: 1,
      ease: 'power3.out',
    });

    gsap.fromTo(
      '.about-parallax-img',
      { yPercent: -10, scale: 1.12 },
      {
        yPercent: 10,
        scale: 1.12,
        ease: 'none',
        scrollTrigger: {
          trigger: '.about-stage-frame',
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  }, { scope: containerRef });

  useGSAP(() => {
    gsap.fromTo(
      '.journey-text',
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }
    );
  }, { scope: containerRef, dependencies: [activeIndex] });

  return (
    <div ref={containerRef} className="container mx-auto px-4 sm:px-6 lg:px-12 py-12 sm:py-20 min-h-screen">
      <div className="max-w-6xl mx-auto space-y-12 sm:space-y-16">
        {/* Header Card */}
        <div className="about-reveal text-center relative py-14 sm:py-24 px-6 sm:px-10 rounded-3xl sm:rounded-[2.75rem] water-surface water-caustic overflow-hidden">
          <div className="absolute -top-20 -left-20 w-80 h-80 bg-[#9b87f5]/10 blur-[120px] rounded-full pointer-events-none" />
          <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-[#7dd3fc]/8 blur-[120px] rounded-full pointer-events-none" />

          <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.32em] text-[#e6dec8] mb-4">
            Artist Profile
          </span>
          <h1 className="text-4xl sm:text-6xl md:text-8xl font-black text-white mb-5 tracking-tight relative z-10 leading-none">
            The <span className="font-serif italic font-normal text-[#e6dec8]">Legend</span> of Taylor
          </h1>
          <p className="text-sm sm:text-lg md:text-xl text-slate-400 font-light tracking-wide relative z-10 max-w-2xl mx-auto">
            Songwriter. Architect of Eras. Four-Time Album of the Year Laureate.
          </p>
        </div>

        {/* Parallax Stage Frame */}
        <div className="about-reveal about-stage-frame relative rounded-3xl sm:rounded-[2.75rem] overflow-hidden water-surface group h-[280px] sm:h-[520px] md:h-[640px]">
          <img
            src="/about_hero.png"
            alt="Taylor Swift performing live"
            className="about-parallax-img w-full h-full object-cover grayscale-[20%] group-hover:grayscale-0 transition-all duration-1000 will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#040406] via-[#040406]/25 to-transparent z-10" />
          <div className="absolute bottom-6 sm:bottom-10 left-6 sm:left-10 z-20">
            <div className="flex items-center gap-3 text-white water-surface-clear px-4 py-2 rounded-full">
              <div className="w-6 h-[1.5px] bg-[#e6dec8]" />
              <span className="font-semibold text-[10px] sm:text-xs uppercase tracking-[0.26em]">
                Eras Tour Mainstage
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Turning Points */}
        <div className="about-reveal water-surface rounded-3xl sm:rounded-[2.75rem] p-6 sm:p-14">
          <div className="text-center mb-10 sm:mb-12">
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#e6dec8]">
              Career Landmarks
            </span>
            <h2 className="text-3xl sm:text-5xl font-black text-white mt-2 tracking-tight">
              Defining Turning Points
            </h2>
          </div>

          <div className="flex flex-col lg:flex-row gap-6 sm:gap-10 items-stretch">
            <div className="w-full lg:w-1/3 flex flex-row lg:flex-col overflow-x-auto lg:overflow-x-visible gap-3 pb-3 lg:pb-0 hide-scrollbar">
              {journeyHighlights.map((item, idx) => (
                <button
                  key={item.year}
                  onClick={() => setActiveIndex(idx)}
                  className={`flex-shrink-0 text-left px-5 sm:px-6 py-4 rounded-2xl transition-all duration-300 border ${
                    activeIndex === idx
                      ? 'bg-white/[0.08] border-white/25 text-white shadow-lg'
                      : 'bg-white/[0.02] border-white/[0.06] text-slate-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <div className={`text-[10px] font-mono font-bold tracking-widest mb-1 ${activeIndex === idx ? 'text-[#e6dec8]' : 'text-slate-500'}`}>
                    {item.year}
                  </div>
                  <div className="font-bold text-sm sm:text-base">{item.title}</div>
                </button>
              ))}
            </div>

            <div className="w-full lg:w-2/3 bg-black/35 rounded-2xl p-6 sm:p-12 border border-white/[0.07] journey-text min-h-[240px] flex flex-col justify-center">
              <div className="inline-flex items-center gap-3 mb-4">
                <span className="w-6 h-[1.5px] bg-[#e6dec8]" />
                <span className="text-[#e6dec8] font-mono font-bold tracking-widest uppercase text-xs">
                  {journeyHighlights[activeIndex].year}
                </span>
              </div>
              <h3 className="text-2xl sm:text-4xl font-black text-white mb-4 tracking-tight">
                {journeyHighlights[activeIndex].title}
              </h3>
              <p className="text-base sm:text-xl text-slate-300 leading-relaxed font-serif italic">
                {journeyHighlights[activeIndex].desc}
              </p>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-white/[0.07] text-center">
            <Link
              to="/journey"
              className="water-caustic inline-flex items-center gap-3 px-8 py-3.5 rounded-full bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.18em] hover:bg-[#e6dec8] transition-all shadow-xl"
            >
              <span>Open Full 12-Era Odyssey &amp; Speeches</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default About;
