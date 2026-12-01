import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { SWIFT_QUOTES, ICONIC_SPEECHES } from '../data/journeyData';

gsap.registerPlugin(ScrollTrigger);

const QuotesVault = ({ title = "Spoken Words & Literary Archive" }) => {
  const [activeTab, setActiveTab] = useState('all');
  const [selectedQuote, setSelectedQuote] = useState(SWIFT_QUOTES[0]);
  const [copiedId, setCopiedId] = useState(null);
  const containerRef = useRef(null);
  const cardGridRef = useRef(null);
  const dispatchRef = useRef(null);

  const categories = ['all', 'Lyrics', 'Inspiration', 'Resilience', 'Empowerment', 'Passion', 'Wisdom', 'Kindness', 'speeches'];

  const filteredQuotes =
    activeTab === 'all'
      ? SWIFT_QUOTES
      : activeTab === 'speeches'
      ? []
      : SWIFT_QUOTES.filter((q) => q.category.toLowerCase() === activeTab.toLowerCase());

  useGSAP(() => {
    if (cardGridRef.current) {
      gsap.fromTo(
        '.quote-card-item',
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.05,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }
  }, { scope: containerRef, dependencies: [activeTab] });

  const copyToClipboard = (text, author = 'Taylor Swift', id = 'dispatch') => {
    const fullText = `"${text}" — ${author}`;
    navigator.clipboard.writeText(fullText);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
    toast.success('Excerpt copied to clipboard', {
      style: {
        background: 'rgba(10, 10, 16, 0.92)',
        color: '#f8fafc',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        backdropFilter: 'blur(16px)',
        fontSize: '13px',
      },
    });
  };

  const pickRandomQuote = () => {
    const pool = SWIFT_QUOTES.filter((q) => q.text !== selectedQuote?.text);
    const next = pool[Math.floor(Math.random() * pool.length)] || SWIFT_QUOTES[0];
    setSelectedQuote(next);
    if (dispatchRef.current) {
      gsap.fromTo(
        dispatchRef.current,
        { opacity: 0.35, y: 10 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }
      );
    }
  };

  return (
    <div ref={containerRef} className="w-full">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-6">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <span className="w-8 h-[1px] bg-[#e6dec8]/60" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#e6dec8]/90">
              Literary Archive &amp; Addresses
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            {title}
          </h2>
          <p className="text-slate-400 text-sm sm:text-base mt-3 max-w-xl font-light leading-relaxed">
            Commencement addresses, Grammy reflections, and enduring lines on artistry, ownership, and courage.
          </p>
        </div>

        <button
          onClick={pickRandomQuote}
          className="water-surface-clear water-caustic px-5 py-2.5 rounded-full text-xs font-semibold uppercase tracking-widest text-white hover:border-white/30 transition-all flex items-center gap-2.5 w-fit"
        >
          <svg className="w-3.5 h-3.5 text-[#e6dec8]" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>Cycle Curated Quote</span>
        </button>
      </div>

      {/* Featured Editorial Dispatch Spotlight */}
      {selectedQuote && activeTab !== 'speeches' && (
        <div
          ref={dispatchRef}
          className="mb-10 p-6 sm:p-10 rounded-3xl water-surface water-caustic relative overflow-hidden"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-4 max-w-3xl">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                <span className="text-[#e6dec8]">Selected Excerpt</span>
                <span className="w-1 h-1 rounded-full bg-white/30" />
                <span>{selectedQuote.era}</span>
                <span className="w-1 h-1 rounded-full bg-white/30" />
                <span>{selectedQuote.year}</span>
              </div>
              <blockquote className="text-xl sm:text-3xl font-serif italic text-white leading-snug">
                &ldquo;{selectedQuote.text}&rdquo;
              </blockquote>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0">
              <button
                onClick={() => copyToClipboard(selectedQuote.text, `Taylor Swift, ${selectedQuote.era}`, 'dispatch')}
                className="px-5 py-2.5 rounded-full bg-white text-black font-bold text-xs tracking-wider uppercase hover:bg-[#e6dec8] transition-colors flex items-center gap-2"
              >
                {copiedId === 'dispatch' ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                    </svg>
                    <span>Copy Excerpt</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 hide-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveTab(cat)}
            className={`px-4 py-2 rounded-full text-xs font-semibold tracking-wide capitalize transition-all whitespace-nowrap border ${
              activeTab === cat
                ? 'bg-white text-black border-white shadow-lg'
                : 'bg-white/[0.03] text-slate-400 border-white/[0.08] hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {cat === 'speeches' ? 'Historic Speeches' : cat === 'all' ? 'All Entries' : cat}
          </button>
        ))}
      </div>

      {/* Speeches View */}
      {activeTab === 'speeches' ? (
        <div ref={cardGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ICONIC_SPEECHES.map((sp) => (
            <article
              key={sp.id}
              className="quote-card-item rounded-3xl water-surface water-caustic overflow-hidden group flex flex-col justify-between"
            >
              <div className="relative h-48 overflow-hidden border-b border-white/[0.06]">
                <img
                  src={sp.image}
                  alt={sp.title}
                  loading="lazy"
                  onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
                  className="w-full h-full object-cover opacity-75 group-hover:scale-105 group-hover:opacity-90 transition-all duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06060a] via-[#06060a]/40 to-transparent" />
                <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full water-surface-clear text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e6dec8]">
                    {sp.badge} &bull; {sp.year}
                  </span>
                  <button
                    onClick={() => copyToClipboard(sp.quote, `${sp.title} (${sp.year})`, sp.id)}
                    className="p-2 rounded-full water-surface-clear text-slate-200 hover:text-white transition-colors"
                    title="Copy speech excerpt"
                  >
                    {copiedId === sp.id ? (
                      <svg className="w-3.5 h-3.5 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-6 sm:p-8 flex-grow flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight mb-1">
                    {sp.title}
                  </h3>
                  <p className="text-xs text-slate-400 font-medium tracking-wide">{sp.event}</p>

                  <blockquote className="border-l border-[#e6dec8]/50 pl-4 py-1 my-4 text-base sm:text-lg font-serif italic text-white/95 leading-relaxed">
                    &ldquo;{sp.quote}&rdquo;
                  </blockquote>

                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed font-light">
                    {sp.excerpt}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* Literary Quotes Grid */
        <div ref={cardGridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {filteredQuotes.map((q, idx) => {
            const qId = `quote-${idx}`;
            return (
              <div
                key={qId}
                className="quote-card-item p-6 rounded-2xl water-surface water-caustic flex flex-col justify-between group hover:-translate-y-1 transition-transform duration-500"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.2em] mb-4">
                    <span className="text-[#e6dec8]">{q.era}</span>
                    <span className="text-slate-500">{q.category}</span>
                  </div>
                  <p className="text-sm sm:text-[15px] font-serif italic text-slate-100 leading-relaxed">
                    &ldquo;{q.text}&rdquo;
                  </p>
                </div>

                <div className="mt-6 pt-3 border-t border-white/[0.06] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-500">{q.year}</span>
                  <button
                    onClick={() => copyToClipboard(q.text, `Taylor Swift, ${q.era}`, qId)}
                    className="text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 text-[11px] font-medium"
                  >
                    {copiedId === qId ? (
                      <>
                        <svg className="w-3.5 h-3.5 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                          <rect x="9" y="9" width="13" height="13" rx="2" />
                          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                        </svg>
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default QuotesVault;
