import React, { useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore.js';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const login = useAuthStore((state) => state.login);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated) return null;

  return (
    <div className="auth auth-page auth-login">
      <section className="authvisual">
        <a className="auth-home-brand" href="/" aria-label="Dispensa home">
          <span className="brand-mark">D</span><span>Dispensa</span>
        </a>
        <div className="auth-side-copy">
          <div className="eyebrow">STAFF ACCESS</div>
          <h2>Welcome back.</h2>
          <p>Sign in to your restaurant workspace.</p>
        </div>
        <div className="auth-side-footer"><span /> Restaurant operations, in one place.</div>
      </section>
      <section className="authbody">
        <span className="auth-form-kicker">DISPENSA WORKSPACE</span>
        <h1>Sign in</h1>
        <p className="subtitle">Enter your staff credentials to access the restaurant workspace.</p>
        <form className="fields" onSubmit={handleSubmit}>
          <label className="field">
            <span>Work email</span>
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          {error && <div className="formerror" role="alert">{error}</div>}
          <button type="submit" className="button primary wide" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          New to Dispensa? <a href="/register">Create a workspace</a>
        </p>
      </section>
    </div>
  );
}
