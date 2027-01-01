import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

const LeaderboardPage = () => {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('all');
  const [board, setBoard] = useState({ mode: 'overall', rankings: [] });
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/subjects')
      .then((res) => setSubjects(res.data.data || []))
      .catch(() => {});
  }, []);

  const loadLeaderboard = async (subId = subjectId) => {
    setError('');
    try {
      const query = subId && subId !== 'all' ? `?subjectId=${subId}` : '';
      const res = await api.get(`/leaderboard${query}`);
      setBoard(res.data.data || { mode: 'overall', rankings: [] });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load student leaderboard.'));
    }
  };

  useEffect(() => {
    loadLeaderboard(subjectId);
  }, [subjectId]);

  const topThree = board.rankings.slice(0, 3);

  return (
    <div>
      <div className="card">
        <div className="flex-between">
          <div>
            <h2 style={{ marginBottom: '0.25rem' }}>Student Leaderboard</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              Ranked by MongoDB Aggregation Pipeline (best percentage, average performance, and score).
            </p>
          </div>
          <div style={{ minWidth: '240px' }}>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="all">Overall All-Subject Rankings</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  Subject: {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {topThree.length > 0 && (
        <div className="grid-3">
          {topThree.map((entry) => (
            <div
              key={entry.userId}
              className={`kpi-card ${entry.rank === 1 ? 'kpi-warning' : entry.rank === 2 ? '' : 'kpi-success'}`}
            >
              <div className="flex-between">
                <span className="kpi-label">Rank #{entry.rank}</span>
                <span className="badge badge-student">Best: {entry.bestPercentage}%</span>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0.4rem 0 0.15rem' }}>
                {entry.name}
              </div>
              <div className="kpi-sub">
                Avg: {entry.avgPercentage}% • Attempts: {entry.totalAttempts}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3>
            {board.mode === 'subject'
              ? `Subject Rankings: ${board.subjectName}`
              : 'Overall Top-Performing Students'}
          </h3>
        </div>

        {board.rankings.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>
            No student quiz attempts recorded yet for this filter.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Best Score</th>
                  <th>Best Attempt %</th>
                  <th>Average %</th>
                  <th>Attempts</th>
                  <th>Last Attempt</th>
                </tr>
              </thead>
              <tbody>
                {board.rankings.map((r) => {
                  const isMe = user && user.id === String(r.userId);
                  return (
                    <tr
                      key={r.userId}
                      style={isMe ? { background: 'var(--primary-soft)' } : undefined}
                    >
                      <td>
                        <span className={`badge ${r.rank <= 3 ? 'badge-admin' : ''}`}>
                          #{r.rank}
                        </span>
                      </td>
                      <td>
                        <strong>{r.name}</strong> {isMe && <span className="badge badge-student">You</span>}
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{r.email}</div>
                      </td>
                      <td>{r.bestScore}</td>
                      <td><strong>{r.bestPercentage}%</strong></td>
                      <td>{r.avgPercentage}%</td>
                      <td>{r.totalAttempts}</td>
                      <td>{new Date(r.lastAttemptDate).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default LeaderboardPage;
