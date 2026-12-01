import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  const isActive = (path) => location.pathname === path;

  const navLinks = [
    { to: '/journey', label: 'Her Journey' },
    { to: '/sing', label: 'Sing Studio' },
    { to: '/albums', label: 'Discography' },
    { to: '/about', label: 'Biography' },
    { to: '/community', label: 'Registry' },
  ];

  return (
    <nav className="glass-nav transition-all duration-500">
      <div className="container mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex justify-between items-center h-16 sm:h-20">
          <Logo size="md" linkTo="/" />

          <div className="hidden md:flex items-center space-x-8">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`relative font-semibold text-xs uppercase tracking-[0.18em] transition-colors duration-300 py-1 ${
                  isActive(link.to)
                    ? 'text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>{link.label}</span>
                {isActive(link.to) && (
                  <span className="absolute -bottom-1 left-0 right-0 h-[1.5px] bg-gradient-to-r from-[#e6dec8] via-[#b8a9f5] to-[#7dd3fc] rounded-full" />
                )}
              </Link>
            ))}
          </div>

          <div className="md:hidden flex items-center">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Toggle navigation menu"
              className="text-white focus:outline-none p-2.5 rounded-xl water-surface-clear"
            >
              {isMenuOpen ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMenuOpen && (
        <div className="md:hidden bg-[#12172c]/95 backdrop-blur-2xl border-b border-white/[0.12] shadow-2xl">
          <div className="px-4 pt-3 pb-6 space-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setIsMenuOpen(false)}
                className={`flex items-center justify-between px-4 py-3.5 rounded-xl text-xs uppercase tracking-[0.2em] font-semibold transition-all ${
                  isActive(link.to)
                    ? 'water-surface-clear text-white'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <span>{link.label}</span>
                {isActive(link.to) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#e6dec8]" />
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
