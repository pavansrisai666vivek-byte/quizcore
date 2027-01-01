import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import QuizCoreLogo from '../components/QuizCoreLogo';

const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login(email, password);
      if (user.role === 'admin') navigate('/admin');
      else if (user.role === 'subject_admin') navigate('/subject-admin');
      else navigate('/student');
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-top-brand">
        <QuizCoreLogo size={40} darkText={true} showSub={true} />
      </div>

      <div className="auth-grid">
        <div className="auth-hero">
          <div style={{ position: 'relative', zIndex: 2 }}>
            <div
              style={{
                display: 'inline-block',
                padding: '0.28rem 0.85rem',
                borderRadius: '999px',
                background: '#c2410c',
                color: '#faf7f2',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: '1.25rem'
              }}
            >
              Secure Exam Platform
            </div>
            <h1>Welcome to QuizCore</h1>
            <p>
              Server-timed online examinations, isolated departmental admins,
              and unified student gradebooks.
            </p>
            <ul className="auth-feature-list">
              <li>✦ Protected timed exams with 4-warning lock</li>
              <li>✦ Direct CSV uploads &amp; PDF syllabus sharing</li>
              <li>✦ Live Gradebook &amp; performance rankings</li>
            </ul>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#a8a29e', position: 'relative', zIndex: 2 }}>
            Main Admin • Subject Admin • Student
          </div>
        </div>

        <div className="auth-panel">
          <h2>Welcome Back</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
            Sign in with your Student or Admin credentials.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                placeholder="you@quizcore.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{ width: '100%', padding: '0.72rem' }}
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <p style={{ marginTop: '1.25rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            New student?{' '}
            <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>
              Create a student account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
