import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ERAS_JOURNEY } from '../data/journeyData';
import QuotesVault from '../components/QuotesVault';
import { usePlayer } from '../context/PlayerContext';
import discographyService from '../services/discographyService';

gsap.registerPlugin(ScrollTrigger);

const Journey = () => {
  const containerRef = useRef(null);
  const spineProgressRef = useRef(null);
  const [activeEraId, setActiveEraId] = useState(ERAS_JOURNEY[0].id);
  const { playSong, currentSong, isPlaying } = usePlayer();

  const activeEra = ERAS_JOURNEY.find((e) => e.id === activeEraId) || ERAS_JOURNEY[0];

  useGSAP(() => {
    // 1. Hero Entrance
    const heroTl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    heroTl
      .fromTo('.j-hero-mask', { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.25, stagger: 0.12 })
      .fromTo('.j-stat-card', { y: 28, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.9 }, '-=0.75');

    // 2. Vertical Architectural Timeline Spine Progress
    if (spineProgressRef.current) {
      gsap.fromTo(
        spineProgressRef.current,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.eras-timeline-track',
            start: 'top center',
            end: 'bottom center',
            scrub: true,
          },
        }
      );
    }

    // 3. Per-Era Card Reveals, Curtain Masks & Active Atmosphere Tracking
    const cards = gsap.utils.toArray('.era-journey-card');
    cards.forEach((card) => {
      const eraId = card.getAttribute('data-era-id');
      const imgWrap = card.querySelector('.era-photo-frame');
      const img = card.querySelector('.era-photo-parallax');
      const contentItems = card.querySelectorAll('.era-stagger-item');

      // Track active era in viewport
      ScrollTrigger.create({
        trigger: card,
        start: 'top 52%',
        end: 'bottom 48%',
        onEnter: () => setActiveEraId(eraId),
        onEnterBack: () => setActiveEraId(eraId),
      });

      // Curtain clip reveal on photography
      if (imgWrap) {
        gsap.fromTo(
          imgWrap,
          { clipPath: 'inset(10% 0% 10% 0% round 24px)', opacity: 0.3 },
          {
            clipPath: 'inset(0% 0% 0% 0% round 24px)',
            opacity: 1,
            duration: 1.15,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 82%',
            },
          }
        );
      }

      // Scrubbed vertical parallax inside image frame
      if (img) {
        gsap.fromTo(
          img,
          { yPercent: -8, scale: 1.12 },
          {
            yPercent: 8,
            scale: 1.12,
            ease: 'none',
            scrollTrigger: {
              trigger: card,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true,
            },
          }
        );
      }

      // Narrative stagger entrance
      if (contentItems.length) {
        gsap.from(contentItems, {
          y: 26,
          opacity: 0,
          duration: 0.85,
          stagger: 0.08,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 78%',
          },
        });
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

  const handlePlayEraSample = (era) => {
    const albumData = discographyService.getAlbumById(era.albumId);
    if (!albumData?.songs?.length) return;
    const matchSong =
      albumData.songs.find((s) => s._id === era.signatureTrackId) ||
      albumData.songs[0];

    playSong(
      {
        ...matchSong,
        albumCover: albumData.album.coverImage,
        albumTitle: albumData.album.title,
      },
      albumData.songs
    );
  };

  return (
    <div ref={containerRef} className="bg-[#040406] text-slate-300 min-h-screen relative overflow-x-hidden pb-28">
      {/* Dynamic Atmosphere Wash synced smoothly to active Era */}
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-1000 z-0 opacity-35"
        style={{
          background: `radial-gradient(circle 780px at 80% 18%, ${activeEra.glowColor}, transparent 70%), radial-gradient(circle 680px at 15% 75%, ${activeEra.glowColor}, transparent 75%)`,
        }}
      />

      {/* Editorial Hero */}
      <section className="relative z-10 pt-16 sm:pt-28 pb-10 sm:pb-16 px-4 sm:px-6 lg:px-12 max-w-7xl mx-auto text-center">
        <div className="overflow-hidden mb-5">
          <div className="j-hero-mask inline-flex items-center gap-3 px-4 py-1.5 rounded-full water-surface-clear text-[10px] sm:text-xs font-semibold uppercase tracking-[0.32em] text-[#e6dec8]">
            <span>Chronological Biography &bull; 2006&ndash;2026</span>
          </div>
        </div>

        <div className="overflow-hidden mb-6">
          <h1 className="j-hero-mask text-5xl sm:text-7xl md:text-[6.25rem] font-black text-white tracking-tight leading-[0.92]">
            The <span className="font-serif italic font-normal text-[#e6dec8]">Eras</span> Odyssey
          </h1>
        </div>

        <div className="overflow-hidden mb-12">
          <p className="j-hero-mask text-base sm:text-xl text-slate-400 max-w-2xl mx-auto font-serif italic leading-relaxed">
            &ldquo;From a sixteen-year-old diarist with an acoustic guitar in Tennessee to the architectural force of modern popular music.&rdquo;
          </p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 max-w-4xl mx-auto mb-12">
          {[
            { value: '12', label: 'Studio Eras' },
            { value: '4×', label: 'Grammy AOTY' },
            { value: '$2B+', label: 'Eras Tour Gross' },
            { value: '220', label: 'Catalog Records' },
          ].map((stat, idx) => (
            <div key={idx} className="j-stat-card p-5 sm:p-6 rounded-2xl water-surface water-caustic text-center">
              <div className="text-2xl sm:text-4xl font-black text-white tracking-tight mb-1">{stat.value}</div>
              <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#e6dec8]/80 font-semibold">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sticky Liquid-Glass Era Jump Dock */}
      <div className="sticky top-[64px] sm:top-[80px] z-30 py-3 glass-nav border-y border-white/[0.08] px-4 sm:px-6 lg:px-12">
        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar max-w-7xl mx-auto py-0.5">
          <span className="text-[10px] font-semibold uppercase text-slate-500 tracking-[0.24em] whitespace-nowrap mr-2 hidden md:inline">
            Chapters
          </span>
          {ERAS_JOURNEY.map((era) => {
            const isSelected = activeEraId === era.id;
            return (
              <button
                key={era.id}
                onClick={() => scrollToEra(era.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 whitespace-nowrap border flex items-center gap-2 ${
                  isSelected
                    ? 'bg-[#f5f2eb] text-[#050508] border-[#f5f2eb] shadow-md'
                    : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: era.color }}
                />
                <span>{era.name.split(' (')[0]}</span>
                <span className="opacity-55 text-[10px] font-mono">&rsquo;{era.year.slice(2, 4)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Timeline With Architectural Progress Spine */}
      <section className="eras-timeline-track relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 mt-14 sm:mt-20">
        {/* Vertical Timeline Spine (Desktop) */}
        <div className="hidden lg:block absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[1px] bg-white/[0.07]">
          <div
            ref={spineProgressRef}
            className="w-full h-full origin-top bg-gradient-to-b from-[#e6dec8] via-[#b8a9f5] to-[#7dd3fc] will-change-transform"
          />
        </div>

        <div className="space-y-16 sm:space-y-28">
          {ERAS_JOURNEY.map((era, index) => {
            const isEven = index % 2 === 0;
            const eraActiveTrack = currentSong?.albumTitle === era.name && isPlaying;

            return (
              <article
                key={era.id}
                id={`era-${era.id}`}
                data-era-id={era.id}
                className="era-journey-card relative rounded-3xl sm:rounded-[2.5rem] water-surface water-caustic p-6 sm:p-10 lg:p-14 overflow-hidden"
              >
                {/* Giant Editorial Watermark Numeral */}
                <div
                  aria-hidden="true"
                  className={`hidden md:block absolute top-6 ${
                    isEven ? 'right-10' : 'left-10'
                  } text-[7.5rem] leading-none font-black text-white/[0.025] select-none pointer-events-none font-serif italic`}
                >
                  {String(era.eraNumber).padStart(2, '0')}
                </div>

                {/* Era Ambient Highlight */}
                <div
                  className="absolute -top-24 -right-24 w-96 h-96 blur-[130px] rounded-full pointer-events-none opacity-20"
                  style={{ backgroundColor: era.color }}
                />

                <div className={`relative z-10 flex flex-col lg:flex-row gap-8 sm:gap-12 items-center ${isEven ? '' : 'lg:flex-row-reverse'}`}>
                  {/* Era Photography & Cover Inset */}
                  <div className="w-full lg:w-1/2">
                    <div className="era-photo-frame relative rounded-3xl overflow-hidden aspect-[4/3] border border-white/[0.12] shadow-2xl group">
                      <img
                        src={era.image}
                        alt={era.name}
                        loading="lazy"
                        onError={(e) => { e.currentTarget.src = era.fallbackImage || era.portrait; }}
                        className="era-photo-parallax w-full h-full object-cover will-change-transform"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#040406]/90 via-transparent to-[#040406]/20" />

                      {/* Album Cover Plate */}
                      <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-auto flex items-center gap-3.5 water-surface-clear p-2.5 pr-4 rounded-2xl">
                        <img
                          src={era.portrait}
                          alt={`${era.name} cover`}
                          loading="lazy"
                          onError={(e) => { e.currentTarget.src = era.fallbackImage; }}
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shadow-md"
                        />
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                            Chapter {String(era.eraNumber).padStart(2, '0')} &bull; {era.age}
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-white tracking-tight">
                            {era.name}
                          </div>
                        </div>
                      </div>

                      {/* Year Stamp */}
                      <div className="absolute top-4 right-4 px-3.5 py-1 rounded-full water-surface-clear text-[11px] font-mono font-bold text-white tracking-wider">
                        {era.year}
                      </div>
                    </div>
                  </div>

                  {/* Narrative Content */}
                  <div className="w-full lg:w-1/2 space-y-5">
                    <div className="era-stagger-item flex items-center gap-3">
                      <span
                        className="w-6 h-[1.5px] rounded-full"
                        style={{ backgroundColor: era.color }}
                      />
                      <span
                        className="text-[11px] font-semibold uppercase tracking-[0.24em]"
                        style={{ color: era.color }}
                      >
                        {era.tagline}
                      </span>
                    </div>

                    <h2 className="era-stagger-item text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.06]">
                      {era.name}
                    </h2>

                    <p className="era-stagger-item text-slate-300/90 text-sm sm:text-base leading-relaxed font-light">
                      {era.story}
                    </p>

                    {/* Milestone Plate */}
                    <div className="era-stagger-item p-4 rounded-2xl bg-white/[0.025] border border-white/[0.07] flex items-start gap-3.5">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border border-white/10 bg-white/[0.04]"
                        style={{ color: era.color }}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15l-3.5 2 .9-4-3-2.7 4-.3L12 6l1.6 4 4 .3-3 2.7.9 4L12 15z" />
                        </svg>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                          Landmark Milestone
                        </div>
                        <div className="text-xs sm:text-sm text-slate-100 font-medium mt-0.5 leading-relaxed">
                          {era.milestone}
                        </div>
                      </div>
                    </div>

                    {/* Era Quote */}
                    <blockquote
                      className="era-stagger-item border-l-2 pl-4 py-1 text-sm sm:text-base font-serif italic text-white/90"
                      style={{ borderColor: era.color }}
                    >
                      &ldquo;{era.iconicQuote}&rdquo;
                    </blockquote>

                    {/* Signature Tracks */}
                    <div className="era-stagger-item pt-1 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">
                        Key Tracks:
                      </span>
                      {era.signatureSongs.map((song) => (
                        <span
                          key={song}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.07] text-xs text-slate-300 font-medium"
                        >
                          {song}
                        </span>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="era-stagger-item pt-3 flex flex-wrap items-center gap-3">
                      <Link
                        to={`/albums/${era.albumId}`}
                        className="px-6 py-2.5 rounded-full bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.16em] hover:bg-[#e6dec8] transition-colors flex items-center gap-2 shadow-lg"
                      >
                        <span>Explore Album</span>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                        </svg>
                      </Link>

                      <button
                        onClick={() => handlePlayEraSample(era)}
                        className="px-5 py-2.5 rounded-full water-surface-clear text-xs font-semibold uppercase tracking-[0.16em] text-white hover:border-white/30 transition-all flex items-center gap-2"
                      >
                        <svg className="w-3.5 h-3.5 fill-current" style={{ color: era.color }} viewBox="0 0 20 20">
                          {eraActiveTrack ? (
                            <path fillRule="evenodd" d="M6 4a1 1 0 011 1v10a1 1 0 11-2 0V5a1 1 0 011-1zm7 0a1 1 0 011 1v10a1 1 0 11-2 0V5a1 1 0 011-1z" clipRule="evenodd" />
                          ) : (
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          )}
                        </svg>
                        <span>{eraActiveTrack ? 'Playing Era' : 'Play Signature Track'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Spoken Word & Speeches Archive */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 mt-28">
        <QuotesVault title="Landmark Speeches &amp; Reflections" />
      </section>

      {/* Finale Portal */}
      <section className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center mt-24">
        <div className="p-8 sm:p-14 rounded-3xl water-surface water-caustic relative overflow-hidden">
          <span className="inline-block text-[10px] font-semibold uppercase tracking-[0.3em] text-[#e6dec8] mb-3">
            The Anthology Awaits
          </span>
          <h3 className="text-3xl sm:text-5xl font-black text-white mb-4 tracking-tight">
            Step Inside the Listening Room
          </h3>
          <p className="text-slate-400 text-sm sm:text-base max-w-xl mx-auto mb-8 font-serif italic leading-relaxed">
            Stream audio previews across all twelve studio albums, explore synced lyric manuscripts, and leave your signature in the community registry.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/albums"
              className="px-8 py-3.5 rounded-full bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.18em] hover:bg-[#e6dec8] transition-colors shadow-xl"
            >
              Open Discography
            </Link>
            <Link
              to="/community"
              className="px-8 py-3.5 rounded-full water-surface-clear text-white font-semibold text-xs uppercase tracking-[0.18em] hover:border-white/30 transition-all"
            >
              Community Registry
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Journey;
