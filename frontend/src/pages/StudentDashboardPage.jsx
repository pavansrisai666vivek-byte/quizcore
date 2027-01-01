import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const StudentDashboardPage = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAssessments = async () => {
    setError('');
    try {
      const res = await api.get('/results/assessments');
      setCards(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load assessments.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssessments();
  }, []);

  if (loading) {
    return <div className="card">Loading assessments...</div>;
  }

  return (
    <div>
      <div className="card" style={{ padding: '1.1rem 1.35rem' }}>
        <div className="flex-between">
          <div>
            <div className="kpi-label">Academics</div>
            <h2 style={{ margin: '0.15rem 0 0' }}>Assessments</h2>
          </div>
          <span className="badge badge-student">
            {cards.length} {cards.length === 1 ? 'Subject' : 'Subjects'}
          </span>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {cards.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
          <h3>No subjects available yet</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: 460, margin: '0.5rem auto 0' }}>
            Subjects and quizzes created by the Main Admin will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="assessment-grid">
          {cards.map((sub, idx) => (
            <div
              key={sub.id}
              className={`subject-card subject-card-accent-${idx % 6}`}
            >
              <div className="flex-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  <div className="subject-card-icon">
                    {(sub.code || sub.name).slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                      {sub.code}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1.02rem', lineHeight: 1.25 }}>
                      {sub.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      {sub.facultyName}
                    </div>
                  </div>
                </div>
                {sub.ongoingCount > 0 && (
                  <span className="badge badge-admin">{sub.ongoingCount} due</span>
                )}
              </div>

              <div className="subject-card-stats">
                <div>
                  <div className="subject-stat-num">{sub.totalQuizzes}</div>
                  <div className="subject-stat-label">Total</div>
                </div>
                <div>
                  <div className="subject-stat-num ongoing">{sub.ongoingCount}</div>
                  <div className="subject-stat-label">Ongoing</div>
                </div>
                <div>
                  <div className="subject-stat-num published">{sub.publishedCount}</div>
                  <div className="subject-stat-label">Published</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', padding: '0.25rem 0' }}>
                <div className="vbar-wrap">
                  <span className="vbar-pct">{sub.averagePercentage}%</span>
                  <div className="vbar-track">
                    <div
                      className="vbar-fill"
                      style={{ height: `${Math.min(100, sub.averagePercentage)}%` }}
                    />
                  </div>
                  <span className="subject-stat-label">Score</span>
                </div>
              </div>

              <div className="subject-card-footer">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ border: 'none', color: '#c2410c', paddingLeft: 0, background: 'transparent' }}
                  onClick={() => setSelectedSubject(sub)}
                >
                  View assessments →
                </button>
                <span className="badge badge-student">
                  {sub.availableQuestions} Qs ready
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-over Drawer showing quizzes for the chosen subject */}
      {selectedSubject && (
        <div
          className="drawer-backdrop"
          onClick={() => setSelectedSubject(null)}
        >
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between">
              <div>
                <h3 style={{ margin: 0 }}>{selectedSubject.name}</h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {selectedSubject.code} • {selectedSubject.facultyName}
                </div>
              </div>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setSelectedSubject(null)}
              >
                ✕
              </button>
            </div>

            {selectedSubject.quizzes.length === 0 ? (
              <div className="alert alert-info">
                No quizzes have been assigned for this subject yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {selectedSubject.quizzes.map((qz) => (
                  <div
                    key={qz.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '1rem'
                    }}
                  >
                    <div className="flex-between" style={{ marginBottom: '0.35rem' }}>
                      <strong>{qz.title}</strong>
                      {qz.attempt ? (
                        <span
                          className={`badge ${
                            qz.attempt.terminatedForCheating
                              ? 'badge-hard'
                              : qz.attempt.isPublished
                                ? 'badge-easy'
                                : 'badge-medium'
                          }`}
                        >
                          {qz.attempt.terminatedForCheating
                            ? 'Terminated'
                            : qz.attempt.isPublished
                              ? `${qz.attempt.score}/${qz.attempt.total}`
                              : 'Under Review'}
                        </span>
                      ) : (
                        <span className="badge badge-student">Pending</span>
                      )}
                    </div>

                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.7rem' }}>
                      {qz.question_limit} Questions • {qz.duration_minutes} mins • Pass {qz.pass_percentage}%
                    </div>

                    {qz.attempt && qz.attempt.violationCount > 0 && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--danger)', marginBottom: '0.5rem', fontWeight: 600 }}>
                        Anti-cheat warnings recorded: {qz.attempt.violationCount}/4
                      </div>
                    )}

                    {!qz.attempt ? (
                      <button
                        type="button"
                        className="btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => navigate(`/student/quiz?configId=${qz.id}`)}
                      >
                        Start Protected Quiz
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-sm btn-ghost"
                        style={{ width: '100%' }}
                        onClick={() => navigate('/student/gradebook')}
                      >
                        View in Gradebook
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDashboardPage;
