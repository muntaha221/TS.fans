import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { usePlayer } from '../context/PlayerContext';
import { fetchLiveLyrics } from '../services/lyricsService';

const SongDetails = () => {
  const { id } = useParams();
  const { playSong, toggleLyrics } = usePlayer();
  const [song, setSong] = useState(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [username, setUsername] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const fetchSong = async () => {
      try {
        const res = await api.get(`/songs/${id}`);
        const songData = res.data;
        if (songData) {
          if (!songData.lyrics || songData.lyrics.length < 30) {
            const live = await fetchLiveLyrics(songData.title);
            if (live) songData.lyrics = live;
          }
          setSong(songData);
        }
      } catch (error) {
        console.error('Error fetching song', error);
      } finally {
        setLoading(false);
      }
    };
    fetchSong();
  }, [id]);

  useGSAP(() => {
    if (!loading && song) {
      gsap.from('.song-header > *', {
        opacity: 0,
        y: 24,
        stagger: 0.1,
        duration: 0.8,
        ease: 'power3.out',
      });
    }
  }, { scope: containerRef, dependencies: [loading, song] });

  const handleLike = async () => {
    try {
      const res = await api.post(`/songs/${id}/like`);
      setSong({ ...song, likes: res.data });
      toast.success('Record added to favorites');
    } catch (error) {
      toast.error('Failed to like song');
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    try {
      setIsSubmitting(true);
      const res = await api.post(`/songs/${id}/comment`, {
        text: commentText,
        username: username.trim() || 'Anonymous Swiftie',
      });
      setSong({ ...song, comments: res.data });
      setCommentText('');
      toast.success('Note recorded in the manuscript');
    } catch (error) {
      toast.error('Failed to add comment');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-[#040406]">
        <div className="w-10 h-10 border-2 border-white/10 border-t-[#e6dec8] rounded-full animate-spin" />
      </div>
    );
  }

  if (!song) {
    return (
      <div className="text-center py-20 text-xl font-bold bg-[#040406] text-white min-h-screen flex items-center justify-center">
        Record not found
      </div>
    );
  }

  const coverImage = song.albumId?.coverImage || '/hero.jpg';
  const safeComments = Array.isArray(song.comments) ? song.comments : [];

  return (
    <div ref={containerRef} className="min-h-screen pb-24 sm:pb-32">
      <div className="container mx-auto px-4 sm:px-6 lg:px-12 pt-8 sm:pt-12">
        <div className="mb-8 sm:mb-12">
          <Link
            to={song.albumId ? `/albums/${song.albumId._id}` : '/albums'}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full water-surface-clear hover:border-white/25 transition-all font-semibold text-slate-300 hover:text-white text-xs uppercase tracking-[0.18em]"
          >
            <span>&larr; Back to {song.albumId ? song.albumId.title : 'Discography'}</span>
          </Link>
        </div>

        {/* Song Hero */}
        <div className="flex flex-col sm:flex-row gap-8 sm:gap-12 items-center sm:items-start mb-14 sm:mb-20 song-header">
          <div className="w-44 h-44 sm:w-64 sm:h-64 md:w-72 md:h-72 rounded-3xl overflow-hidden shadow-2xl border border-white/[0.12] relative flex-shrink-0">
            <img
              src={coverImage}
              alt={song.albumId?.title}
              onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#040406]/60 to-transparent" />
          </div>

          <div className="flex-grow text-center sm:text-left">
            <div className="inline-block px-3.5 py-1 rounded-full water-surface-clear text-[#e6dec8] text-[10px] font-semibold tracking-[0.24em] uppercase mb-4">
              Single Record
            </div>
            <h1 className="text-4xl sm:text-6xl md:text-7xl font-black text-white tracking-tight mb-6 leading-[0.96]">
              {song.title}
            </h1>
            <div className="flex flex-wrap justify-center sm:justify-start items-center gap-3">
              <div className="flex items-center gap-2.5 water-surface-clear px-4 py-2.5 rounded-full">
                <span className="text-slate-400 font-semibold uppercase tracking-[0.2em] text-[10px]">Length</span>
                <span className="text-white font-mono font-bold text-xs">{song.duration}</span>
              </div>

              <button
                onClick={() => playSong({ ...song, albumCover: song.albumId?.coverImage, albumTitle: song.albumId?.title })}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#f5f2eb] text-black hover:bg-[#e6dec8] transition-all font-bold shadow-xl text-xs uppercase tracking-[0.16em]"
              >
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                </svg>
                <span>Play</span>
              </button>

              <button
                onClick={() => {
                  playSong({ ...song, albumCover: song.albumId?.coverImage, albumTitle: song.albumId?.title });
                  toggleLyrics(true);
                }}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full water-surface-clear text-white font-semibold hover:border-white/30 transition-all text-xs uppercase tracking-[0.16em]"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h4m5-10V7a2 2 0 00-2-2H6a2 2 0 00-2 2v12l3.5-2 3.5 2 3.5-2 3.5 2V6z" />
                </svg>
                <span>Lyrics Studio</span>
              </button>

              <button
                onClick={handleLike}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full water-surface-clear hover:border-white/30 transition-all text-white font-mono font-bold text-xs"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-[#e6dec8]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                </svg>
                <span>{song.likes || 0}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 sm:gap-12">
          {/* Lyrics & Comments */}
          <div className="lg:col-span-2 space-y-12">
            {/* Lyric Manuscript */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-[#e6dec8]" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h4m5-10V7a2 2 0 00-2-2H6a2 2 0 00-2 2v12l3.5-2 3.5 2 3.5-2 3.5 2V6z" />
                  </svg>
                  <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">The Manuscript</h2>
                </div>
                <button
                  onClick={() => {
                    playSong({ ...song, albumCover: song.albumId?.coverImage, albumTitle: song.albumId?.title });
                    toggleLyrics(true);
                  }}
                  className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e6dec8] hover:text-white transition-colors"
                >
                  Open Studio &rarr;
                </button>
              </div>

              <div className="water-surface rounded-3xl p-6 sm:p-10">
                {song.lyrics ? (
                  <div className="space-y-6">
                    {song.lyrics.split('\n\n').map((stanza, sIdx) => (
                      <div key={sIdx} className="space-y-1.5 p-4 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                        {stanza.split('\n').map((line, lIdx) => (
                          <p
                            key={lIdx}
                            className={`text-sm sm:text-base leading-relaxed ${
                              line.startsWith('[')
                                ? 'text-[#e6dec8] font-semibold text-xs uppercase tracking-[0.22em] mb-2'
                                : 'text-slate-200 font-light'
                            }`}
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-slate-400 font-serif italic">
                    Manuscript is loading from the archive...
                  </div>
                )}
              </div>
            </div>

            {/* Fan Notes */}
            <div className="space-y-6">
              <h2 className="text-2xl sm:text-4xl font-black text-white px-1 tracking-tight">Listener Notes</h2>

              <div className="water-surface rounded-3xl p-5 sm:p-8">
                <form onSubmit={handleCommentSubmit} className="mb-10">
                  <div className="flex flex-col gap-4">
                    <input
                      type="text"
                      placeholder="Your name or handle"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={isSubmitting}
                      className="bg-white/[0.03] border border-white/[0.08] text-white rounded-xl px-4 py-3 focus:border-[#e6dec8]/60 outline-none transition-colors font-medium text-sm"
                    />
                    <div className="relative">
                      <textarea
                        placeholder="Share a reflection on this song..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        disabled={isSubmitting}
                        rows="4"
                        className="w-full bg-white/[0.03] border border-white/[0.08] text-white rounded-xl px-4 py-3 focus:border-[#e6dec8]/60 outline-none transition-colors font-medium resize-none text-sm"
                      />
                      <button
                        type="submit"
                        disabled={isSubmitting || !commentText.trim()}
                        className="absolute bottom-3 right-3 bg-[#f5f2eb] text-black px-6 py-2 rounded-full font-bold hover:bg-[#e6dec8] transition-colors disabled:opacity-30 text-xs uppercase tracking-[0.16em]"
                      >
                        Post
                      </button>
                    </div>
                  </div>
                </form>

                <div className="space-y-4">
                  {safeComments.length === 0 ? (
                    <div className="text-center py-14 bg-white/[0.02] rounded-2xl border border-dashed border-white/[0.08]">
                      <p className="text-slate-400 font-light max-w-xs mx-auto leading-relaxed text-sm">
                        No notes recorded yet. Add your perspective above.
                      </p>
                    </div>
                  ) : (
                    safeComments.slice().reverse().map((comment, i) => (
                      <div key={i} className="flex gap-4 sm:gap-5 p-5 sm:p-6 rounded-2xl bg-white/[0.025] border border-white/[0.06] hover:border-white/[0.12] transition-all">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl water-surface-clear flex items-center justify-center flex-shrink-0 text-[#e6dec8] font-bold text-lg">
                          {comment.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-sm sm:text-base text-white">
                              {comment.username}
                            </span>
                            <div className="w-1 h-1 rounded-full bg-slate-600" />
                            <span className="text-[10px] font-mono text-slate-500">
                              {new Date(comment.timestamp).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-slate-300 text-sm sm:text-base leading-relaxed font-light">{comment.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <h3 className="text-xl sm:text-2xl font-bold text-white px-1 tracking-tight">Record Archives</h3>
            <div className="water-surface rounded-3xl p-6 space-y-6">
              <div>
                <span className="block text-slate-400 font-semibold uppercase tracking-[0.22em] text-[10px] mb-3">Associated Era</span>
                <Link to={`/albums/${song.albumId?._id}`} className="group flex items-center gap-4 p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] transition-all border border-white/[0.07]">
                  <img
                    src={song.albumId?.coverImage || '/hero.jpg'}
                    onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                    className="w-12 h-12 rounded-lg object-cover"
                    alt=""
                  />
                  <span className="font-bold text-white group-hover:text-[#e6dec8] transition-colors text-sm sm:text-base">{song.albumId?.title}</span>
                </Link>
              </div>

              <div className="pt-6 border-t border-white/[0.07]">
                <span className="block text-slate-400 font-semibold uppercase tracking-[0.22em] text-[10px] mb-3">Classification</span>
                <div className="flex flex-wrap gap-2">
                  {['Master Archive', 'Original Lyric', 'High Fidelity'].map((tag) => (
                    <span key={tag} className="px-3 py-1 rounded-full water-surface-clear text-slate-300 text-[10px] font-semibold uppercase tracking-[0.14em]">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SongDetails;
