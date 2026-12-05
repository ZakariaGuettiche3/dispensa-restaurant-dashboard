import React from 'react';
import { useAuthStore } from '../../store/useAuthStore.js';

const NAV_LINKS = [
  { key: 'home', label: 'Home', route: 'home' },
  { key: 'about', label: 'About', route: 'about' },
  { key: 'services', label: 'Services', route: 'services' },
  { key: 'contact', label: 'Contact', route: 'contact' },
];
const PUBLIC_SITE_VIEWS = ['home', 'about', 'services', 'contact', 'login', 'register'];

export default function Nav({ currentView, navigate }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = () => {
    logout();
    navigate('home');
  };

  return (
    <nav className={`site-nav${PUBLIC_SITE_VIEWS.includes(currentView) ? ' home-site-nav' : ''}`}>
      <div className="nav-container">
        <div className="nav-brand">
          <span className="brand-mark">D</span>
          <span className="brand-name">Dispensa</span>
        </div>
        <div className="nav-links">
          {NAV_LINKS.map((link) => (
            <button
              key={link.key}
              className={`nav-link${currentView === link.route ? ' active' : ''}`}
              onClick={() => navigate(link.route)}
            >
              {link.label}
            </button>
          ))}
        </div>
        <div className="nav-actions">
          {isAuthenticated ? (
            <button className="btn-logout" onClick={handleLogout}>
              Sign out
            </button>
          ) : (
            <>
              <button className="btn-outline" onClick={() => navigate('login')}>
                Sign in
              </button>
              <button className="btn-primary" onClick={() => navigate('register')}>
                Get started
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
