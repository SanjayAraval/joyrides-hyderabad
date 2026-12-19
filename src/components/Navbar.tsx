import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  isHome: boolean;
  onNavigate: (path: string, hash?: string) => void;
}

const NAV_ITEMS = [
  { label: 'Home', hash: '#hero' },
  { label: 'About', hash: '#about' },
  { label: 'Services', hash: '#services' },
  { label: 'Fleet', hash: '#fleet' },
  { label: 'Gallery', hash: '#gallery' },
];

export const Navbar: React.FC<NavbarProps> = ({ isHome, onNavigate }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (e: React.MouseEvent, hash: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate('/', hash);
  };

  const handleRouteClick = (e: React.MouseEvent, target: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="rentq-navbar">
      <div className="container nav-inner">
        <a
          href={isHome ? '#hero' : '/'}
          className="brand-block"
          onClick={(e) => handleLinkClick(e, '#hero')}
        >
          <BrandLogo idSuffix="nav" />
          <div className="brand-text">
            <span className="brand-title">Joyrides</span>
            <span className="brand-tagline">UNLIMITED KMS • HYDERABAD</span>
          </div>
        </a>

        <nav className="nav-center-menu" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.hash}
              href={item.hash}
              className="nav-link"
              onClick={(e) => handleLinkClick(e, item.hash)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="nav-actions">
          <a
            href="/list-your-car"
            className="nav-list-pill"
            onClick={(e) => handleRouteClick(e, '/list-your-car')}
          >
            List Your Car
          </a>
          <a
            href="/book"
            className="nav-book-pill"
            onClick={(e) => handleRouteClick(e, '/book')}
          >
            Book Now
          </a>
          <button
            type="button"
            className="mobile-toggle-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer" role="dialog" aria-label="Mobile Navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.hash}
              href={item.hash}
              className="mobile-drawer-link"
              onClick={(e) => handleLinkClick(e, item.hash)}
            >
              {item.label}
            </a>
          ))}
          <div className="mobile-drawer-actions">
            <a
              href="/list-your-car"
              className="mobile-drawer-outline-cta"
              onClick={(e) => handleRouteClick(e, '/list-your-car')}
            >
              List Your Car
            </a>
            <a
              href="/book"
              className="mobile-drawer-cta"
              onClick={(e) => handleRouteClick(e, '/book')}
            >
              Book Now
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
