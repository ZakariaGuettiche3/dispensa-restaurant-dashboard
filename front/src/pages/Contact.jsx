import React, { useState } from 'react';

export default function Contact() {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    // Simulate form submission
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setSubmitting(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="public-page contact-page">
        <section className="public-hero contact-hero">
          <div className="public-shell contact-hero-content">
            <p className="public-eyebrow"><span /> CONTACT DISPENSA</p>
            <h1>Let’s talk about <em>your restaurant.</em></h1>
            <p className="public-hero-description">We'd love to hear from you.</p>
          </div>
        </section>
        <section className="public-shell contact-success-section">
          <div className="contact-success-card" role="status">
            <span className="contact-success-mark">✓</span>
            <span className="public-section-kicker">THANK YOU</span>
            <h2>Message sent!</h2>
            <p>Thank you for reaching out. We'll get back to you soon.</p>
            <button className="home-button home-button-primary" onClick={() => setSubmitted(false)}>Send another message</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="public-page contact-page">
      <section className="public-hero contact-hero">
        <div className="public-shell contact-hero-content">
          <p className="public-eyebrow"><span /> CONTACT DISPENSA</p>
          <h1>Let’s talk about <em>your restaurant.</em></h1>
          <p className="public-hero-description">Have questions? We're here to help.</p>
        </div>
      </section>

      <section className="public-shell contact-content-grid">
        <aside className="contact-details">
          <div className="contact-detail-heading">
            <span className="public-section-kicker">GET IN TOUCH</span>
            <h2>We’re listening.</h2>
            <p>Use the form to share a question or tell us what you’re working on.</p>
          </div>
          <div className="contact-detail-card">
            <span className="contact-detail-index">01</span>
            <div><h3>Email</h3><p>hello@dispensa.local</p></div>
          </div>
          <div className="contact-detail-card">
            <span className="contact-detail-index">02</span>
            <div><h3>Location</h3><p>Palermo, Sicily, Italy</p></div>
          </div>
          <div className="contact-detail-card">
            <span className="contact-detail-index">03</span>
            <div><h3>Languages</h3><p>English • Italiano</p></div>
          </div>
        </aside>

        <form className="contact-form" onSubmit={handleSubmit}>
          <div className="contact-form-heading">
            <span className="public-section-kicker">YOUR MESSAGE</span>
            <h2>How can we help?</h2>
            <p>Share a few details and we’ll take it from there.</p>
          </div>
          <div className="contact-form-grid">
            <div className="form-group">
              <label htmlFor="contact-name">Your name</label>
              <input id="contact-name" name="name" type="text" autoComplete="name" required placeholder="John Doe" />
            </div>
            <div className="form-group">
              <label htmlFor="contact-email">Your email</label>
              <input id="contact-email" name="email" type="email" autoComplete="email" required placeholder="john@example.com" />
            </div>
            <div className="form-group contact-form-full">
              <label htmlFor="contact-subject">Subject</label>
              <input id="contact-subject" name="subject" type="text" required placeholder="How can we help?" />
            </div>
            <div className="form-group contact-form-full">
              <label htmlFor="contact-message">Message</label>
              <textarea id="contact-message" name="message" rows="5" required placeholder="Tell us about your restaurant needs..." />
            </div>
          </div>
          <button type="submit" className="home-button home-button-primary contact-submit" disabled={submitting}>
            {submitting ? 'Sending...' : 'Send message'}
            <span aria-hidden="true">→</span>
          </button>
        </form>
      </section>
    </div>
  );
}
