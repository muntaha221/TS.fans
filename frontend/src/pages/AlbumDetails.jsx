import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api';
import SongItem from '../components/SongItem';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const AlbumDetails = () => {
  const { id } = useParams();
  const [albumData, setAlbumData] = useState(null);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef(null);

  useEffect(() => {
    const fetchAlbum = async () => {
      try {
        const res = await api.get(`/albums/${id}`);
        setAlbumData(res.data);
      } catch (error) {
        console.error('Error fetching album data', error);
      } finally {
        setLoading(false);
      }
    };
    fetchAlbum();
  }, [id]);

  useGSAP(() => {
    if (!loading && albumData) {
      gsap.from('.album-hero-content > *', {
        opacity: 0,
        y: 22,
        stagger: 0.08,
        duration: 0.65,
        ease: 'power3.out',
        clearProps: 'transform',
      });
      gsap.from('.tracklist-item', {
        opacity: 0,
        x: -16,
        stagger: 0.03,
        duration: 0.45,
        ease: 'power2.out',
        clearProps: 'transform',
      });
    }
  }, { scope: containerRef, dependencies: [loading, albumData] });

  const handleLikeUpdate = (songId, likes) => {
    setAlbumData((prev) => ({
      ...prev,
      songs: (prev.songs || []).map((song) =>
        song._id === songId ? { ...song, likes } : song
      ),
    }));
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-[#040406]">
        <div className="w-10 h-10 border-2 border-white/10 border-t-[#e6dec8] rounded-full animate-spin" />
      </div>
    );
  }

  const album = albumData?.album || (albumData?.title ? albumData : null);
  const songs = albumData?.songs || album?.songs || [];
  const safeSongs = Array.isArray(songs) ? songs : [];

  if (!album) {
    return (
      <div className="text-center py-20 text-xl font-bold bg-[#040406] text-white min-h-screen flex flex-col items-center justify-center gap-4">
        <span>Era not found in the Anthology</span>
        <Link to="/albums" className="px-6 py-2.5 rounded-full bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.16em]">
          Browse All Eras
        </Link>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="min-h-screen pb-24">
      <div className="fixed inset-0 pointer-events-none opacity-20">
        <img
          src={album.coverImage}
          className="w-full h-full object-cover blur-[140px] scale-150"
          alt=""
        />
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-12 relative z-10 pt-8 sm:pt-12">
        <div className="mb-8 sm:mb-12 flex items-center justify-between gap-4">
          <Link to="/albums" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full water-surface-clear hover:border-white/25 transition-all font-semibold text-slate-300 hover:text-white text-xs uppercase tracking-[0.18em]">
            &larr; Back to Discography
          </Link>
          <Link to="/journey" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full water-surface-clear hover:border-white/25 transition-all font-semibold text-[#e6dec8] hover:text-white text-xs uppercase tracking-[0.18em]">
            Her Journey &rarr;
          </Link>
        </div>

        <div className="flex flex-col lg:flex-row gap-10 sm:gap-16">
          <div className="w-full lg:w-[350px] flex-shrink-0 album-hero-content">
            <div className="lg:sticky lg:top-28">
              <div className="relative group">
                <img
                  src={album.coverImage || '/hero.jpg'}
                  alt={album.title}
                  onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                  className="w-full rounded-3xl shadow-2xl aspect-square object-cover relative z-10 border border-white/[0.12]"
                />
              </div>

              <div className="mt-8 space-y-4">
                <div className="p-6 rounded-2xl water-surface">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-400 font-semibold uppercase tracking-[0.2em] text-[10px]">Released</span>
                    <span className="text-white font-mono font-bold text-sm">{new Date(album.releaseDate).getFullYear()}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-semibold uppercase tracking-[0.2em] text-[10px]">Tracks</span>
                    <span className="text-white font-mono font-bold text-sm">{safeSongs.length}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-grow album-hero-content">
            <h1 className="text-4xl sm:text-6xl md:text-7xl font-black text-white tracking-tight mb-6 sm:mb-8 leading-[0.96]">
              {album.title}
            </h1>

            <div className="water-surface border-l-2 border-[#e6dec8] p-6 sm:p-8 rounded-r-2xl mb-12">
              <p className="text-base sm:text-xl text-slate-300 leading-relaxed font-serif italic">
                {album.description}
              </p>
            </div>

            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between mb-2 px-1">
                <h3 className="text-xl sm:text-3xl font-bold text-white tracking-tight">The Tracklist</h3>
                <span className="text-[#e6dec8] font-semibold text-[10px] uppercase tracking-[0.22em] water-surface-clear px-3.5 py-1 rounded-full">
                  Original Records
                </span>
              </div>

              {safeSongs.length === 0 ? (
                <div className="p-14 text-center water-surface rounded-3xl">
                  <p className="text-slate-400 font-serif italic">This era&apos;s records are being cataloged...</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {safeSongs.map((song, index) => (
                    <div key={song._id} className="tracklist-item">
                      <SongItem
                        song={song}
                        index={index}
                        onLikeUpdate={handleLikeUpdate}
                        albumCover={album.coverImage}
                        albumTitle={album.title}
                        playlist={safeSongs}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AlbumDetails;
