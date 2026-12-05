import React from 'react';

const VALUES = [
  {
    number: '01',
    title: 'A practical daily view',
    description:
      'Keep the records behind ingredients, products, purchasing, sales, and expenses in one restaurant workspace.',
  },
  {
    number: '02',
    title: 'English and Italian',
    description:
      'Choose the interface language that works best for each member of the team.',
  },
  {
    number: '03',
    title: 'Access by role',
    description:
      'Use role-based access for owners, managers, cashiers, and stock staff.',
  },
];

const WORK_AREAS = [
  ['01', 'Ingredients', 'Stock and movement'],
  ['02', 'Recipes', 'Product composition'],
  ['03', 'Purchasing', 'Suppliers and receiving'],
  ['04', 'Service', 'Sales and expenses'],
];

export default function About() {
  return (
    <div className="public-page about-page">
      <section className="public-hero about-hero">
        <div className="public-shell about-hero-grid">
          <div className="public-hero-copy">
            <p className="public-eyebrow"><span /> ABOUT DISPENSA</p>
            <h1>Clarity for the work <em>behind every service.</em></h1>
            <p className="public-hero-description">
              Dispensa is a restaurant management workspace for the details
              teams manage every day: ingredients, recipes, purchasing, sales,
              expenses, and staff.
            </p>
            <div className="public-hero-actions">
              <a className="home-button home-button-primary" href="/services">Explore the platform <span aria-hidden="true">→</span></a>
              <a className="home-button home-button-secondary" href="/register">Get started</a>
            </div>
          </div>

          <div className="about-workspace-card" aria-label="Restaurant operations connected in Dispensa">
            <div className="about-workspace-header">
              <span className="about-workspace-mark">D</span>
              <div><b>Dispensa</b><span>Restaurant workspace</span></div>
              <span className="about-workspace-status">IN PRACTICE</span>
            </div>
            <div className="about-workspace-intro">
              <span className="public-eyebrow">THE DAILY WORK</span>
              <h2>One restaurant.<br />Many connected details.</h2>
              <p>Follow the flow from ingredients to service and the numbers behind it.</p>
            </div>
            <div className="about-workflow">
              {WORK_AREAS.map(([number, title, detail]) => (
                <article className="about-workflow-item" key={number}>
                  <span>{number}</span>
                  <div><b>{title}</b><small>{detail}</small></div>
                  {number !== '04' && <i aria-hidden="true">↘</i>}
                </article>
              ))}
            </div>
          </div>
        </div>
        <div className="public-shell about-work-strip">
          <span>STOCK</span><i /><span>MENU</span><i /><span>BUYING</span><i /><span>SERVICE</span><i /><span>COSTS</span>
        </div>
      </section>

      <section className="about-purpose">
        <div className="public-shell about-purpose-grid">
          <div className="about-purpose-copy">
            <span className="public-section-kicker">WHY DISPENSA</span>
            <h2>Tools shaped around how restaurants operate.</h2>
            <p>
              Restaurant work crosses departments throughout the day. Dispensa
              brings key operational records into the same workspace, helping
              owners and staff review the work and make informed decisions.
            </p>
          </div>
          <div className="about-value-list">
            {VALUES.map((value) => (
              <article className="about-value" key={value.number}>
                <span>{value.number}</span>
                <div><h3>{value.title}</h3><p>{value.description}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="about-team">
        <div className="public-shell about-team-layout">
          <div>
            <span className="public-section-kicker">THE PEOPLE BEHIND IT</span>
            <h2>Built with a focus on the operational details.</h2>
            <p>Dispensa is developed around the everyday workflows of restaurant teams.</p>
          </div>
          <article className="about-team-card">
            <span className="about-team-avatar">ZG</span>
            <div><h3>Zakaria Guettiche</h3><p>Founder &amp; Lead Developer</p></div>
            <span className="about-team-mark">DISPENSA</span>
          </article>
        </div>
      </section>

      <section className="public-cta">
        <div className="public-shell public-cta-inner">
          <div>
            <span className="public-section-kicker">A CLEARER VIEW OF THE WORK</span>
            <h2>See how Dispensa fits your restaurant.</h2>
          </div>
          <a className="home-button home-button-light" href="/register">Create your workspace <span aria-hidden="true">→</span></a>
        </div>
      </section>
    </div>
  );
}
