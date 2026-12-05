import React from 'react';
import { useAuthStore } from '../store/useAuthStore.js';

const FEATURES = [
  {
    number: '01',
    category: 'Stock',
    title: 'Ingredients & inventory',
    description:
      'Follow ingredient quantities, stock movements, counts, waste, and weighted-average cost.',
  },
  {
    number: '02',
    category: 'Menu',
    title: 'Products & recipes',
    description:
      'Connect sellable products to their recipe ingredients and keep menu costing in view.',
  },
  {
    number: '03',
    category: 'Suppliers',
    title: 'Quotes & purchasing',
    description:
      'Keep supplier details and ingredient quotes close to purchase orders and receiving.',
  },
  {
    number: '04',
    category: 'Service',
    title: 'Sales & payments',
    description:
      'Create bills, record payments, and review sales history, corrections, and refunds.',
  },
  {
    number: '05',
    category: 'Costs',
    title: 'Expenses & rules',
    description:
      'Record operating expenses by category and use expense rules for recurring costs.',
  },
  {
    number: '06',
    category: 'Team',
    title: 'Staff & access',
    description:
      'Manage staff profiles and role-based access for owners, managers, cashiers, and stock staff.',
  },
  {
    number: '07',
    category: 'Insights',
    title: 'Reports that connect',
    description:
      'Review sales, ingredient costs, operating expenses, and stock results across a selected period.',
  },
  {
    number: '08',
    category: 'Operations',
    title: 'A clearer daily picture',
    description:
      'Bring the moving parts of service, purchasing, stock, and costs into one workspace.',
  },
];

const CHART_BARS = [38, 51, 45, 70, 58, 76, 63, 89, 72, 82, 61, 93];

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M4.25 10h11.5m-4.75-4.75L15.75 10 11 14.75" />
    </svg>
  );
}

function DashboardPreview() {
  return (
    <div className="home-preview-wrap">
      <div className="home-preview-note">
        <span className="home-preview-note-dot" />
        An illustrative look inside Dispensa
      </div>
      <div className="home-dashboard">
        <header className="home-dashboard-top">
          <div className="home-dashboard-brand">
            <span className="home-dashboard-mark">D</span>
            <span>dispensa</span>
          </div>
          <div className="home-dashboard-top-right">
            <span className="home-demo-tag">Sample data</span>
            <span className="home-avatar">R</span>
          </div>
        </header>

        <div className="home-dashboard-layout">
          <aside className="home-dashboard-rail" aria-label="Dashboard sections">
            <span className="home-rail-label">WORKSPACE</span>
            <span className="home-rail-link is-active"><i /> Overview</span>
            <span className="home-rail-link"><i /> Sales</span>
            <span className="home-rail-link"><i /> Products</span>
            <span className="home-rail-link"><i /> Ingredients</span>
            <span className="home-rail-link"><i /> Purchasing</span>
            <span className="home-rail-link"><i /> Expenses</span>
            <span className="home-rail-link"><i /> Staff</span>
            <div className="home-rail-bottom">
              <span className="home-rail-store">O</span>
              <span><b>Osteria Verde</b><small>Restaurant workspace</small></span>
            </div>
          </aside>

          <div className="home-dashboard-main">
            <div className="home-dashboard-heading">
              <div>
                <span className="home-dashboard-kicker">SAMPLE PERIOD</span>
                <h2>Overview</h2>
                <p>A considered view of your restaurant today.</p>
              </div>
              <span className="home-period-select">Today <span>⌄</span></span>
            </div>

            <div className="home-metrics">
              <article className="home-metric">
                <span>Sales revenue</span>
                <strong>€4,280</strong>
                <small><i className="home-metric-indicator" /> Net sales for the period</small>
              </article>
              <article className="home-metric">
                <span>Paid orders</span>
                <strong>126</strong>
                <small>Settled orders</small>
              </article>
              <article className="home-metric">
                <span>Average order</span>
                <strong>€33.97</strong>
                <small>Revenue per paid order</small>
              </article>
              <article className="home-metric">
                <span>Estimated operating result</span>
                <strong>€1,240</strong>
                <small>After recorded costs</small>
              </article>
            </div>

            <div className="home-dashboard-lower">
              <section className="home-chart-panel" aria-label="Illustrative sales chart">
                <div className="home-panel-heading">
                  <div><b>Sales performance</b><span>Revenue across the day</span></div>
                  <span className="home-chart-legend"><i /> Revenue</span>
                </div>
                <div className="home-chart">
                  <div className="home-chart-axis">
                    <span>€1.2k</span><span>€800</span><span>€400</span><span>€0</span>
                  </div>
                  <div className="home-chart-plot">
                    <div className="home-chart-grid"><i /><i /><i /><i /></div>
                    <div className="home-chart-bars">
                      {CHART_BARS.map((height, index) => (
                        <i key={index} style={{ height: `${height}%` }} />
                      ))}
                    </div>
                    <div className="home-chart-times"><span>08:00</span><span>12:00</span><span>16:00</span><span>20:00</span></div>
                  </div>
                </div>
              </section>

              <section className="home-operations-panel">
                <div className="home-panel-heading">
                  <div><b>Operations</b><span>Today at a glance</span></div>
                  <span className="home-panel-more">•••</span>
                </div>
                <div className="home-operation-row">
                  <span className="home-operation-icon stock-icon">↗</span>
                  <span><b>Stock movements</b><small>Ingredient activity</small></span>
                  <strong>18</strong>
                </div>
                <div className="home-operation-row">
                  <span className="home-operation-icon purchase-icon">↙</span>
                  <span><b>Receiving</b><small>Purchase deliveries</small></span>
                  <strong>3</strong>
                </div>
                <div className="home-operation-row">
                  <span className="home-operation-icon expense-icon">−</span>
                  <span><b>Operating expenses</b><small>Recorded this period</small></span>
                  <strong>€620</strong>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
      <span className="home-preview-shadow" aria-hidden="true" />
    </div>
  );
}

export default function Home() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const mainHref = isAuthenticated ? '/dashboard/overview' : '/register';

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-shell home-hero-grid">
          <div className="home-hero-copy">
            <p className="home-eyebrow"><span /> RESTAURANT OPERATIONS, IN ONE PLACE</p>
            <h1>Run a tighter kitchen. <em>Make clearer calls.</em></h1>
            <p className="home-hero-description">
              Keep ingredients, purchasing, sales, and operating costs connected
              — so the decisions behind every service are easier to see.
            </p>
            <div className="home-hero-actions">
              <a className="home-button home-button-primary" href={mainHref}>
                {isAuthenticated ? 'Open your dashboard' : 'Get started'}
                <ArrowIcon />
              </a>
              {!isAuthenticated && (
                <a className="home-button home-button-secondary" href="/login">Sign in</a>
              )}
            </div>
            <div className="home-hero-footnote">
              <span className="home-footnote-mark">✓</span>
              Built around the work restaurants already do
            </div>
          </div>
          <DashboardPreview />
        </div>
        <div className="home-shell home-capabilities" aria-label="Dispensa modules">
          <span>FROM PREP</span><i />
          <span>TO PURCHASING</span><i />
          <span>THROUGH SERVICE</span><i />
          <span>INTO YOUR NUMBERS</span>
        </div>
      </section>

      <section className="home-features" id="features">
        <div className="home-shell">
          <div className="home-section-heading">
            <div>
              <span className="home-section-kicker">THE EVERYDAY, CONNECTED</span>
              <h2>Every moving part has its place.</h2>
            </div>
            <p>Practical tools for the details that keep a restaurant running — from what comes in to what goes out.</p>
          </div>
          <div className="home-feature-grid">
            {FEATURES.map((feature) => (
              <article className="home-feature" key={feature.number}>
                <div className="home-feature-meta"><span>{feature.number}</span><span>{feature.category}</span></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="home-feature-rule" />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-benefits" id="benefits">
        <div className="home-shell home-benefits-grid">
          <div className="home-benefits-intro">
            <span className="home-section-kicker">A BETTER VIEW OF THE WORK</span>
            <h2>Good service starts before the doors open.</h2>
            <p>Dispensa brings the operational details into view, without losing sight of the people and choices behind them.</p>
          </div>
          <div className="home-benefit-list">
            <article className="home-benefit">
              <span>01</span>
              <div><h3>Order with context</h3><p>See ingredient levels, supplier quotes, purchase orders, and receiving as connected parts of buying.</p></div>
            </article>
            <article className="home-benefit">
              <span>02</span>
              <div><h3>Understand what the menu uses</h3><p>Link products to recipes and ingredients to make costs and stock usage easier to follow.</p></div>
            </article>
            <article className="home-benefit">
              <span>03</span>
              <div><h3>Read the day in context</h3><p>Review paid sales, ingredient costs, recorded expenses, and estimated operating results together.</p></div>
            </article>
          </div>
        </div>
      </section>

      <section className="home-final-cta">
        <div className="home-shell home-final-cta-inner">
          <div>
            <span className="home-section-kicker">MAKE ROOM FOR A CLEARER DAY</span>
            <h2>Bring your restaurant’s moving parts together.</h2>
            <p>Start with the workflows your team uses every day.</p>
          </div>
          <a className="home-button home-button-light" href={mainHref}>
            {isAuthenticated ? 'Open your dashboard' : 'Create your workspace'}
            <ArrowIcon />
          </a>
        </div>
      </section>

      <footer className="home-footer">
        <div className="home-shell home-footer-main">
          <a className="home-footer-brand" href="/" aria-label="Dispensa home">
            <span className="home-dashboard-mark">D</span>
            <span>dispensa</span>
          </a>
          <p>Clarity for the work behind every service.</p>
          <div className="home-footer-links">
            <a href="/services">Platform</a>
            <a href="/about">About</a>
            <a href="/contact">Contact</a>
            <a href={isAuthenticated ? '/dashboard/overview' : '/login'}>{isAuthenticated ? 'Dashboard' : 'Sign in'}</a>
          </div>
        </div>
        <div className="home-shell home-footer-bottom">
          <span>© {new Date().getFullYear()} Dispensa</span>
          <span>Restaurant operations, thoughtfully connected.</span>
        </div>
      </footer>
    </div>
  );
}
