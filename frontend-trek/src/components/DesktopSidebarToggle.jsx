import React, { useState, useEffect, useRef } from 'react';
import '../css/DesktopSidebarToggle.css';

export default function DesktopSidebarToggle({ isSidebarOpen, setIsSidebarOpen }) {
  const [showButton, setShowButton] = useState(false);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    const handleMouseMove = (e) => {
      // Only run on wide desktop with mouse
      if (window.innerWidth <= 1024) return;

      // Jika kursor berada di tepi kiri layar (x <= 40px), tampilkan tombol
      if (e.clientX <= 40) {
        setShowButton(true);
      } else if (e.clientX > 70 && !isHoveredRef.current) {
        // Hanya sembunyikan jika kursor benar-benar keluar dari area tombol dan tidak sedang di-hover
        setShowButton(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  // Tidak render di mobile/tablet karena menggunakan hamburger di topbar
  if (window.innerWidth <= 1024) return null;

  return (
    <button 
      className={`desktop-sidebar-toggle ${showButton ? 'visible' : ''} ${isSidebarOpen ? 'open' : ''}`}
      onClick={() => {
        setIsSidebarOpen(!isSidebarOpen);
      }}
      onMouseEnter={() => {
        isHoveredRef.current = true;
        setShowButton(true);
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        setShowButton(false);
      }}
      title={isSidebarOpen ? "Tutup Sidebar" : "Buka Sidebar"}
      aria-label={isSidebarOpen ? "Tutup Sidebar" : "Buka Sidebar"}
    >
      <span className="dt-hamburger-line"></span>
      <span className="dt-hamburger-line"></span>
      <span className="dt-hamburger-line"></span>
    </button>
  );
}
