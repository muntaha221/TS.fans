import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ScrollProgress from './components/ScrollProgress';
import QuoteSplashIntro from './components/QuoteSplashIntro';
import Home from './pages/Home';

const About = lazy(() => import('./pages/About'));
const Journey = lazy(() => import('./pages/Journey'));
const Albums = lazy(() => import('./pages/Albums'));
const AlbumDetails = lazy(() => import('./pages/AlbumDetails'));
const SongDetails = lazy(() => import('./pages/SongDetails'));
const Community = lazy(() => import('./pages/Community'));
const SingStudio = lazy(() => import('./pages/SingStudio'));

import { PlayerProvider } from './context/PlayerContext';
import MusicPlayer from './components/MusicPlayer';

gsap.registerPlugin(ScrollTrigger);

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const id = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return null;
}

function App() {
  return (
    <PlayerProvider>
      <Router>
        <ScrollToTop />
        <QuoteSplashIntro />
        <div className="flex flex-col min-h-screen bg-[#07080f] text-slate-100">
          <ScrollProgress />
          <Navbar />
          <main className="flex-grow relative">
            <Suspense
              fallback={
                <div className="min-h-[70vh] flex items-center justify-center bg-[#07080f]">
                  <div className="w-8 h-8 border-2 border-white/15 border-t-[#e6dec8] rounded-full animate-spin" />
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/journey" element={<Journey />} />
                <Route path="/sing" element={<SingStudio />} />
                <Route path="/about" element={<About />} />
                <Route path="/albums" element={<Albums />} />
                <Route path="/albums/:id" element={<AlbumDetails />} />
                <Route path="/songs/:id" element={<SongDetails />} />
                <Route path="/community" element={<Community />} />
                <Route path="/admin" element={<Navigate to="/albums" replace />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <MusicPlayer />
        </div>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: 'rgba(10, 10, 16, 0.92)',
              color: '#f8fafc',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '1rem',
              backdropFilter: 'blur(16px)',
              fontSize: '13px',
            },
          }}
        />
      </Router>
    </PlayerProvider>
  );
}

export default App;
