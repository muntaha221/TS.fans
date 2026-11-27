import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { SWIFT_QUOTES, ICONIC_SPEECHES } from '../data/journeyData';

const QuotesVault = ({ showSpeeches = true, title = "Her Words & Wisdom" }) => {
  const [activeTab, setActiveTab] = useState('all');
  const [selectedQuote, setSelectedQuote] = useState(null);
  const containerRef = useRef(null);
  const cardGridRef = useRef(null);

  const categories = ['all', 'Inspiration', 'Resilience', 'Empowerment', 'Passion', 'Wisdom', 'speeches'];

  const filteredQuotes = activeTab === 'all'
    ? SWIFT_QUOTES
    : activeTab === 'speeches'
    ? []
    : SWIFT_QUOTES.filter(q => q.category.toLowerCase() === activeTab.toLowerCase());

  useGSAP(() => {
    if (cardGridRef.current) {
      gsap.fromTo(".quote-card-item",
        { opacity: 0, y: 20, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.5, stagger: 0.06, ease: "power2.out" }
      );
    }
  }, [activeTab]);

  const copyToClipboard = (text, author = "Taylor Swift") => {
    const fullText = `"${text}" — ${author}`;
    navigator.clipboard.writeText(fullText);
    toast.success("Quote copied to clipboard! ✨", {
      icon: '💜',
      style: {
        background: '#0d0d14',
        color: '#fff',
        border: '1px solid rgba(168, 85, 247, 0.4)'
      }
    });
  };

  const pickRandomQuote = () => {
    const random = SWIFT_QUOTES[Math.floor(Math.random() * SWIFT_QUOTES.length)];
    setSelectedQuote(random);
    gsap.fromTo(".featured-random-card",
      { scale: 0.95, opacity: 0.6 },
      { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(1.8)" }
    );
  };

  return (
    <div ref={containerRef} className="w-full my-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-bold uppercase tracking-wider mb-3">
            <span>✨</span>
            <span>The Manuscript of Quotes</span>
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight">
            {title}
          </h2>
          <p className="text-slate-400 text-sm sm:text-base mt-2 max-w-xl">
            Words that healed broken hearts, defined generational courage, and inspired millions worldwide.
          </p>
        </div>

        {/* Random Inspiration Button */}
        <button
          onClick={pickRandomQuote}
          className="px-5 py-2.5 rounded-full bg-gradient-to-r from-violet-600/30 to-blue-600/30 hover:from-violet-600 hover:to-blue-600 border border-violet-500/30 text-white font-bold text-xs sm:text-sm transition-all duration-300 hover:scale-105 active:scale-95 flex items-center gap-2 shadow-lg w-fit"
        >
          <span>🎲</span>
          <span>Inspire Me</span>
        </button>
      </div>

      {/* Featured Random Quote if triggered */}
      {selectedQuote && (
        <div className="featured-random-card mb-8 p-6 sm:p-8 rounded-3xl glass-water border-violet-500/30 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-violet-600/10 blur-[80px] rounded-full pointer-events-none"></div>
          <div className="flex items-center justify-between text-xs text-violet-300 font-bold uppercase tracking-widest mb-3">
            <span>Featured Wisdom • {selectedQuote.era} ({selectedQuote.year})</span>
            <button 
              onClick={() => setSelectedQuote(null)}
              className="text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <p className="text-lg sm:text-2xl font-serif italic text-white leading-relaxed">
            "{selectedQuote.text}"
          </p>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs text-slate-400 font-mono">Category: {selectedQuote.category}</span>
            <button
              onClick={() => copyToClipboard(selectedQuote.text)}
              className="text-xs font-bold text-violet-300 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <span>Copy</span>
              <span>📋</span>
            </button>
          </div>
        </div>
      )}

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 hide-scrollbar">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveTab(cat)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold capitalize transition-all whitespace-nowrap border ${
              activeTab === cat
                ? 'bg-violet-600 text-white border-violet-500 shadow-[0_0_20px_rgba(124,58,237,0.3)] scale-105'
                : 'bg-white/[0.03] text-slate-400 border-white/[0.06] hover:bg-white/10 hover:text-white'
            }`}
          >
            {cat === 'speeches' ? '🎤 Historic Speeches' : cat}
          </button>
        ))}
      </div>

      {/* Speeches View */}
      {activeTab === 'speeches' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ICONIC_SPEECHES.map(sp => (
            <div 
              key={sp.id}
              className="p-6 sm:p-8 rounded-3xl glass-water border-white/10 hover:border-violet-500/40 transition-all duration-500 group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] sm:text-xs font-black uppercase tracking-wider">
                    {sp.badge} • {sp.year}
                  </span>
                  <button
                    onClick={() => copyToClipboard(sp.quote, `${sp.title} (${sp.year})`)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-all text-xs"
                    title="Copy speech quote"
                  >
                    📋
                  </button>
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-white group-hover:text-violet-300 transition-colors mb-1">
                  {sp.title}
                </h3>
                <p className="text-xs text-slate-500 font-medium mb-4">{sp.event}</p>

                <blockquote className="border-l-2 border-violet-500 pl-4 py-1 my-3 text-base sm:text-lg font-serif italic text-slate-200">
                  "{sp.quote}"
                </blockquote>

                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-light mt-3">
                  {sp.excerpt}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Regular Quotes Grid */
        <div ref={cardGridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredQuotes.map((q, idx) => (
            <div
              key={idx}
              className="quote-card-item p-5 rounded-2xl glass-water border-white/[0.06] hover:border-violet-500/30 transition-all duration-300 flex flex-col justify-between group hover:-translate-y-1"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-3 font-semibold">
                  <span className="text-violet-400/90">{q.era}</span>
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.04] text-[10px] text-slate-400">{q.category}</span>
                </div>
                <p className="text-sm font-serif italic text-slate-200 leading-relaxed">
                  "{q.text}"
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-white/[0.05] flex items-center justify-between text-xs">
                <span className="text-[10px] text-slate-500">{q.year}</span>
                <button
                  onClick={() => copyToClipboard(q.text, `Taylor Swift, ${q.era}`)}
                  className="opacity-60 group-hover:opacity-100 text-slate-400 hover:text-violet-300 transition-opacity flex items-center gap-1 text-[11px]"
                >
                  <span>Copy</span>
                  <span>📋</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuotesVault;
