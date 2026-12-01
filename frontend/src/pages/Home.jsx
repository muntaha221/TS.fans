import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import AlbumCard from '../components/AlbumCard';
import QuotesVault from '../components/QuotesVault';
import WebGLShaderStage from '../components/WebGLShaderStage';
import { SHADER_VARIANTS } from '../data/shaderVariants';
import WebGLImageShader from '../components/WebGLImageShader';
import { VISUAL_GALLERY, ICONIC_SPEECHES } from '../data/journeyData';
import { usePlayer } from '../context/PlayerContext';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const FEATURED_ALBUMS = [
  {
    _id: 'album_1',
    title: 'Taylor Swift',
    releaseDate: '2006-10-24',
    coverImage: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/be/e1/48/bee148d6-d16c-d8f7-0173-d6cf6d684aa1/08PNDIM00678.rgb.jpg/1000x1000bb.jpg',
    description: 'The self-titled debut that started it all. A country-pop masterpiece exploring young love and heartbreak.',
  },
  {
    _id: 'album_2',
    title: "Fearless (Taylor's Version)",
    releaseDate: '2021-04-09',
    coverImage: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/c3/d0/1c/c3d01c88-73e7-187e-fd62-e1744de979a6/21UMGIM09915.rgb.jpg/1000x1000bb.jpg',
    description: 'The first re-recorded album. A celebration of youth, magic, and the courage to be fearless.',
  },
  {
    _id: 'album_3',
    title: "Speak Now (Taylor's Version)",
    releaseDate: '2023-07-07',
    coverImage: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/9f/3c/0a/9f3c0a60-f9e0-a34e-60e5-0be1f182896b/23UMGIM63932.rgb.jpg/1000x1000bb.jpg',
    description: 'An entirely self-written album. Confessions, open letters, and the electric spark of being young.',
  },
  {
    _id: 'album_4',
    title: "Red (Taylor's Version)",
    releaseDate: '2021-11-12',
    coverImage: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/c6/27/9c/c6279c07-9329-827d-31c4-f5d4c7d99ff4/21UM1IM25046.rgb.jpg/1000x1000bb.jpg',
    description: "The experimental pop-rock transition. A mosaic of feelings that are all 'Red'.",
  },
];

const HERO_SHADER_FRAMES = [
  {
    src: '/hero.jpg',
    era: 'The Eras Monograph',
    year: '2024',
    title: 'The Sovereign Stage',
  },
  {
    src: '/about_hero.png',
    era: 'Midnights Era',
    year: '2023',
    title: 'Acoustic Spotlight',
  },
  {
    src: '/showgirl.png',
    era: 'Life of a Showgirl',
    year: '2026',
    title: 'Velvet Curtain Vault',
  },
];

const SHADER_SWATCHES = {
  pearl: 'from-[#8a7df5] via-[#73d1fa] to-[#f2e3c7]',
  aurora: 'from-[#bd8af9] via-[#f59ed6] to-[#85dbfc]',
  caustic: 'from-[#47c2f5] via-[#9ee0fa] to-[#ad9efa]',
  champagne: 'from-[#f0c48f] via-[#d98fc2] to-[#a394f5]',
};

const HERO_IMAGES_ONLY = HERO_SHADER_FRAMES.map((f) => f.src);

const Home = () => {
  const [activeShader, setActiveShader] = useState('pearl');
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const { playSong } = usePlayer();

  const containerRef = useRef(null);
  const heroRef = useRef(null);
  const ribbonRef = useRef(null);

  // Gentle auto-cycle for hero WebGL shader portrait frame
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveFrameIdx((prev) => (prev + 1) % HERO_SHADER_FRAMES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  useGSAP(() => {
    // 1. Editorial Masked Hero Choreography (keeps LCP text visible immediately)
    const heroTl = gsap.timeline({ defaults: { ease: 'expo.out' } });

    heroTl
      .fromTo(
        '.hero-mask-line',
        { yPercent: 90 },
        { yPercent: 0, duration: 0.95, stagger: 0.09 }
      )
      .fromTo(
        '.hero-fade-item',
        { y: 16, opacity: 0.7 },
        { y: 0, opacity: 1, duration: 0.75, stagger: 0.07 },
        '-=0.7'
      )
      .fromTo(
        '.hero-shader-frame',
        { y: 20, scale: 0.97 },
        { y: 0, scale: 1, duration: 0.9 },
        '-=0.75'
      );

    // Subtle floating levitation on the WebGL portrait frame
    gsap.to('.hero-shader-frame', {
      y: -8,
      duration: 3.8,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    // 2. Scroll-Scrubbed Hero Depth Dissolution
    gsap.to('.hero-foreground', {
      yPercent: -12,
      opacity: 0.15,
      ease: 'none',
      scrollTrigger: {
        trigger: heroRef.current,
        start: '25% top',
        end: 'bottom top',
        scrub: true,
      },
    });

    // 3. Opposing Scroll-Scrubbed Typographic Ribbons + Velocity Skew
    gsap.to('.ribbon-track-left', {
      xPercent: -20,
      ease: 'none',
      scrollTrigger: {
        trigger: '.ribbon-section',
        start: 'top bottom',
        end: 'bottom top',
        scrub: 0.8,
      },
    });

    gsap.to('.ribbon-track-right', {
      xPercent: 20,
      ease: 'none',
      scrollTrigger: {
        trigger: '.ribbon-section',
        start: 'top bottom',
        end: 'bottom top',
        scrub: 0.8,
      },
    });

    if (ribbonRef.current) {
      const skewSetter = gsap.quickTo(ribbonRef.current, 'skewX', {
        duration: 0.45,
        ease: 'power3.out',
      });
      ScrollTrigger.create({
        trigger: '.ribbon-section',
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const skew = gsap.utils.clamp(-8, 8, self.getVelocity() / -260);
          skewSetter(skew);
        },
      });
    }

    // 4. Visual Monograph Curtain Reveal Cards (uncropped clean framing)
    gsap.utils.toArray('.gallery-monograph-card').forEach((card, i) => {
      gsap.fromTo(
        card,
        { y: 42, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.85,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
          },
        }
      );

      if (i % 2 === 1) {
        gsap.to(card, {
          y: -16,
          ease: 'none',
          scrollTrigger: {
            trigger: card,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1.0,
          },
        });
      }
    });

    // 5. Generic section header & speech card reveals
    gsap.utils.toArray('.editorial-reveal').forEach((el) => {
      gsap.from(el, {
        y: 30,
        opacity: 0,
        duration: 0.85,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 86%',
        },
      });
    });

    // 6. Journey Monument Scroll Expansion & Animated Career Counters
    gsap.fromTo(
      '.journey-monument',
      { scale: 0.96, y: 24, opacity: 0.5 },
      {
        scale: 1,
        y: 0,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: '.journey-monument',
          start: 'top 90%',
          end: 'top 42%',
          scrub: 0.75,
        },
      }
    );

    gsap.utils.toArray('.stat-counter').forEach((el) => {
      const target = Number(el.getAttribute('data-target') || 0);
      const suffix = el.getAttribute('data-suffix') || '';
      const obj = { val: 0 };
      gsap.to(obj, {
        val: target,
        duration: 1.4,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          once: true,
        },
        onUpdate: () => {
          el.textContent = `${Math.round(obj.val)}${suffix}`;
        },
      });
    });

    gsap.from('.album-card-reveal', {
      y: 38,
      scale: 0.97,
      opacity: 0,
      duration: 0.8,
      stagger: 0.1,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.featured-albums-grid',
        start: 'top 85%',
      },
    });
  }, { scope: containerRef });

  const handleQuickPlayAlbum = async (albumId) => {
    const mod = await import('../services/discographyService');
    const data = mod.default.getAlbumById(albumId);
    if (data?.songs?.length > 0) {
      const lead = data.songs[0];
      playSong(
        {
          ...lead,
          albumCover: data.album.coverImage,
          albumTitle: data.album.title,
        },
        data.songs
      );
    }
  };

  // Interactive 3D perspective tilt on monograph gallery cards
  const handleCardPointerMove = (e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -8;
    const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
    gsap.to(card, {
      rotateX: rx,
      rotateY: ry,
      transformPerspective: 900,
      duration: 0.4,
      ease: 'power2.out',
    });
  };

  const handleCardPointerLeave = (e) => {
    gsap.to(e.currentTarget, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.7,
      ease: 'power3.out',
    });
  };

  const currentFrame = HERO_SHADER_FRAMES[activeFrameIdx];

  return (
    <div ref={containerRef} className="relative text-slate-100 min-h-screen overflow-x-hidden">
      {/* FULL-VIEWPORT GSAP-CONTROLLED WEBGL / GLSL SHADER CANVAS */}
      <WebGLShaderStage variant={activeShader} />

      {/* Subtle dark atmospheric veil */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none bg-gradient-to-b from-[#040406]/35 via-transparent to-[#040406]/70"
      />

      {/* FOREGROUND EDITORIAL CONTENT LAYER */}
      <div className="relative z-10">
        {/* HERO SECTION */}
        <section
          ref={heroRef}
          className="relative min-h-[calc(100svh-4.5rem)] flex items-center py-6 sm:py-10 lg:py-12 overflow-hidden"
        >
          <div className="hero-foreground container mx-auto px-4 sm:px-6 lg:px-12 will-change-transform">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Editorial Typography & Shader Controls */}
              <div className="lg:col-span-7 text-center lg:text-left">
                <div className="hero-fade-item inline-flex items-center gap-3 px-4 py-1.5 mb-5 rounded-full water-surface-clear">
                  <span className="w-2 h-2 rounded-full bg-gradient-to-r from-[#f1e8d3] to-[#7dd3fc] animate-pulse" />
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.34em] text-[#f3ead6]">
                    2006 &mdash; 2026 Monograph
                  </span>
                </div>

                <h1 className="flex flex-col items-center lg:items-start mb-5">
                  <div className="overflow-hidden">
                    <span className="hero-mask-line block text-base sm:text-xl md:text-2xl font-serif italic text-slate-100/95 mb-1.5 tracking-wide">
                      Twelve Chapters of Storytelling
                    </span>
                  </div>
                  <div className="overflow-hidden py-0.5">
                    <span className="hero-mask-line block text-5xl sm:text-6xl xl:text-[6.75rem] font-black tracking-tight leading-[0.9] text-white drop-shadow-[0_10px_34px_rgba(16,20,38,0.55)]">
                      SWIFt<span className="text-champagne">AY</span>
                    </span>
                  </div>
                  <div className="overflow-hidden mt-3">
                    <span className="hero-mask-line block text-[10px] sm:text-xs font-semibold uppercase tracking-[0.6em] text-slate-200/90">
                      The Complete Eras Sanctuary
                    </span>
                  </div>
                </h1>

                <p className="hero-fade-item text-sm sm:text-base text-slate-100/90 max-w-xl mx-auto lg:mx-0 mb-6 font-serif italic leading-relaxed">
                  &ldquo;We don&apos;t just archive the discography&mdash;we trace every reinvention, stage, and lyric across twenty years of history.&rdquo;
                </p>

                {/* Primary Actions */}
                <div className="hero-fade-item flex flex-wrap items-center justify-center lg:justify-start gap-3 mb-7">
                  <Link
                    to="/journey"
                    className="water-caustic px-6 py-3 rounded-full bg-[#f5f2eb] text-[#0b0e1a] font-bold text-xs uppercase tracking-[0.16em] hover:bg-white transition-all duration-300 shadow-[0_14px_40px_-8px_rgba(255,255,255,0.38)] flex items-center gap-2"
                  >
                    <span>Explore Her Journey</span>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                    </svg>
                  </Link>

                  <Link
                    to="/sing"
                    className="water-surface-clear water-caustic px-6 py-3 rounded-full text-[#f3ead6] font-bold text-xs uppercase tracking-[0.16em] hover:text-white hover:border-white/45 transition-all duration-300 flex items-center gap-2"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2" />
                    </svg>
                    <span>Sing Her Songs</span>
                  </Link>

                  <Link
                    to="/albums"
                    className="water-surface-clear water-caustic px-6 py-3 rounded-full text-white font-semibold text-xs uppercase tracking-[0.16em] hover:border-white/40 transition-all duration-300 flex items-center gap-2"
                  >
                    <span>Browse 12 Eras</span>
                  </Link>

                  <button
                    onClick={() => handleQuickPlayAlbum('album_12')}
                    className="water-surface-clear px-5 py-3 rounded-full text-slate-200 font-semibold text-xs uppercase tracking-[0.16em] hover:text-white hover:border-white/40 transition-all duration-300 flex items-center gap-2"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                      <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                    </svg>
                    <span>Listen Vault</span>
                  </button>
                </div>

                {/* Live GLSL Shader Variant Switcher */}
                <div className="hero-fade-item inline-flex flex-col items-center lg:items-start gap-2">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.26em] text-slate-200/85">
                    <span>GLSL Shader Atmosphere</span>
                    <span className="w-1 h-1 rounded-full bg-white/40" />
                    <span className="text-[#f3ead6]">{SHADER_VARIANTS[activeShader]?.subtitle}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 p-1.5 rounded-2xl sm:rounded-full water-surface-clear">
                    {Object.values(SHADER_VARIANTS).map((preset) => {
                      const isSelected = activeShader === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setActiveShader(preset.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold tracking-wide whitespace-nowrap transition-all duration-300 ${isSelected
                            ? 'bg-white text-[#0d1122] shadow-md'
                            : 'text-slate-100 hover:text-white hover:bg-white/[0.12]'
                            }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full bg-gradient-to-tr ${SHADER_SWATCHES[preset.id]} ring-1 ring-white/40`}
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive WebGL GLSL Image Ripple & Chromatic Shader Display */}
              <div className="lg:col-span-5 flex justify-center">
                <div className="hero-shader-frame relative w-full max-w-[400px] rounded-[2rem] p-2.5 water-surface water-caustic">
                  <div className="relative aspect-square rounded-[1.5rem] overflow-hidden bg-[#06070c]">
                    <WebGLImageShader
                      images={HERO_IMAGES_ONLY}
                      activeIndex={activeFrameIdx}
                      className="cursor-crosshair"
                    />

                    {/* Subtle translucent editorial scrim */}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#101426]/85 via-transparent to-transparent pointer-events-none" />

                    {/* Top Interactive Shader Badge */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
                      <span className="px-3 py-1 rounded-full water-surface-clear text-[10px] font-semibold uppercase tracking-[0.22em] text-white/95">
                        Interactive GLSL Surface
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-mono text-[#f3ead6]">
                        0{activeFrameIdx + 1} / 0{HERO_SHADER_FRAMES.length}
                      </span>
                    </div>

                    {/* Bottom Plate + Frame Switcher */}
                    <div className="absolute bottom-4 left-4 right-4 p-4 rounded-2xl water-surface-clear">
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f3ead6]">
                            {currentFrame.era} &bull; {currentFrame.year}
                          </div>
                          <div className="text-base sm:text-lg font-bold text-white tracking-tight mt-0.5">
                            {currentFrame.title}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {HERO_SHADER_FRAMES.map((frame, idx) => (
                            <button
                              key={frame.title}
                              type="button"
                              aria-label={`View ${frame.title}`}
                              onClick={() => setActiveFrameIdx(idx)}
                              className={`h-2 rounded-full transition-all duration-300 ${idx === activeFrameIdx
                                ? 'w-6 bg-white'
                                : 'w-2 bg-white/35 hover:bg-white/70'
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCROLL-SCRUBBED EDITORIAL TYPOGRAPHIC RIBBON */}
        <section className="ribbon-section py-8 sm:py-11 border-y border-white/[0.12] bg-white/[0.035] backdrop-blur-md overflow-hidden select-none">
          <div ref={ribbonRef} className="will-change-transform">
            <div className="ribbon-track-left flex items-center gap-8 whitespace-nowrap will-change-transform mb-3">
              {[
                'TAYLOR SWIFT 2006', 'FEARLESS', 'SPEAK NOW', 'RED', '1989', 'REPUTATION',
                'LOVER', 'FOLKLORE', 'EVERMORE', 'MIDNIGHTS', 'THE TORTURED POETS DEPARTMENT', 'LIFE OF A SHOWGIRL'
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-8">
                  <span className="text-xl sm:text-3xl font-black tracking-tight text-white/40 hover:text-white/90 transition-colors">
                    {item}
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f1e8d3]/65" />
                </div>
              ))}
            </div>

            <div className="ribbon-track-right flex items-center gap-8 whitespace-nowrap will-change-transform -translate-x-24">
              {[
                '4x GRAMMY ALBUM OF THE YEAR', '220 OFFICIAL RECORDINGS', 'ALL TOO WELL (10 MINUTE VERSION)',
                'ERAS TOUR WORLDWIDE', 'NYU HONORARY DOCTORATE', 'LONG POND STUDIO SESSIONS', 'FROM THE VAULT'
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-8">
                  <span className="text-sm sm:text-base font-serif italic tracking-wider text-slate-300/80">
                    {item}
                  </span>
                  <span className="w-4 h-[1px] bg-white/25" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* VISUAL MONOGRAPH — ASYMMETRIC PARALLAX GALLERY */}
        <section className="py-20 sm:py-28 container mx-auto px-4 sm:px-6 lg:px-12">
          <div className="editorial-reveal flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[1px] bg-[#f1e8d3]/80" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#f1e8d3]">
                  Visual Monograph
                </span>
              </div>
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
                On Stage &amp; In Frame
              </h2>
            </div>
            <Link
              to="/journey"
              className="group inline-flex items-center gap-3 text-slate-200 font-semibold hover:text-white transition-colors text-xs uppercase tracking-[0.2em]"
            >
              <span>Enter Complete Chronology</span>
              <span className="w-9 h-9 rounded-full water-surface-clear flex items-center justify-center group-hover:scale-110 transition-transform">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {VISUAL_GALLERY.map((photo, idx) => (
              <Link
                key={idx}
                to={`/albums/${photo.albumId}`}
                onPointerMove={handleCardPointerMove}
                onPointerLeave={handleCardPointerLeave}
                className={`gallery-monograph-card group relative rounded-3xl overflow-hidden water-surface water-caustic will-change-transform ${idx % 3 === 1 ? 'lg:mt-10' : ''
                  }`}
              >
                <div className="aspect-square overflow-hidden relative bg-[#06070c]">
                  <img
                    src={photo.src}
                    alt={photo.caption}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { e.currentTarget.src = photo.fallback; }}
                    className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.03] will-change-transform"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#040406]/90 via-transparent to-transparent pointer-events-none" />

                  {/* Floating Glass Caption Plate */}
                  <div className="absolute bottom-4 left-4 right-4 p-4 rounded-2xl water-surface-clear flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f3ead6]">
                        {photo.era} &bull; {photo.year}
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white tracking-tight mt-0.5">
                        {photo.caption}
                      </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-white group-hover:bg-white group-hover:text-black transition-colors">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M7 7h10v10" />
                      </svg>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <div className="editorial-divider max-w-6xl mx-auto" />

        {/* FEATURED RECORDS SECTION */}
        <section className="py-20 sm:py-28 container mx-auto px-4 sm:px-6 lg:px-12">
          <div className="editorial-reveal flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[1px] bg-[#c4b5fd]/80" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#c4b5fd]">
                  Original Recordings
                </span>
              </div>
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
                Featured Records
              </h2>
            </div>
            <Link
              to="/albums"
              className="group inline-flex items-center gap-3 text-slate-200 font-semibold hover:text-white transition-colors text-xs uppercase tracking-[0.2em]"
            >
              <span>View Full Anthology</span>
              <span className="w-9 h-9 rounded-full water-surface-clear flex items-center justify-center group-hover:scale-110 transition-transform">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </span>
            </Link>
          </div>

          <div className="featured-albums-grid grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8">
            {FEATURED_ALBUMS.map((album) => (
              <div key={album._id} className="album-card-reveal">
                <AlbumCard album={album} />
              </div>
            ))}
          </div>
        </section>

        {/* THE ODYSSEY MONUMENT BANNER */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-12 py-8">
          <div className="journey-monument relative rounded-3xl sm:rounded-[2.75rem] p-8 sm:p-14 lg:p-16 water-surface water-caustic overflow-hidden">
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-6">
                <span className="inline-block px-3.5 py-1 rounded-full water-surface-clear text-[#f3ead6] text-[10px] font-semibold uppercase tracking-[0.26em]">
                  2006 &ndash; 2026 Chronicle
                </span>
                <h3 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-[1.05]">
                  From Hendersonville to the Sovereign Stadiums
                </h3>
                <p className="text-slate-200/90 text-sm sm:text-base leading-relaxed font-light max-w-2xl">
                  Walk through an interactive, scroll-choreographed timeline spanning all twelve studio eras&mdash;pairing rare tour photography, historic milestones, direct soundtrack playback, and landmark speeches.
                </p>

                {/* GSAP Animated Career Counters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {[
                    { target: 12, suffix: '', label: 'Studio Eras' },
                    { target: 220, suffix: '+', label: 'Archived Songs' },
                    { target: 4, suffix: 'x', label: 'Grammy AOTY' },
                    { target: 20, suffix: ' yrs', label: 'Living History' },
                  ].map((stat) => (
                    <div key={stat.label} className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/[0.12]">
                      <div
                        className="stat-counter text-xl sm:text-2xl font-black text-white font-mono"
                        data-target={stat.target}
                        data-suffix={stat.suffix}
                      >
                        0{stat.suffix}
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.18em] text-slate-300 mt-1">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex flex-wrap gap-4">
                  <Link
                    to="/journey"
                    className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-[#0b0e1a] font-bold text-xs uppercase tracking-[0.18em] hover:bg-white transition-all flex items-center gap-2.5 shadow-xl"
                  >
                    <span>Begin Her Journey</span>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                    </svg>
                  </Link>
                </div>
              </div>

              {/* Layered Speech Spotlight Preview inside Monument */}
              <div className="lg:col-span-5">
                <div className="p-6 sm:p-8 rounded-2xl bg-[#101426]/45 border border-white/[0.15] backdrop-blur-xl space-y-4 shadow-xl">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#f3ead6]">
                    {ICONIC_SPEECHES[0].badge} &bull; {ICONIC_SPEECHES[0].year}
                  </div>
                  <blockquote className="font-serif italic text-lg sm:text-xl text-white leading-relaxed">
                    &ldquo;{ICONIC_SPEECHES[0].quote}&rdquo;
                  </blockquote>
                  <div className="text-xs text-slate-300 font-medium">
                    &mdash; {ICONIC_SPEECHES[0].title}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SPOKEN WORD, LYRICS & QUOTES VAULT */}
        <section className="container mx-auto px-4 sm:px-6 lg:px-12 py-20 sm:py-28">
          <QuotesVault title="Lyrics, Words &amp; Landmark Speeches" />
        </section>
      </div>
    </div>
  );
};

export default Home;
