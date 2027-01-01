import { Fragment, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const AdminResultsPage = () => {
  const [students, setStudents] = useState([]);
  const [results, setResults] = useState([]);
  const [onlyViolations, setOnlyViolations] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [error, setError] = useState('');

  const loadData = async (violationsFlag = onlyViolations) => {
    setError('');
    try {
      const q = violationsFlag ? '?onlyViolations=true' : '';
      const [stuRes, resRes] = await Promise.all([
        api.get('/admin/students?limit=50'),
        api.get(`/subject-admin/results${q}`)
      ]);
      setStudents(stuRes.data.data || []);
      setResults(resRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch students and results.'));
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const handleExportCsv = async () => {
    setError('');
    try {
      const response = await api.get('/admin/csv/export-results', { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', 'quizcore-results.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to export results CSV.'));
    }
  };

  const totalViolationsCount = results.reduce((sum, r) => sum + (r.violationCount || 0), 0);
  const terminatedCount = results.filter((r) => r.terminatedForCheating).length;

  return (
    <div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Registered Students</div>
          <div className="kpi-value">{students.length}</div>
        </div>
        <div className="kpi-card kpi-warning">
          <div className="kpi-label">Total Warnings Logged</div>
          <div className="kpi-value">{totalViolationsCount}</div>
        </div>
        <div className="kpi-card kpi-danger">
          <div className="kpi-label">Terminated Exams</div>
          <div className="kpi-value">{terminatedCount}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Student Results &amp; Anti-Cheat Violations</h2>
          <div className="flex-row">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={onlyViolations}
                onChange={(e) => {
                  setOnlyViolations(e.target.checked);
                  loadData(e.target.checked);
                }}
                style={{ width: 'auto' }}
              />
              Show violations only
            </label>
            <button type="button" onClick={handleExportCsv}>
              Export Results CSV
            </button>
          </div>
        </div>

        {results.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No student quiz attempts recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Subject</th>
                  <th>Quiz</th>
                  <th>Marks</th>
                  <th>Violations</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <Fragment key={r._id}>
                    <tr>
                      <td>
                        <strong>{r.userId?.name || 'N/A'}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {r.userId?.email || ''}
                        </div>
                      </td>
                      <td>{r.subjectName}</td>
                      <td>{r.quizTitle}</td>
                      <td>
                        <strong>{r.score} / {r.total}</strong> ({r.percentage}%)
                      </td>
                      <td>
                        {r.violationCount > 0 ? (
                          <button
                            type="button"
                            className="btn-sm btn-danger"
                            onClick={() => setExpandedId(expandedId === r._id ? null : r._id)}
                          >
                            {r.violationCount} / 4 Warnings
                          </button>
                        ) : (
                          <span className="badge badge-easy">Clean</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            r.terminatedForCheating
                              ? 'badge-hard'
                              : r.passed
                                ? 'badge-easy'
                                : 'badge-medium'
                          }`}
                        >
                          {r.terminatedForCheating
                            ? 'Terminated'
                            : r.passed
                              ? 'Passed'
                              : 'Failed'}
                        </span>
                      </td>
                      <td>{new Date(r.date).toLocaleString()}</td>
                    </tr>
                    {expandedId === r._id && r.violations?.length > 0 && (
                      <tr key={`${r._id}-v`}>
                        <td colSpan={7} style={{ background: '#fef2f2', padding: '0.85rem 1rem' }}>
                          <strong>Violation Log:</strong>
                          <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem', fontSize: '0.84rem' }}>
                            {r.violations.map((v, idx) => (
                              <li key={idx}>
                                Warning {v.warningNumber}: {v.reason}{' '}
                                <span style={{ color: 'var(--text-muted)' }}>
                                  ({new Date(v.timestamp).toLocaleTimeString()})
                                </span>
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Registered Students</h3>
        </div>
        {students.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No students registered yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s._id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.email}</td>
                    <td>{new Date(s.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminResultsPage;
