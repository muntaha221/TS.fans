import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  const isActive = (path) => location.pathname === path;

  const navLinks = [
    { to: '/journey', label: 'Her Journey', badge: 'New' },
    { to: '/albums', label: 'Discography' },
    { to: '/about', label: 'About' },
    { to: '/community', label: 'Community' },
  ];

  return (
    <nav className="glass-nav transition-all duration-500">
      <div className="container mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex justify-between items-center h-16 sm:h-20">
          <Logo size="md" linkTo="/" />

          <div className="hidden md:flex items-center space-x-8">
            {navLinks.map(link => (
              <Link
                key={link.to}
                to={link.to}
                className={`relative font-bold text-sm transition-all hover:-translate-y-0.5 flex items-center gap-1.5 ${
                  isActive(link.to) 
                    ? 'text-violet-400' 
                    : 'text-slate-400 hover:text-violet-300'
                }`}
              >
                <span>{link.label}</span>
                {link.badge && (
                  <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-full bg-violet-600/30 text-violet-300 border border-violet-500/30 animate-pulse">
                    {link.badge}
                  </span>
                )}
                {isActive(link.to) && (
                  <span className="absolute -bottom-1.5 left-0 right-0 h-[2px] bg-gradient-to-r from-violet-500 to-blue-500 rounded-full"></span>
                )}
              </Link>
            ))}
          </div>

          <div className="md:hidden flex items-center">
            <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="text-white focus:outline-none p-2 bg-white/5 rounded-xl border border-white/[0.06]">
              <span className="text-xl">{isMenuOpen ? '✕' : '☰'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="md:hidden bg-[#0a0a0a]/98 backdrop-blur-2xl border-b border-white/[0.04] shadow-2xl">
          <div className="px-4 pt-2 pb-6 space-y-2">
            {navLinks.map(link => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setIsMenuOpen(false)}
                className={`flex items-center justify-between px-4 py-3 rounded-xl text-base font-bold transition-all ${
                  isActive(link.to)
                    ? 'bg-violet-600/20 text-violet-400 border border-violet-500/20'
                    : 'text-slate-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <span>{link.label}</span>
                {link.badge && (
                  <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-violet-600/30 text-violet-300 border border-violet-500/30">
                    {link.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
