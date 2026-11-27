import React from 'react';
import { Link } from 'react-router-dom';
import Logo from './Logo';

const Footer = () => {
  return (
    <footer className="bg-[#060608] border-t border-white/[0.06] mt-20 relative overflow-hidden">
      {/* Subtle ambient glow in footer */}
      <div className="absolute top-0 left-1/4 w-96 h-32 bg-violet-600/5 blur-[80px] pointer-events-none rounded-full"></div>
      <div className="absolute top-0 right-1/4 w-96 h-32 bg-blue-600/5 blur-[80px] pointer-events-none rounded-full"></div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-12 py-12 md:py-16 relative z-10">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            <Logo size="lg" linkTo="/" />
            <p className="text-slate-500 mt-3 text-sm max-w-sm leading-relaxed">
              The premier interactive sanctuary celebrating Taylor Swift's twelve iconic musical eras, historic lyrics, and timeless legacy.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-6 sm:gap-8">
            <Link to="/" className="text-slate-400 hover:text-white transition-colors text-sm font-bold">Home</Link>
            <Link to="/journey" className="text-violet-400 hover:text-violet-300 transition-colors text-sm font-bold flex items-center gap-1">
              <span>Her Journey</span>
              <span className="text-[10px]">✨</span>
            </Link>
            <Link to="/albums" className="text-slate-400 hover:text-white transition-colors text-sm font-bold">Discography</Link>
            <Link to="/about" className="text-slate-400 hover:text-white transition-colors text-sm font-bold">About</Link>
            <Link to="/community" className="text-slate-400 hover:text-white transition-colors text-sm font-bold">Community</Link>
          </div>
        </div>

        <div className="mt-12 border-t border-white/[0.05] pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-600">
          <p>
            &copy; {new Date().getFullYear()} SWIFtAY — Dedicated with endless admiration to Taylor Swift &amp; Swifties worldwide.
          </p>
          <div className="flex items-center gap-2 text-violet-400/80">
            <span>Long Live All The Magic We Made</span>
            <span>💜</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
