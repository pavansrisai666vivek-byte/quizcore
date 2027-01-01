import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../services/api';
import QuizCoreLogo from '../components/QuizCoreLogo';

const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await register(form.name, form.email, form.password, form.confirmPassword);
      navigate('/student');
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed.'));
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
              Student Enrollment
            </div>
            <h1>Join QuizCore</h1>
            <p>
              Create your student account to access assessments, syllabuses,
              and your personal Gradebook.
            </p>
            <ul className="auth-feature-list">
              <li>✦ Instant server-evaluated scorecards</li>
              <li>✦ Subject-wise Gradebook &amp; totals</li>
              <li>✦ Course PDF syllabus library</li>
            </ul>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#a8a29e', position: 'relative', zIndex: 2 }}>
            Public registration creates Student accounts.
          </div>
        </div>

        <div className="auth-panel">
          <h2>Student Registration</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
            All passwords are salted and hashed with bcryptjs.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="name">Full Name</label>
              <input
                id="name"
                name="name"
                type="text"
                placeholder="Jane Doe"
                value={form.name}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="jane@university.edu"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password (min 6 characters)</label>
              <input
                id="password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{ width: '100%', padding: '0.72rem' }}
            >
              {submitting ? 'Creating Account...' : 'Create Student Account'}
            </button>
          </form>

          <p style={{ marginTop: '1.25rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Already registered?{' '}
            <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
