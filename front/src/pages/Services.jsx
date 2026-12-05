import React from 'react';

const SERVICES = [
  {
    number: '01',
    kind: 'sales',
    label: 'SERVICE',
    title: 'Cashier & sales',
    description:
      'Create bills, record cash and card payments, and review sales history, corrections, and refunds.',
    features: ['Bill creation', 'Payments', 'Sales history', 'Corrections and refunds'],
  },
  {
    number: '02',
    kind: 'stock',
    label: 'INVENTORY',
    title: 'Ingredients & stock',
    description:
      'Track ingredient quantities through stock movements, counts, and waste, with weighted-average costing.',
    features: ['Ingredient tracking', 'Stock movements', 'Counts and waste', 'Weighted-average cost'],
  },
  {
    number: '03',
    kind: 'menu',
    label: 'MENU',
    title: 'Products & recipes',
    description:
      'Maintain sellable products and connect recipes to the ingredients they use.',
    features: ['Product catalog', 'Recipe lines', 'Ingredient usage', 'Product costing'],
  },
  {
    number: '04',
    kind: 'purchasing',
    label: 'SUPPLY',
    title: 'Suppliers & purchasing',
    description:
      'Keep supplier details and ingredient quotes close to purchase orders and receiving.',
    features: ['Supplier records', 'Ingredient quotes', 'Purchase orders', 'Delivery receiving'],
  },
  {
    number: '05',
    kind: 'reports',
    label: 'INSIGHTS',
    title: 'Reports & performance',
    description:
      'Review sales performance, operating expenses, and related metrics across selected periods.',
    features: ['Sales reports', 'Expense analytics', 'Period filtering', 'CSV export'],
  },
  {
    number: '06',
    kind: 'team',
    label: 'TEAM',
    title: 'Staff & access',
    description:
      'Manage staff profiles and role-based access for owners, managers, cashiers, and stock staff.',
    features: ['Staff directory', 'Role-based access', 'Activity history', 'Staff preferences'],
  },
  {
    number: '07',
    kind: 'expenses',
    label: 'COSTS',
    title: 'Expenses & rules',
    description:
      'Record operating expenses by category and use rules for recurring costs.',
    features: ['Expense categories', 'Recurring rules', 'Payment status', 'Expense reporting'],
  },
];

const ICONS = {
  sales: (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path d="M8 8h8M8 12h3m2 0h3m-8 4h8" />
    </>
  ),
  stock: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4.5 7.7 7.5 4.4 7.5-4.4M12 12.1V21" />
    </>
  ),
  menu: (
    <>
      <path d="M5 4h14v16H5z" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  purchasing: (
    <>
      <path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 8H6" />
      <circle cx="10" cy="20" r="1" />
      <circle cx="17" cy="20" r="1" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V4m0 16h17" />
      <path d="M8 16v-5m5 5V7m5 9v-8" />
    </>
  ),
  team: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20m2-8a3 3 0 1 0 0-6m1 8.5a5.5 5.5 0 0 1 3 5.5" />
    </>
  ),
  expenses: (
    <>
      <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z" />
      <path d="M9 8h6m-6 4h6m-6 4h3" />
    </>
  ),
};

function ServiceIcon({ kind }) {
  return (
    <span className="service-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {ICONS[kind]}
      </svg>
    </span>
  );
}

export default function Services() {
  return (
    <div className="public-page services-page">
      <section className="public-hero services-hero">
        <div className="public-shell services-hero-content">
          <p className="public-eyebrow"><span /> THE DISPENSA PLATFORM</p>
          <h1>The daily details, <em>all in view.</em></h1>
          <p className="public-hero-description">
            Explore the tools Dispensa provides for ingredients, menu, purchasing,
            service, team, and costs.
          </p>
          <div className="public-hero-actions">
            <a className="home-button home-button-primary" href="/register">Create your workspace <span aria-hidden="true">→</span></a>
            <a className="home-button home-button-secondary" href="/login">Sign in</a>
          </div>
        </div>
      </section>

      <section className="services-section">
        <div className="public-shell">
          <div className="public-section-heading">
            <div>
              <span className="public-section-kicker">BUILT AROUND RESTAURANT WORK</span>
              <h2>From the storeroom to the service floor.</h2>
            </div>
            <p>Each area supports a practical part of running a restaurant, using shared operational records.</p>
          </div>
          <div className="service-capability-grid">
            {SERVICES.map((service) => (
              <article className="service-capability" key={service.number}>
                <div className="service-capability-top">
                  <ServiceIcon kind={service.kind} />
                  <span>{service.number}</span>
                </div>
                <span className="service-capability-label">{service.label}</span>
                <h3>{service.title}</h3>
                <p>{service.description}</p>
                <ul>
                  {service.features.map((feature) => <li key={feature}>{feature}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="public-cta services-cta">
        <div className="public-shell public-cta-inner">
          <div>
            <span className="public-section-kicker">YOUR RESTAURANT WORKSPACE</span>
            <h2>See the tools in the context of your day.</h2>
          </div>
          <a className="home-button home-button-light" href="/register">Get started <span aria-hidden="true">→</span></a>
        </div>
      </section>
    </div>
  );
}
