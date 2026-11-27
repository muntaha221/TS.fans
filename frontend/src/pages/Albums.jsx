import React, { useState, useEffect, useRef } from 'react';
import api from '../api';
import AlbumCard from '../components/AlbumCard';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const Albums = () => {
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef(null);

  useEffect(() => {
    const fetchAlbums = async () => {
      try {
        const res = await api.get('/albums');
        const data = Array.isArray(res.data) ? res.data : [];
        setAlbums(data);
      } catch (error) {
        console.error('Error fetching albums', error);
        setAlbums([]);
      } finally {
        setLoading(false);
      }
    };
    fetchAlbums();
  }, []);

  useGSAP(() => {
    gsap.from('.albums-hero-line', {
      yPercent: 110,
      opacity: 0,
      duration: 1.1,
      stagger: 0.12,
      ease: 'expo.out',
    });

    if (!loading && albums.length > 0) {
      gsap.from('.album-wrapper', {
        opacity: 0,
        y: 36,
        stagger: 0.06,
        duration: 0.75,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    }
  }, { scope: containerRef, dependencies: [loading, albums] });

  return (
    <div ref={containerRef} className="container mx-auto px-4 sm:px-6 lg:px-12 py-10 sm:py-16 min-h-screen">
      <div className="mb-14 sm:mb-20 text-center relative py-14 sm:py-20 px-6 rounded-3xl sm:rounded-[2.75rem] overflow-hidden water-surface water-caustic">
        <div className="absolute -top-24 -left-24 w-80 h-80 bg-[#9b87f5]/10 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-[#7dd3fc]/8 blur-[120px] rounded-full pointer-events-none" />

        <div className="relative z-10">
          <div className="overflow-hidden mb-3">
            <span className="albums-hero-line block text-[11px] font-semibold uppercase tracking-[0.32em] text-[#e6dec8]">
              Complete Recorded Catalog
            </span>
          </div>
          <div className="overflow-hidden mb-4">
            <h1 className="albums-hero-line text-4xl sm:text-6xl md:text-8xl font-black tracking-tight text-white">
              The <span className="font-serif italic font-normal text-[#e6dec8]">Anthology</span>
            </h1>
          </div>
          <div className="overflow-hidden">
            <p className="albums-hero-line text-sm sm:text-lg text-slate-400 max-w-2xl mx-auto font-light leading-relaxed">
              Every chapter, every re-recording, every vault manuscript. Stream previews and read synced lyrics across all twelve eras.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-8">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="water-surface rounded-2xl aspect-[3/4] animate-pulse" />
          ))}
        </div>
      ) : albums.length === 0 ? (
        <div className="text-center py-24 water-surface rounded-3xl">
          <h3 className="text-2xl font-bold text-white mb-2">The Vault is Unavailable</h3>
          <p className="text-slate-400 max-w-md mx-auto text-sm">Albums could not be retrieved right now. Please refresh shortly.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-8">
          {albums.map((album) => (
            <div key={album._id} className="album-wrapper">
              <AlbumCard album={album} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Albums;
