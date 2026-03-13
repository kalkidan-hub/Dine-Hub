import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../types';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('customer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const [rName, setRName] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rAddress, setRAddress] = useState('');
  const [rPhone, setRPhone] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({
        email,
        password,
        name,
        role,
        restaurant:
          role === 'restaurant'
            ? {
                name: rName,
                description: rDesc || undefined,
                address: rAddress,
                phone: rPhone || undefined,
              }
            : undefined,
      });
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`auth-container ${role === 'restaurant' ? 'wide' : ''}`}>
      <div className="card">
        <h1 className="page-title mb-1">Create account</h1>
        {error && <div className="alert alert-error">{error}</div>}

        <form className="form" onSubmit={handleSubmit}>
          <div className="radio-tabs">
            <label className={`radio-tab ${role === 'customer' ? 'active' : ''}`}>
              <input
                type="radio"
                name="role"
                checked={role === 'customer'}
                onChange={() => setRole('customer')}
              />
              I&apos;m a Customer
            </label>
            <label className={`radio-tab ${role === 'restaurant' ? 'active' : ''}`}>
              <input
                type="radio"
                name="role"
                checked={role === 'restaurant'}
                onChange={() => setRole('restaurant')}
              />
              I&apos;m a Restaurant
            </label>
          </div>

          <div className="form-group">
            <label htmlFor="name">Your name</label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password (min 8 chars)</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
                autoComplete="new-password"
              />
            </div>
          </div>

          {role === 'restaurant' && (
            <>
              <hr />
              <h3>Restaurant details</h3>
              <div className="form-group">
                <label htmlFor="rName">Restaurant name</label>
                <input
                  id="rName"
                  type="text"
                  value={rName}
                  onChange={(e) => setRName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="rDesc">Description</label>
                <textarea
                  id="rDesc"
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                  placeholder="Tell customers about your cuisine..."
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="rAddress">Address</label>
                  <input
                    id="rAddress"
                    type="text"
                    value={rAddress}
                    onChange={(e) => setRAddress(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="rPhone">Phone</label>
                  <input
                    id="rPhone"
                    type="tel"
                    value={rPhone}
                    onChange={(e) => setRPhone(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>
      </div>
      <p className="auth-toggle">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
