import React, { useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore.js';

export default function Register() {
  const [form, setForm] = useState({
    restaurant_name: '',
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const register = useAuthStore((state) => state.register);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({
        restaurant_name: form.restaurant_name,
        name: form.name,
        email: form.email,
        password: form.password,
      });
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated) return null;

  return (
    <div className="auth auth-page auth-register">
      <section className="authvisual">
        <a className="auth-home-brand" href="/" aria-label="Dispensa home">
          <span className="brand-mark">D</span><span>Dispensa</span>
        </a>
        <div className="auth-side-copy">
          <div className="eyebrow">A WORKSPACE FOR YOUR TEAM</div>
          <h2>Start with the way you work.</h2>
          <p>Set up your restaurant and staff account.</p>
        </div>
        <div className="auth-side-footer"><span /> Restaurant operations, in one place.</div>
      </section>
      <section className="authbody">
        <span className="auth-form-kicker">GET STARTED WITH DISPENSA</span>
        <h1>Register</h1>
        <p className="subtitle">Create a new restaurant and staff account.</p>
        <form className="fields" onSubmit={handleSubmit}>
          <label className="field">
            <span>Restaurant name</span>
            <input
              name="restaurant_name"
              type="text"
              value={form.restaurant_name}
              onChange={(e) => handleChange('restaurant_name', e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Full name</span>
            <input
              name="name"
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Work email</span>
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              required
              autoComplete="username"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={(e) => handleChange('password', e.target.value)}
              required
              minLength="6"
              autoComplete="new-password"
            />
          </label>
          {error && <div className="formerror" role="alert">{error}</div>}
          <button type="submit" className="button primary wide" disabled={loading}>
            {loading ? 'Creating...' : 'Create account'}
          </button>
        </form>
        <p className="auth-switch">
          Already have an account? <a href="/login">Sign in</a>
        </p>
      </section>
    </div>
  );
}
