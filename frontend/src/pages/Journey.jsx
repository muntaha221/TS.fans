import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ERAS_JOURNEY, ICONIC_SPEECHES } from '../data/journeyData';
import QuotesVault from '../components/QuotesVault';
import { usePlayer } from '../context/PlayerContext';

gsap.registerPlugin(ScrollTrigger);

const Journey = () => {
  const containerRef = useRef(null);
  const heroRef = useRef(null);
  const [activeEraId, setActiveEraId] = useState(ERAS_JOURNEY[0].id);
  const { playSong } = usePlayer();

  useGSAP(() => {
    // Hero Entrance
    const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
    heroTl.from(".journey-hero-badge", { y: -20, opacity: 0, duration: 0.8 })
      .from(".journey-hero-title", { y: 40, opacity: 0, duration: 1.2 }, "-=0.5")
      .from(".journey-hero-desc", { y: 20, opacity: 0, duration: 1 }, "-=0.8")
      .from(".journey-stat-card", { y: 30, opacity: 0, stagger: 0.1, duration: 0.8 }, "-=0.6");

    // ScrollTrigger for each Era Card
    const cards = gsap.utils.toArray('.era-journey-card');
    cards.forEach((card, index) => {
      gsap.from(card, {
        scrollTrigger: {
          trigger: card,
          start: "top 85%",
          toggleActions: "play none none none"
        },
        y: 60,
        opacity: 0,
        scale: 0.96,
        duration: 1.1,
        ease: "power2.out"
      });
    });

    // Parallax background orbs
    gsap.to(".journey-ambient-orb-1", {
      yPercent: 40,
      ease: "none",
      scrollTrigger: {
        trigger: containerRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: 1.5
      }
    });

    gsap.to(".journey-ambient-orb-2", {
      yPercent: -30,
      ease: "none",
      scrollTrigger: {
        trigger: containerRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: 2
      }
    });

  }, { scope: containerRef });

  const scrollToEra = (eraId) => {
    setActiveEraId(eraId);
    const element = document.getElementById(`era-${eraId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div ref={containerRef} className="bg-[#050508] text-slate-300 min-h-screen relative overflow-x-hidden pb-24">
      {/* Background Liquid Atmosphere Orbs */}
      <div className="journey-ambient-orb-1 absolute top-[10%] left-[-10%] w-[500px] sm:w-[700px] h-[500px] sm:h-[700px] bg-violet-600/10 blur-[150px] rounded-full pointer-events-none"></div>
      <div className="journey-ambient-orb-2 absolute top-[40%] right-[-10%] w-[450px] sm:w-[650px] h-[450px] sm:h-[650px] bg-blue-600/10 blur-[160px] rounded-full pointer-events-none"></div>
      <div className="absolute top-[75%] left-[20%] w-[400px] sm:w-[600px] h-[400px] sm:h-[600px] bg-fuchsia-600/8 blur-[180px] rounded-full pointer-events-none"></div>

      {/* Hero Header */}
      <section ref={heroRef} className="relative pt-16 sm:pt-28 pb-12 sm:pb-20 px-4 sm:px-6 lg:px-12 max-w-7xl mx-auto text-center">
        <div className="journey-hero-badge inline-flex items-center gap-2 px-4 py-1.5 mb-6 rounded-full glass-water border-violet-500/30 text-violet-300 text-xs sm:text-sm font-bold uppercase tracking-widest shadow-[0_0_20px_rgba(124,58,237,0.2)]">
          <span>✨</span>
          <span>The Definitive Biography &amp; Chronology</span>
          <span>✨</span>
        </div>

        <h1 className="journey-hero-title text-4xl sm:text-6xl md:text-8xl font-black text-white tracking-tighter leading-none mb-6">
          The <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 via-fuchsia-400 to-cyan-400">Eras</span> Odyssey
        </h1>

        <p className="journey-hero-desc text-base sm:text-xl md:text-2xl text-slate-400 max-w-3xl mx-auto font-serif italic leading-relaxed mb-10">
          "From a 16-year-old girl with an acoustic guitar in Nashville to the undisputed architect of modern music. Twelve distinct musical chapters, one legendary songwriter."
        </p>

        {/* Milestone Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 max-w-4xl mx-auto mb-12">
          <div className="journey-stat-card p-5 sm:p-6 rounded-2xl glass-water border-white/10 hover:border-violet-500/30 transition-all text-center">
            <div className="text-2xl sm:text-4xl font-black text-white mb-1">12</div>
            <div className="text-xs uppercase tracking-widest text-violet-400 font-bold">Studio Eras</div>
          </div>
          <div className="journey-stat-card p-5 sm:p-6 rounded-2xl glass-water border-white/10 hover:border-violet-500/30 transition-all text-center">
            <div className="text-2xl sm:text-4xl font-black text-white mb-1">4×</div>
            <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">Album of the Year</div>
          </div>
          <div className="journey-stat-card p-5 sm:p-6 rounded-2xl glass-water border-white/10 hover:border-violet-500/30 transition-all text-center">
            <div className="text-2xl sm:text-4xl font-black text-white mb-1">$2B+</div>
            <div className="text-xs uppercase tracking-widest text-cyan-400 font-bold">Eras Tour Gross</div>
          </div>
          <div className="journey-stat-card p-5 sm:p-6 rounded-2xl glass-water border-white/10 hover:border-violet-500/30 transition-all text-center">
            <div className="text-2xl sm:text-4xl font-black text-white mb-1">100%</div>
            <div className="text-xs uppercase tracking-widest text-fuchsia-400 font-bold">Original Voice</div>
          </div>
        </div>

        {/* Sticky Era Quick Jump Navigator */}
        <div className="sticky top-20 z-30 py-3 backdrop-blur-2xl bg-[#050508]/85 border-y border-white/[0.06] -mx-4 sm:-mx-6 lg:-mx-12 px-4 sm:px-6 lg:px-12 shadow-2xl">
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar max-w-7xl mx-auto py-1">
            <span className="text-xs font-black uppercase text-slate-500 tracking-wider whitespace-nowrap mr-2 hidden sm:inline">
              Jump To Era:
            </span>
            {ERAS_JOURNEY.map(era => (
              <button
                key={era.id}
                onClick={() => scrollToEra(era.id)}
                className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap border flex items-center gap-1.5 ${
                  activeEraId === era.id
                    ? 'bg-white text-black border-white shadow-lg scale-105'
                    : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: era.color }}></span>
                <span>{era.name.split(' (')[0]}</span>
                <span className="opacity-60 text-[10px]">'{era.year.slice(-2)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Timeline Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 space-y-16 sm:space-y-24 mt-8">
        {ERAS_JOURNEY.map((era, index) => {
          const isEven = index % 2 === 0;
          return (
            <div
              key={era.id}
              id={`era-${era.id}`}
              className="era-journey-card relative rounded-3xl sm:rounded-[2.5rem] glass-water border-white/10 p-6 sm:p-10 lg:p-12 overflow-hidden hover:border-white/20 transition-all duration-700 shadow-2xl"
              style={{
                boxShadow: `0 30px 100px -30px ${era.glowColor}`
              }}
            >
              {/* Era background ambiance glow */}
              <div 
                className="absolute top-0 right-0 w-96 h-96 blur-[120px] rounded-full pointer-events-none opacity-25"
                style={{ backgroundColor: era.color }}
              ></div>

              <div className={`flex flex-col lg:flex-row gap-8 sm:gap-12 items-center ${isEven ? '' : 'lg:flex-row-reverse'}`}>
                {/* Era Visual Imagery Showcase */}
                <div className="w-full lg:w-1/2 relative group">
                  <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden aspect-[4/3] border border-white/10 shadow-2xl">
                    <img 
                      src={era.image} 
                      alt={era.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-1000"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-transparent to-transparent opacity-80"></div>
                    
                    {/* Floating Album Thumbnail Inset */}
                    <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 flex items-center gap-3 bg-black/60 backdrop-blur-xl p-2 rounded-2xl border border-white/10">
                      <img 
                        src={era.portrait} 
                        alt="Album cover" 
                        className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl object-cover shadow-lg"
                      />
                      <div className="pr-3">
                        <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400">Era #{era.eraNumber}</div>
                        <div className="text-xs sm:text-sm font-black text-white">{era.name}</div>
                      </div>
                    </div>

                    {/* Year Badge */}
                    <div 
                      className="absolute top-4 right-4 sm:top-6 sm:right-6 px-3.5 py-1 rounded-full text-xs font-black text-white shadow-xl backdrop-blur-md"
                      style={{ backgroundColor: era.color }}
                    >
                      {era.year}
                    </div>
                  </div>
                </div>

                {/* Era Narrative Content */}
                <div className="w-full lg:w-1/2 space-y-5">
                  <div className="flex items-center gap-3">
                    <span 
                      className="w-3 h-3 rounded-full animate-ping"
                      style={{ backgroundColor: era.color }}
                    ></span>
                    <span className="text-xs sm:text-sm font-black uppercase tracking-[0.25em]" style={{ color: era.color }}>
                      {era.tagline}
                    </span>
                  </div>

                  <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight">
                    {era.name}
                  </h2>

                  <p className="text-slate-300 text-sm sm:text-base leading-relaxed font-light">
                    {era.story}
                  </p>

                  {/* Milestone Callout */}
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-start gap-3">
                    <span className="text-xl">🏆</span>
                    <div>
                      <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">Historical Milestone</div>
                      <div className="text-xs sm:text-sm text-slate-200 font-medium mt-0.5">{era.milestone}</div>
                    </div>
                  </div>

                  {/* Quote of the Era */}
                  <blockquote className="border-l-2 pl-4 py-1 text-sm sm:text-base font-serif italic text-white/90" style={{ borderColor: era.color }}>
                    "{era.iconicQuote}"
                  </blockquote>

                  {/* Signature Anthems & CTA */}
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400 font-bold mr-2">Signature Anthems:</span>
                    {era.signatureSongs.map(song => (
                      <span 
                        key={song}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs text-slate-300 font-medium"
                      >
                        {song}
                      </span>
                    ))}
                  </div>

                  <div className="pt-4 flex items-center gap-4">
                    <Link
                      to={`/albums/${era.albumId}`}
                      className="px-6 py-2.5 rounded-full bg-white text-black font-black text-xs sm:text-sm hover:bg-violet-400 hover:text-white transition-all duration-300 shadow-xl flex items-center gap-2 hover:scale-105"
                    >
                      <span>Explore {era.name.split(' (')[0]} Album</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Quotes and Speeches Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 mt-28">
        <QuotesVault showSpeeches={true} title="Her Most Inspiring Words &amp; Speeches" />
      </section>

      {/* Finale Call to Action */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 text-center mt-28">
        <div className="p-8 sm:p-14 rounded-3xl glass-water border-violet-500/30 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-violet-600/10 via-transparent to-blue-600/10 pointer-events-none"></div>
          <span className="text-4xl mb-4 block">✨</span>
          <h3 className="text-3xl sm:text-4xl font-black text-white mb-4 tracking-tight">
            Ready to Experience the Music?
          </h3>
          <p className="text-slate-400 text-sm sm:text-base max-w-xl mx-auto mb-8 font-serif italic">
            Listen to all 220 official songs, explore vault tracks, and dive into authentic lyric manuscripts in the SWIFtAY Studio.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/albums"
              className="px-8 py-3.5 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 text-white font-black text-sm hover:scale-105 active:scale-95 transition-all shadow-[0_0_25px_rgba(124,58,237,0.4)]"
            >
              Explore Complete Discography
            </Link>
            <Link
              to="/community"
              className="px-8 py-3.5 rounded-full border border-white/10 bg-white/5 text-white font-bold text-sm hover:bg-white/10 transition-all"
            >
              Join the Swiftie Community
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Journey;
