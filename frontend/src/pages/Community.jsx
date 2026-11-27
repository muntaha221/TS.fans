import React, { useState, useEffect, useRef } from 'react';
import api from '../api';
import toast from 'react-hot-toast';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

const Community = () => {
  const [fans, setFans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({ nickname: '', favoriteEra: '', message: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const containerRef = useRef(null);

  const eras = [
    'Taylor Swift (Debut)', 'Fearless', 'Speak Now', 'Red', '1989',
    'reputation', 'Lover', 'folklore', 'evermore', 'Midnights', 'The Tortured Poets Department', 'Life of a Showgirl'
  ];

  useEffect(() => {
    fetchFans();
  }, []);

  useGSAP(() => {
    gsap.from('.community-header > *', {
      opacity: 0,
      y: 26,
      stagger: 0.12,
      duration: 0.9,
      ease: 'power3.out',
    });

    if (!loading && fans.length > 0) {
      gsap.from('.community-card', {
        opacity: 0,
        y: 24,
        stagger: 0.08,
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    }
  }, { scope: containerRef, dependencies: [loading, fans.length] });

  const fetchFans = async () => {
    try {
      const res = await api.get('/fans');
      const data = Array.isArray(res.data) ? res.data : [];
      setFans(data);
    } catch (error) {
      console.error('Error fetching fans', error);
      setFans([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.nickname || !formData.favoriteEra || !formData.message) return;

    try {
      setIsSubmitting(true);
      const res = await api.post('/fans', formData);
      setFans([res.data, ...fans]);
      setFormData({ nickname: '', favoriteEra: '', message: '' });
      toast.success('Signature recorded in the Anthology');
    } catch (error) {
      toast.error('Could not sign the registry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div ref={containerRef} className="container mx-auto px-4 sm:px-6 lg:px-12 py-12 sm:py-20 min-h-screen">
      <div className="text-center mb-14 sm:mb-20 community-header">
        <div className="inline-block px-3.5 py-1 rounded-full water-surface-clear text-[#e6dec8] text-[10px] font-semibold uppercase tracking-[0.3em] mb-5">
          Global Registry
        </div>
        <h1 className="text-4xl sm:text-6xl md:text-8xl font-black text-white mb-5 tracking-tight leading-none">
          The Swiftie <span className="font-serif italic font-normal text-[#e6dec8]">Network</span>
        </h1>
        <p className="text-sm sm:text-lg text-slate-400 font-light max-w-2xl mx-auto leading-relaxed">
          Leave your signature in the archive, name your defining era, and connect with listeners worldwide.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 sm:gap-12">
        <div className="lg:col-span-1">
          <div className="water-surface water-caustic rounded-3xl p-6 sm:p-9 lg:sticky lg:top-28">
            <h2 className="text-2xl sm:text-3xl font-black text-white mb-6 tracking-tight">Sign the Registry</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-[0.2em] ml-1">Identity</label>
                <input
                  required
                  type="text"
                  maxLength="25"
                  placeholder="LavenderHaze99"
                  value={formData.nickname}
                  onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.09] text-white font-medium focus:border-[#e6dec8]/60 outline-none transition-colors text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-[0.2em] ml-1">Defining Era</label>
                <select
                  required
                  value={formData.favoriteEra}
                  onChange={(e) => setFormData({ ...formData, favoriteEra: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.09] text-white font-medium focus:border-[#e6dec8]/60 outline-none transition-colors appearance-none text-sm"
                >
                  <option value="" disabled className="bg-[#09090d]">Select an Era...</option>
                  {eras.map((era, i) => <option key={i} value={era} className="bg-[#09090d]">{era}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-[0.2em] ml-1">Personal Note</label>
                <textarea
                  required
                  maxLength="120"
                  placeholder="Long live all the magic we made..."
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.09] text-white font-medium min-h-[110px] focus:border-[#e6dec8]/60 outline-none transition-colors resize-none text-sm"
                />
                <div className="text-right text-[10px] text-slate-500 font-mono pr-1">{formData.message.length}/120</div>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-[#f5f2eb] text-black font-bold text-xs uppercase tracking-[0.18em] rounded-full hover:bg-[#e6dec8] transition-colors shadow-xl disabled:opacity-40"
              >
                {isSubmitting ? 'Recording...' : 'Sign Registry'}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((n) => <div key={n} className="h-44 water-surface rounded-2xl animate-pulse" />)}
            </div>
          ) : fans.length === 0 ? (
            <div className="text-center py-24 water-surface rounded-3xl flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-full water-surface-clear flex items-center justify-center mb-4 text-slate-400">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
                </svg>
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">A Blank Space</h3>
              <p className="text-slate-400 max-w-xs leading-relaxed text-sm font-light">
                No entries yet. Be the first to sign the registry.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 auto-rows-max">
              {fans.map((fan) => (
                <div
                  key={fan._id}
                  className="community-card p-6 sm:p-8 rounded-2xl water-surface water-caustic group transition-all duration-500 hover:-translate-y-1"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-lg sm:text-xl font-bold text-white mb-1.5 tracking-tight group-hover:text-[#e6dec8] transition-colors">
                        {fan.nickname}
                      </h3>
                      <span className="inline-block px-3 py-0.5 water-surface-clear rounded-full text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                        {fan.favoriteEra}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm sm:text-base font-serif italic leading-relaxed text-white/80">
                    &ldquo;{fan.message}&rdquo;
                  </p>
                  <div className="mt-6 pt-3 border-t border-white/[0.06] flex justify-end">
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date(fan.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Community;
