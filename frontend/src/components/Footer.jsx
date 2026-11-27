import React from 'react';
import { Link } from 'react-router-dom';
import Logo from './Logo';

const Footer = () => {
  return (
    <footer className="bg-[#040406] border-t border-white/[0.07] mt-16 relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-96 h-32 bg-[#9b87f5]/5 blur-[90px] pointer-events-none rounded-full" />
      <div className="absolute top-0 right-1/4 w-96 h-32 bg-[#7dd3fc]/5 blur-[90px] pointer-events-none rounded-full" />

      <div className="container mx-auto px-4 sm:px-6 lg:px-12 py-14 md:py-16 relative z-10">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            <Logo size="lg" linkTo="/" />
            <p className="text-slate-500 mt-4 text-xs sm:text-sm max-w-sm leading-relaxed font-light">
              An editorial sanctuary celebrating Taylor Swift&apos;s twelve studio eras, live performances, spoken addresses, and complete lyric anthology.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-6 sm:gap-8 text-xs uppercase tracking-[0.18em] font-semibold">
            <Link to="/" className="text-slate-400 hover:text-white transition-colors">Home</Link>
            <Link to="/journey" className="text-[#e6dec8] hover:text-white transition-colors">Her Journey</Link>
            <Link to="/albums" className="text-slate-400 hover:text-white transition-colors">Discography</Link>
            <Link to="/about" className="text-slate-400 hover:text-white transition-colors">Biography</Link>
            <Link to="/community" className="text-slate-400 hover:text-white transition-colors">Registry</Link>
          </div>
        </div>

        <div className="mt-12 border-t border-white/[0.06] pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-slate-500 tracking-wide">
          <p>
            &copy; {new Date().getFullYear()} SWIFtAY &mdash; The Eras Archive. Independent Fan Anthology.
          </p>
          <p className="font-serif italic text-slate-400">
            Long Live All The Magic We Made
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
