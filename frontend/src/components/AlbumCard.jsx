import React from 'react';
import { Link } from 'react-router-dom';

const AlbumCard = ({ album }) => {
  return (
    <Link to={`/albums/${album._id}`} className="era-card group block h-full">
      <div className="water-surface water-caustic rounded-2xl overflow-hidden h-full flex flex-col">
        <div className="relative aspect-square overflow-hidden">
          <img
            src={album.coverImage || '/hero.jpg'}
            alt={album.title}
            loading="lazy"
            onError={(e) => { e.currentTarget.src = '/hero.jpg'; }}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 will-change-transform"
          />

          {/* Glass Hover Action Veil */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#101426]/90 via-[#101426]/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex items-end p-5">
            <div className="transform translate-y-4 group-hover:translate-y-0 transition-transform duration-500 w-full">
              <span className="block w-full py-2.5 text-center bg-[#f5f2eb] text-black font-bold rounded-full text-[11px] uppercase tracking-[0.18em]">
                Open Era
              </span>
            </div>
          </div>

          <div className="absolute top-3.5 right-3.5 water-surface-clear text-white font-mono font-semibold px-3 py-1 rounded-full text-[11px] tracking-wider">
            {new Date(album.releaseDate).getFullYear()}
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col flex-grow">
          <h3 className="text-base sm:text-lg font-bold text-white mb-2 group-hover:text-[#e6dec8] transition-colors tracking-tight leading-snug">
            {album.title}
          </h3>
          <p className="text-slate-400 text-xs sm:text-sm line-clamp-2 mt-auto font-light leading-relaxed">
            {album.description}
          </p>
        </div>
      </div>
    </Link>
  );
};

export default AlbumCard;
