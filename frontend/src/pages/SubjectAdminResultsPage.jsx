import { Fragment, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const SubjectAdminResultsPage = () => {
  const [results, setResults] = useState([]);
  const [onlyViolations, setOnlyViolations] = useState(false);
  const [editingResult, setEditingResult] = useState(null);
  const [editForm, setEditForm] = useState({ score: 0, isPublished: true, adminRemark: '' });
  const [expandedId, setExpandedId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadResults = async (violationsFlag = onlyViolations) => {
    setError('');
    try {
      const q = violationsFlag ? '?onlyViolations=true' : '';
      const res = await api.get(`/subject-admin/results${q}`);
      setResults(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load student results.'));
    }
  };

  useEffect(() => {
    loadResults(false);
  }, []);

  const openEditModal = (r) => {
    setEditingResult(r);
    setEditForm({
      score: r.score,
      isPublished: r.isPublished !== false,
      adminRemark: r.adminRemark || ''
    });
    setMessage('');
    setError('');
  };

  const handleSaveMarks = async (e) => {
    e.preventDefault();
    if (!editingResult) return;
    setError('');
    setMessage('');
    try {
      const res = await api.patch(
        `/subject-admin/results/${editingResult._id}/marks`,
        {
          score: Number(editForm.score),
          isPublished: Boolean(editForm.isPublished),
          adminRemark: editForm.adminRemark
        }
      );
      setMessage(res.data.message);
      setEditingResult(null);
      loadResults();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update marks.'));
    }
  };

  const totalWarnings = results.reduce((sum, r) => sum + (r.violationCount || 0), 0);
  const terminatedCount = results.filter((r) => r.terminatedForCheating).length;

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h2 style={{ marginBottom: '0.2rem' }}>Violations &amp; Marks Management</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Review anti-cheating violations per student, modify marks if needed, and re-publish marks directly to the student Gradebook.
        </p>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Total Submissions</div>
          <div className="kpi-value">{results.length}</div>
        </div>
        <div className="kpi-card kpi-warning">
          <div className="kpi-label">Cheating Warnings</div>
          <div className="kpi-value">{totalWarnings}</div>
        </div>
        <div className="kpi-card kpi-danger">
          <div className="kpi-label">Terminated Exams</div>
          <div className="kpi-value">{terminatedCount}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Student Attempts</h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyViolations}
              onChange={(e) => {
                setOnlyViolations(e.target.checked);
                loadResults(e.target.checked);
              }}
              style={{ width: 'auto' }}
            />
            Show violations only
          </label>
        </div>

        {results.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No student quiz submissions for your assigned subjects yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Subject &amp; Quiz</th>
                  <th>Marks</th>
                  <th>Violations</th>
                  <th>Gradebook</th>
                  <th>Action</th>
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
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.quizTitle}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {r.subjectName}
                        </div>
                      </td>
                      <td>
                        <strong>
                          {r.score} / {r.total}
                        </strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {r.percentage}%
                        </div>
                        {r.modifiedByAdmin && (
                          <span className="badge badge-admin" style={{ marginTop: '0.2rem' }}>
                            Modified
                          </span>
                        )}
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
                            r.isPublished !== false ? 'badge-easy' : 'badge-inactive'
                          }`}
                        >
                          {r.isPublished !== false ? 'Published' : 'Unpublished'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-sm btn-secondary"
                          onClick={() => openEditModal(r)}
                        >
                          Edit &amp; Republish
                        </button>
                      </td>
                    </tr>
                    {expandedId === r._id && r.violations?.length > 0 && (
                      <tr key={`${r._id}-v`}>
                        <td colSpan={6} style={{ background: '#fef2f2', padding: '0.85rem 1rem' }}>
                          <strong>Recorded Violations:</strong>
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

      {/* Modify & Re-publish Marks Modal */}
      {editingResult && (
        <div className="modal-backdrop" onClick={() => setEditingResult(null)}>
          <div
            className="modal-card"
            style={{ borderTopColor: 'var(--primary)', textAlign: 'left' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginBottom: '0.25rem' }}>Modify &amp; Republish Marks</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              {editingResult.userId?.name} • {editingResult.quizTitle}
            </p>

            <form onSubmit={handleSaveMarks}>
              <div className="form-group">
                <label htmlFor="ed-score">Marks Obtained — Max {editingResult.total}</label>
                <input
                  id="ed-score"
                  type="number"
                  step="0.5"
                  min="0"
                  max={editingResult.total}
                  value={editForm.score}
                  onChange={(e) => setEditForm({ ...editForm, score: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="ed-remark">Remark</label>
                <input
                  id="ed-remark"
                  type="text"
                  placeholder="Optional reason for mark update"
                  value={editForm.adminRemark}
                  onChange={(e) => setEditForm({ ...editForm, adminRemark: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editForm.isPublished}
                    onChange={(e) => setEditForm({ ...editForm, isPublished: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  Publish marks to Student Gradebook
                </label>
              </div>

              <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setEditingResult(null)}
                >
                  Cancel
                </button>
                <button type="submit">Save &amp; Republish</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubjectAdminResultsPage;
