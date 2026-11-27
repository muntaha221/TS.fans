import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import AlbumCard from '../components/AlbumCard';
import QuotesVault from '../components/QuotesVault';
import { VISUAL_GALLERY, ICONIC_SPEECHES } from '../data/journeyData';
import { usePlayer } from '../context/PlayerContext';
import discographyService from '../services/discographyService';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const Home = () => {
  const [featuredAlbums, setFeaturedAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const { playSong } = usePlayer();
  const containerRef = useRef(null);
  const heroRef = useRef(null);

  useEffect(() => {
    const fetchAlbums = async () => {
      try {
        const res = await api.get('/albums');
        const data = Array.isArray(res.data) ? res.data : [];
        setFeaturedAlbums(data.slice(0, 4));
      } catch (error) {
        console.error('Error fetching albums:', error);
        setFeaturedAlbums([]);
      } finally {
        setLoading(false);
      }
    };
    fetchAlbums();
  }, []);

  useGSAP(() => {
    // 1. Editorial Masked Hero Choreography (GPU transform only)
    const heroTl = gsap.timeline({ defaults: { ease: 'expo.out' } });

    heroTl
      .fromTo(
        '.hero-bg-image',
        { scale: 1.14, opacity: 0 },
        { scale: 1.02, opacity: 0.56, duration: 2.1 }
      )
      .fromTo(
        '.hero-mask-line',
        { yPercent: 115, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 1.35, stagger: 0.14 },
        '-=1.6'
      )
      .fromTo(
        '.hero-fade-item',
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.05, stagger: 0.12 },
        '-=0.95'
      );

    // 2. Scroll-Scrubbed Hero Depth & Parallax Dissolution
    gsap.to('.hero-bg-image', {
      yPercent: 22,
      scale: 1.12,
      opacity: 0.15,
      ease: 'none',
      scrollTrigger: {
        trigger: heroRef.current,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    });

    gsap.to('.hero-foreground', {
      yPercent: -16,
      opacity: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: heroRef.current,
        start: '15% top',
        end: 'bottom top',
        scrub: true,
      },
    });

    // 3. Opposing Scroll-Scrubbed Typographic Ribbons
    gsap.to('.ribbon-track-left', {
      xPercent: -18,
      ease: 'none',
      scrollTrigger: {
        trigger: '.ribbon-section',
        start: 'top bottom',
        end: 'bottom top',
        scrub: 1,
      },
    });

    gsap.to('.ribbon-track-right', {
      xPercent: 18,
      ease: 'none',
      scrollTrigger: {
        trigger: '.ribbon-section',
        start: 'top bottom',
        end: 'bottom top',
        scrub: 1,
      },
    });

    // 4. Visual Monograph Parallax Gallery Cards
    gsap.utils.toArray('.gallery-monograph-card').forEach((card, i) => {
      gsap.from(card, {
        y: 55,
        opacity: 0,
        duration: 1.05,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 86%',
        },
      });

      const img = card.querySelector('.gallery-parallax-img');
      if (img) {
        gsap.fromTo(
          img,
          { yPercent: -8 },
          {
            yPercent: 8,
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

      // Asymmetric vertical drift between columns
      if (i % 2 === 1) {
        gsap.to(card, {
          y: -24,
          ease: 'none',
          scrollTrigger: {
            trigger: card,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1.2,
          },
        });
      }
    });

    // 5. Generic section header & speech card reveals
    gsap.utils.toArray('.editorial-reveal').forEach((el) => {
      gsap.from(el, {
        y: 36,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 85%',
        },
      });
    });

    // 6. Journey Monument Scroll Expansion
    gsap.fromTo(
      '.journey-monument',
      { scale: 0.96, opacity: 0.4 },
      {
        scale: 1,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: '.journey-monument',
          start: 'top 88%',
          end: 'top 40%',
          scrub: 0.8,
        },
      }
    );
  }, { scope: containerRef });

  useGSAP(() => {
    if (!loading && featuredAlbums.length > 0) {
      gsap.from('.album-card-reveal', {
        y: 44,
        opacity: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.featured-albums-grid',
          start: 'top 84%',
        },
      });
    }
  }, { scope: containerRef, dependencies: [loading, featuredAlbums] });

  const handleQuickPlayAlbum = (albumId) => {
    const data = discographyService.getAlbumById(albumId);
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

  return (
    <div ref={containerRef} className="bg-[#040406] text-slate-200 min-h-screen overflow-x-hidden">
      {/* HERO SECTION */}
      <section ref={heroRef} className="relative h-[100svh] min-h-[640px] flex items-center justify-center overflow-hidden">
        {/* Background Layer */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div
            className="hero-bg-image absolute inset-0 bg-cover bg-center will-change-transform"
            style={{ backgroundImage: "url('/hero.jpg')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040406]/80 via-[#040406]/45 to-[#040406]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#040406]/85 via-transparent to-[#040406]/85" />

          {/* Subtle Optical Liquid Light Blobs */}
          <div className="absolute top-[18%] left-[18%] w-[420px] h-[420px] bg-[#9b87f5]/10 blur-[140px] rounded-full" />
          <div className="absolute bottom-[20%] right-[16%] w-[380px] h-[380px] bg-[#7dd3fc]/8 blur-[140px] rounded-full" />
        </div>

        {/* Hero Foreground */}
        <div className="hero-foreground relative z-10 container mx-auto px-4 sm:px-6 text-center will-change-transform">
          <div className="hero-fade-item inline-flex items-center gap-3 px-4 py-1.5 mb-8 rounded-full water-surface-clear">
            <span className="w-1.5 h-1.5 rounded-full bg-[#e6dec8]" />
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.38em] text-[#e6dec8]">
              2006 &mdash; 2026 Monograph
            </span>
          </div>

          <h1 className="flex flex-col items-center mb-8">
            <div className="overflow-hidden">
              <span className="hero-mask-line block text-lg sm:text-2xl md:text-3xl font-serif italic text-slate-400 mb-2 tracking-wide">
                Twelve Chapters of Storytelling
              </span>
            </div>
            <div className="overflow-hidden py-1">
              <span className="hero-mask-line block text-5xl sm:text-7xl md:text-[8.75rem] font-black tracking-tight leading-[0.88] text-[#f8f6f2]">
                SWIFt<span className="text-champagne">AY</span>
              </span>
            </div>
            <div className="overflow-hidden mt-5">
              <span className="hero-mask-line block text-[10px] sm:text-xs font-semibold uppercase tracking-[0.75em] text-slate-400/90">
                The Complete Eras Sanctuary
              </span>
            </div>
          </h1>

          <p className="hero-fade-item text-sm sm:text-lg md:text-xl text-slate-300/85 max-w-2xl mx-auto mb-10 sm:mb-12 font-serif italic leading-relaxed px-4">
            &ldquo;We don&apos;t just archive the discography&mdash;we trace every reinvention, stage, and lyric across twenty years of history.&rdquo;
          </p>

          <div className="hero-fade-item flex flex-col sm:flex-row items-center justify-center gap-3.5 max-w-2xl mx-auto">
            <Link
              to="/journey"
              className="water-caustic px-7 sm:px-8 py-3.5 sm:py-4 rounded-full bg-[#f5f2eb] text-[#050508] font-bold text-xs sm:text-sm uppercase tracking-[0.16em] hover:bg-[#e6dec8] transition-all duration-300 shadow-[0_14px_40px_-10px_rgba(255,255,255,0.28)] flex items-center gap-2.5 w-full sm:w-auto justify-center"
            >
              <span>Explore Her Journey</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>

            <Link
              to="/albums"
              className="water-surface-clear water-caustic px-7 sm:px-8 py-3.5 sm:py-4 rounded-full text-white font-semibold text-xs sm:text-sm uppercase tracking-[0.16em] hover:border-white/30 transition-all duration-300 flex items-center gap-2.5 w-full sm:w-auto justify-center"
            >
              <span>Browse 12 Eras</span>
            </Link>

            <button
              onClick={() => handleQuickPlayAlbum('album_12')}
              className="water-surface-clear px-6 py-3.5 sm:py-4 rounded-full text-[#e6dec8] font-semibold text-xs sm:text-sm uppercase tracking-[0.16em] hover:text-white hover:border-white/30 transition-all duration-300 flex items-center gap-2 w-full sm:w-auto justify-center"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
              </svg>
              <span>Listen Vault</span>
            </button>
          </div>
        </div>

        {/* Minimal Architectural Scroll Cue */}
        <div className="hero-fade-item absolute bottom-7 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3 pointer-events-none">
          <span className="text-[9px] font-semibold uppercase tracking-[0.35em] text-slate-500">Scroll</span>
          <div className="w-[1px] h-10 bg-gradient-to-b from-white/40 to-transparent" />
        </div>
      </section>

      {/* SCROLL-SCRUBBED EDITORIAL TYPOGRAPHIC RIBBON */}
      <section className="ribbon-section py-8 sm:py-12 border-y border-white/[0.06] bg-white/[0.012] overflow-hidden select-none">
        <div className="ribbon-track-left flex items-center gap-8 whitespace-nowrap will-change-transform mb-3">
          {[
            'TAYLOR SWIFT 2006', 'FEARLESS', 'SPEAK NOW', 'RED', '1989', 'REPUTATION',
            'LOVER', 'FOLKLORE', 'EVERMORE', 'MIDNIGHTS', 'THE TORTURED POETS DEPARTMENT', 'LIFE OF A SHOWGIRL'
          ].map((item, idx) => (
            <div key={idx} className="flex items-center gap-8">
              <span className="text-xl sm:text-3xl font-black tracking-tight text-white/25 hover:text-white/70 transition-colors">
                {item}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#e6dec8]/40" />
            </div>
          ))}
        </div>

        <div className="ribbon-track-right flex items-center gap-8 whitespace-nowrap will-change-transform -translate-x-24">
          {[
            '4× GRAMMY ALBUM OF THE YEAR', '220 OFFICIAL RECORDINGS', 'ALL TOO WELL (10 MINUTE VERSION)',
            'ERAS TOUR WORLDWIDE', 'NYU HONORARY DOCTORATE', 'LONG POND STUDIO SESSIONS', 'FROM THE VAULT'
          ].map((item, idx) => (
            <div key={idx} className="flex items-center gap-8">
              <span className="text-sm sm:text-base font-serif italic tracking-wider text-slate-500">
                {item}
              </span>
              <span className="w-4 h-[1px] bg-white/15" />
            </div>
          ))}
        </div>
      </section>

      {/* VISUAL MONOGRAPH — ASYMMETRIC PARALLAX GALLERY */}
      <section className="py-20 sm:py-28 container mx-auto px-4 sm:px-6 lg:px-12">
        <div className="editorial-reveal flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <span className="w-8 h-[1px] bg-[#e6dec8]/60" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#e6dec8]/90">
                Visual Monograph
              </span>
            </div>
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
              On Stage &amp; In Frame
            </h2>
          </div>
          <Link
            to="/journey"
            className="group inline-flex items-center gap-3 text-slate-300 font-semibold hover:text-white transition-colors text-xs uppercase tracking-[0.2em]"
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
              className={`gallery-monograph-card group relative rounded-3xl overflow-hidden water-surface water-caustic ${
                idx % 3 === 1 ? 'lg:mt-10' : ''
              }`}
            >
              <div className="aspect-[4/5] overflow-hidden relative">
                <img
                  src={photo.src}
                  alt={photo.caption}
                  loading="lazy"
                  onError={(e) => { e.currentTarget.src = photo.fallback; }}
                  className="gallery-parallax-img w-full h-[116%] -mt-[8%] object-cover transition-transform duration-700 group-hover:scale-105 will-change-transform"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#040406] via-[#040406]/25 to-transparent opacity-85" />

                {/* Floating Glass Caption Plate */}
                <div className="absolute bottom-4 left-4 right-4 p-4 rounded-2xl water-surface-clear flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#e6dec8]">
                      {photo.era} &bull; {photo.year}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-white tracking-tight mt-0.5">
                      {photo.caption}
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white group-hover:bg-white group-hover:text-black transition-colors">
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
              <span className="w-8 h-[1px] bg-[#b8a9f5]/60" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b8a9f5]">
                Original Recordings
              </span>
            </div>
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
              Featured Records
            </h2>
          </div>
          <Link
            to="/albums"
            className="group inline-flex items-center gap-3 text-slate-300 font-semibold hover:text-white transition-colors text-xs uppercase tracking-[0.2em]"
          >
            <span>View Full Anthology</span>
            <span className="w-9 h-9 rounded-full water-surface-clear flex items-center justify-center group-hover:scale-110 transition-transform">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </span>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="water-surface rounded-2xl aspect-[3/4] animate-pulse" />
            ))}
          </div>
        ) : featuredAlbums.length > 0 ? (
          <div className="featured-albums-grid grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8">
            {featuredAlbums.map((album) => (
              <div key={album._id} className="album-card-reveal">
                <AlbumCard album={album} />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 water-surface rounded-3xl">
            <p className="text-slate-400 font-medium text-base">Discography catalog is currently unavailable.</p>
          </div>
        )}
      </section>

      {/* THE ODYSSEY MONUMENT BANNER */}
      <section className="container mx-auto px-4 sm:px-6 lg:px-12 py-8">
        <div className="journey-monument relative rounded-3xl sm:rounded-[2.75rem] p-8 sm:p-14 lg:p-16 water-surface water-caustic overflow-hidden">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#9b87f5]/12 blur-[120px] rounded-full pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-[#7dd3fc]/10 blur-[120px] rounded-full pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-block px-3.5 py-1 rounded-full water-surface-clear text-[#e6dec8] text-[10px] font-semibold uppercase tracking-[0.26em]">
                2006 &ndash; 2026 Chronicle
              </span>
              <h3 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-[1.05]">
                From Hendersonville to the Sovereign Stadiums
              </h3>
              <p className="text-slate-300/90 text-sm sm:text-base leading-relaxed font-light max-w-2xl">
                Walk through an interactive, scroll-choreographed timeline spanning all twelve studio eras—pairing rare tour photography, historic milestones, direct soundtrack playback, and landmark speeches.
              </p>
              <div className="pt-2 flex flex-wrap gap-4">
                <Link
                  to="/journey"
                  className="px-7 py-3.5 rounded-full bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.18em] hover:bg-[#e6dec8] transition-all flex items-center gap-2.5 shadow-xl"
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
              <div className="p-6 sm:p-8 rounded-2xl bg-black/40 border border-white/[0.08] backdrop-blur-xl space-y-4">
                <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#e6dec8]">
                  {ICONIC_SPEECHES[0].badge} &bull; {ICONIC_SPEECHES[0].year}
                </div>
                <blockquote className="font-serif italic text-lg sm:text-xl text-white leading-relaxed">
                  &ldquo;{ICONIC_SPEECHES[0].quote}&rdquo;
                </blockquote>
                <div className="text-xs text-slate-400 font-medium">
                  &mdash; {ICONIC_SPEECHES[0].title}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SPOKEN WORD & QUOTES VAULT */}
      <section className="container mx-auto px-4 sm:px-6 lg:px-12 py-20 sm:py-28">
        <QuotesVault title="Her Words &amp; Landmark Speeches" />
      </section>
    </div>
  );
};

export default Home;
