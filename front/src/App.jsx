import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useAuthStore } from './store/useAuthStore.js';
import { session } from './state/session.js';
import { viewState } from './state/viewState.js';
import { Dispensa } from './domain/index.js';
import { refreshWorkspace } from './app/refreshWorkspace.js';
import { bindWorkspaceEvents } from './app/browserEvents.js';
import { setReloadWorkspace } from './services/restaurantSession.js';
import { workspaceService } from './api/workspace.js';
import Login from './features/auth/Login.jsx';
import Register from './features/auth/Register.jsx';
import Workspace from './components/Workspace.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Services from './pages/Services.jsx';
import Contact from './pages/Contact.jsx';
import Nav from './components/layout/Nav.jsx';
import KioskApp from './features/kiosk/KioskApp.jsx';

const PUBLIC_PAGES = ['home', 'about', 'services', 'contact'];
const EDGE_TO_EDGE_PAGES = [...PUBLIC_PAGES, 'login', 'register'];
const PAGE_MAIN_CLASSES = {
  home: 'home-main',
  about: 'public-page-main',
  services: 'public-page-main',
  contact: 'public-page-main',
  login: 'auth-main',
  register: 'auth-main',
};

function pathToView(pathname) {
  const path = pathname === '/' ? 'home' : pathname.slice(1);
  if (PUBLIC_PAGES.includes(path) || path === 'login' || path === 'register') {
    return path;
  }
  if (path === 'workspace' || path.startsWith('dashboard/')) {
    return 'workspace';
  }
  return 'home';
}

function DashboardApp() {
  const [view, setView] = useState(() => pathToView(window.location.pathname));
  const [isAuthReady, setAuthReady] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(null);
  const eventsRef = useRef(null);

  const me = useAuthStore((state) => state.me);
  const refresh = useAuthStore((state) => state.refresh);
  const logout = useAuthStore((state) => state.logout);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  // Initialize auth from persisted storage, then validate with server
  useEffect(() => {
    let mounted = true;
    async function initAuth() {
      const { token } = useAuthStore.getState();
      try {
        if (token) {
          try {
            await me();
          } catch {
            if (await refresh()) await me();
          }

        } else if (await refresh()) {
          await me();
        }
      } catch (err) {
        console.error('Failed to restore the authenticated session:', err);
      }
      if (mounted) setAuthReady(true);
    }
    initAuth();
    return () => {
      mounted = false;
    };
  }, [me, refresh, logout]);

  // Reload workspace data from backend and republish model
  const reloadWorkspace = useCallback(async () => {
    if (!isAuthenticated || !user || !user.restaurant_id) return;
    try {
      const data = await workspaceService.load(user.restaurant_id, user);

      if (data.loadErrors && data.loadErrors.length > 0) {
        console.warn('Workspace load errors:', data.loadErrors);
      }

      session.restaurant = {
        config: [{
          id: data.config.id,
          name: data.config.name,
          city: data.config.city,
          zone: data.config.timezone || 'Europe/Rome',
          defaultLang: data.config.default_lang || 'en',
          tolerance: data.config.tolerance ?? 500,
        }],
        staff: data.staff.length ? data.staff : [user],
        ingredients: data.ingredients,
        products: data.products,
        recipe: data.recipes,
        suppliers: data.suppliers,
        orders: data.orders,
        receipts: data.receipts,
        sales: data.sales,
        saleLines: data.saleLines,
        moves: data.moves,
        payments: data.payments,
        adjust: data.adjustments,
        expenses: data.expenses,
        rules: data.rules,
        requests: data.requests,
        events: data.events,
        files: data.files,
        quotes: data.quotes,
        use: data.use,
        categories: data.categories,
      };

      session.apiBacked = true;
      session.language = user.lang || 'en';
      session.accountId = user.id;
      session.model = Dispensa.project(session.restaurant, user.id, session.previewId);
      refreshWorkspace();
      setWorkspaceError(null);
    } catch (err) {
      console.error('Failed to reload workspace data:', err);
      setWorkspaceError(err.message || 'Failed to load workspace data');
    }
  }, [isAuthenticated, user]);

  // Set the reload callback for restaurantSession.executeCommand
  useEffect(() => {
    setReloadWorkspace(reloadWorkspace);
  }, [setReloadWorkspace, reloadWorkspace]);

  // Load workspace data from backend when authenticated
  useEffect(() => {
    let mounted = true;
    async function initWorkspace() {
      if (!isAuthenticated || !user || !user.restaurant_id) return;

      try {
        await reloadWorkspace();

        // Parse initial URL for dashboard page
        if (window.location.pathname.startsWith('/dashboard/')) {
          const parts = window.location.pathname.slice('/dashboard/'.length).split('/');
          viewState.page = parts[0] || 'overview';
          viewState.id = parts[1] ? decodeURIComponent(parts[1]) : '';
        } else {
          viewState.page = 'overview';
          viewState.id = '';
        }
        if (viewState.page === 'kiosk') refreshWorkspace();

        if (mounted && view === 'home') {
          setView('workspace');
        }
      } catch (err) {
        console.error('Failed to load workspace data:', err);
      }
    }
    initWorkspace();
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user, reloadWorkspace]);

  // Bind workspace DOM events when on workspace
  useEffect(() => {
    if (view === 'workspace') {
      eventsRef.current = bindWorkspaceEvents();
    } else {
      if (eventsRef.current) {
        eventsRef.current();
        eventsRef.current = null;
      }
    }
    return () => {
      if (eventsRef.current) {
        eventsRef.current();
        eventsRef.current = null;
      }
    };
  }, [view]);

  // Handle browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path === '/') {
        setView('home');
        return;
      }
      if (PUBLIC_PAGES.includes(path.slice(1))) {
        setView(path.slice(1));
        return;
      }
      if (path.startsWith('/dashboard/')) {
        setView('workspace');
        const page = path.slice('/dashboard/'.length);
        if (page) {
          const parts = page.split('/');
          viewState.page = parts[0];
          viewState.id = parts[1] ? decodeURIComponent(parts[1]) : '';
        }
        refreshWorkspace();
        return;
      }
      if (path === '/login' || path === '/register') {
        setView(path.slice(1));
        return;
      }
      setView('home');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Redirect auth pages if already authenticated
  if (isAuthReady && isAuthenticated && (view === 'login' || view === 'register')) {
    setView('workspace');
  }

  // Require auth for workspace
  if (isAuthReady && view === 'workspace' && !isAuthenticated) {
    setView('login');
  }

  const PageComponent =
    view === 'home' ? Home :
    view === 'about' ? About :
    view === 'services' ? Services :
    view === 'contact' ? Contact :
    view === 'login' ? Login :
    view === 'register' ? Register :
    view === 'workspace' ? Workspace :
    Home;

  // Show loading state while auth is initializing
  if (!isAuthReady) {
    return (
      <div style={{ minHeight: '100vh', fontFamily: 'system-ui', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div>Loading session...</div>
      </div>
    );
  }

  // Show error state if workspace data failed to load
  if (workspaceError && view === 'workspace') {
    return (
      <div style={{ minHeight: '100vh', fontFamily: 'system-ui', padding: '40px', textAlign: 'center', color: 'var(--ink)' }}>
        <h2>Failed to load workspace</h2>
        <p>{workspaceError}</p>
        <button
          onClick={() => reloadWorkspace()}
          style={{ padding: '10px 20px', background: 'var(--dark)', color: '#fffbee', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
        >
          Retry
        </button>
      </div>
    );
  }

  const navigate = (route) => {
    if (route === 'home' || PUBLIC_PAGES.includes(route)) {
      history.pushState(null, '', route === 'home' ? '/' : '/' + route);
      setView(route);
    } else if (route === 'login' || route === 'register') {
      history.pushState(null, '', '/' + route);
      setView(route);
    } else {
      history.pushState(null, '', '/dashboard/' + route);
      setView('workspace');
      viewState.page = route;
      viewState.id = '';
      refreshWorkspace();
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      console.error('Server logout failed; local session was cleared:', err);
    }
    history.pushState(null, '', '/');
    setView('home');
    session.model = null;
    session.apiBacked = false;
    viewState.page = 'overview';
    viewState.id = '';
  };

  const pageMainClass = PAGE_MAIN_CLASSES[view];

  return (
    <div style={{ minHeight: '100vh', fontFamily: 'system-ui' }}>
      <Nav currentView={view} navigate={navigate} onLogout={handleLogout} />
      <main className={pageMainClass} style={{ padding: EDGE_TO_EDGE_PAGES.includes(view) ? '0' : '20px' }}>
        <PageComponent />
      </main>
    </div>
  );
}

export default function App() {
  const path = window.location.pathname;
  if (path === '/kiosk' || path.startsWith('/kiosk/')) return <KioskApp />;
  return <DashboardApp />;
}

