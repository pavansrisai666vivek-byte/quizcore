import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const StudentResultsPage = () => {
  const [analytics, setAnalytics] = useState(null);
  const [results, setResults] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 0 });
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [error, setError] = useState('');

  const loadData = async (page = 1) => {
    setError('');
    try {
      const [anaRes, resRes] = await Promise.all([
        api.get('/results/my/analytics'),
        api.get(`/results/my?page=${page}&limit=10`)
      ]);
      setAnalytics(anaRes.data.data);
      setResults(resRes.data.data || []);
      setMeta(resRes.data.meta || { total: 0, page: 1, totalPages: 0 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load result analysis.'));
    }
  };

  useEffect(() => {
    loadData(1);
  }, []);

  const inspectResult = async (resultId) => {
    if (selectedDetail && selectedDetail._id === resultId) {
      setSelectedDetail(null);
      return;
    }
    try {
      const res = await api.get(`/results/${resultId}`);
      setSelectedDetail(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load detailed result.'));
    }
  };

  const summary = analytics?.summary || {
    totalAttempts: 0,
    avgPercentage: 0,
    bestPercentage: 0,
    overallAccuracy: 0,
    passRate: 0
  };

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Total Attempts</div>
          <div className="kpi-value">{summary.totalAttempts}</div>
        </div>
        <div className="kpi-card kpi-success">
          <div className="kpi-label">Best Accuracy</div>
          <div className="kpi-value">{summary.bestPercentage}%</div>
        </div>
        <div className="kpi-card kpi-warning">
          <div className="kpi-label">Average Score</div>
          <div className="kpi-value">{summary.avgPercentage}%</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Overall Pass Rate</div>
          <div className="kpi-value">{summary.passRate}%</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Subject-Wise Marks &amp; Accuracy</h3>
          {!analytics?.subjectPerformance?.length ? (
            <p style={{ color: 'var(--text-muted)' }}>No subject data recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {analytics.subjectPerformance.map((sub) => (
                <div key={sub.subjectId}>
                  <div className="flex-between" style={{ fontSize: '0.86rem', marginBottom: '0.3rem' }}>
                    <strong>{sub.subjectName}</strong>
                    <span>
                      {sub.correct} / {sub.total} correct ({sub.accuracyPercentage}%)
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${sub.accuracyPercentage >= 60 ? 'success' : ''}`}
                      style={{ width: `${sub.accuracyPercentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3>Recent Attempt Trend</h3>
          {!analytics?.attemptTrend?.length ? (
            <p style={{ color: 'var(--text-muted)' }}>Take quizzes to track score trends.</p>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: '150px', paddingTop: '1rem' }}>
              {analytics.attemptTrend.slice(-10).map((att, idx) => (
                <div
                  key={att._id || idx}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}
                  title={`${att.quizTitle}: ${att.percentage}%`}
                >
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                    {att.percentage}%
                  </div>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '34px',
                      height: `${Math.max(8, att.percentage)}%`,
                      background: att.passed ? 'var(--success)' : 'var(--primary)',
                      borderRadius: '6px 6px 0 0'
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Personal Performance History ({meta.total})</h3>
        </div>

        {results.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No attempts recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Exam</th>
                  <th>Score</th>
                  <th>Accuracy</th>
                  <th>Vs Previous</th>
                  <th>Time Taken</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Analysis</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.quizTitle || 'Practice Quiz'}</strong></td>
                    <td>{r.score} / {r.total}</td>
                    <td>{r.percentage}%</td>
                    <td>
                      {r.deltaFromPrevious !== null && r.deltaFromPrevious !== undefined ? (
                        <span style={{ color: r.deltaFromPrevious >= 0 ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                          {r.deltaFromPrevious >= 0 ? '+' : ''}{r.deltaFromPrevious}%
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{r.timeTakenSeconds !== null && r.timeTakenSeconds !== undefined ? `${r.timeTakenSeconds}s` : '—'}</td>
                    <td>
                      <span className={`badge ${r.passed ? 'badge-easy' : 'badge-hard'}`}>
                        {r.passed ? 'Passed' : 'Failed'}
                      </span>
                    </td>
                    <td>{new Date(r.date).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm btn-secondary"
                        onClick={() => inspectResult(r._id)}
                      >
                        {selectedDetail?._id === r._id ? 'Close' : 'Detailed View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.totalPages > 1 && (
          <div className="flex-row" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn-sm" disabled={meta.page <= 1} onClick={() => loadData(meta.page - 1)}>
              Prev
            </button>
            <span>Page {meta.page} of {meta.totalPages}</span>
            <button type="button" className="btn-sm" disabled={meta.page >= meta.totalPages} onClick={() => loadData(meta.page + 1)}>
              Next
            </button>
          </div>
        )}
      </div>

      {selectedDetail && (
        <div className="card">
          <div className="card-header">
            <h3>Detailed Attempt Analysis: {selectedDetail.quizTitle}</h3>
            <div className="flex-row">
              <span className="badge badge-easy">Correct: {selectedDetail.correctCount}</span>
              <span className="badge badge-hard">Incorrect: {selectedDetail.incorrectCount}</span>
            </div>
          </div>

          {selectedDetail.subjectBreakdown?.length > 0 && (
            <div className="grid-3" style={{ marginBottom: '1rem' }}>
              {selectedDetail.subjectBreakdown.map((sb) => (
                <div key={sb.subjectId} style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: '8px' }}>
                  <div style={{ fontWeight: 700 }}>{sb.subjectName}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Marks: {sb.correct}/{sb.total} ({sb.accuracy}%)
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Question</th>
                  <th>Selected Option</th>
                  <th>Correct Option</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {selectedDetail.answers.map((ans, idx) => (
                  <tr key={idx}>
                    <td>{ans.questionId?.question || 'Question'}</td>
                    <td>{ans.questionId?.options?.[ans.selectedOption] || `Option ${ans.selectedOption + 1}`}</td>
                    <td>{ans.questionId?.options?.[ans.correctOption] || `Option ${ans.correctOption + 1}`}</td>
                    <td>
                      <span className={`badge ${ans.isCorrect ? 'badge-easy' : 'badge-hard'}`}>
                        {ans.isCorrect ? 'Correct' : 'Incorrect'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentResultsPage;
