import { useEffect, useMemo, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const StudentGradebookPage = () => {
  const [gradebook, setGradebook] = useState({ subjectCount: 0, columns: [], rows: [] });
  const [search, setSearch] = useState('');
  const [selectedRow, setSelectedRow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/results/gradebook')
      .then((res) => setGradebook(res.data.data || { subjectCount: 0, columns: [], rows: [] }))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load gradebook.')))
      .finally(() => setLoading(false));
  }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return gradebook.rows;
    return gradebook.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.code && r.code.toLowerCase().includes(q))
    );
  }, [gradebook.rows, search]);

  if (loading) {
    return <div className="card">Loading gradebook...</div>;
  }

  return (
    <div>
      <div className="card" style={{ padding: '1.1rem 1.35rem' }}>
        <div className="flex-between">
          <div>
            <div className="kpi-label">Academics</div>
            <h2 style={{ margin: '0.15rem 0 0' }}>Gradebook</h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {gradebook.subjectCount} {gradebook.subjectCount === 1 ? 'subject' : 'subjects'} • Click any subject row to inspect detailed marks
            </div>
          </div>
          <div style={{ minWidth: '240px' }}>
            <input
              type="text"
              placeholder="Search subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {filteredRows.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No subjects found in your gradebook yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="gradebook-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Subject</th>
                  {gradebook.columns.map((col) => (
                    <th key={col.id} style={{ textAlign: 'center' }}>
                      <div>{col.title}</div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 500, color: '#94a3b8' }}>
                        {col.maxMarks}
                      </div>
                    </th>
                  ))}
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr
                    key={row.subjectId}
                    className="gradebook-row"
                    onClick={() => setSelectedRow(row)}
                  >
                    <td>{idx + 1}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{row.name}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {row.code}
                      </div>
                    </td>
                    {gradebook.columns.map((col) => {
                      const val = row.marksByQuizId[col.id];
                      return (
                        <td key={col.id} style={{ textAlign: 'center', fontWeight: val !== undefined && val !== null ? 700 : 400, color: val !== undefined && val !== null ? 'var(--text)' : '#94a3b8' }}>
                          {val !== undefined && val !== null ? val : '—'}
                        </td>
                      );
                    })}
                    <td style={{ textAlign: 'right', fontWeight: 800 }}>
                      {row.gradedCount > 0 ? `${row.obtainedMarks} / ${row.maxMarks}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right-side Slide-Over Subject Detail Drawer (Aurora Gradebook style) */}
      {selectedRow && (
        <div className="drawer-backdrop" onClick={() => setSelectedRow(null)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between">
              <div>
                <h3 style={{ margin: 0 }}>{selectedRow.name}</h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {selectedRow.code}
                </div>
              </div>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setSelectedRow(null)}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: '14px',
                padding: '1.1rem',
                background: '#f8fafc'
              }}
            >
              <div className="kpi-label">Total Marks</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', margin: '0.2rem 0 0.6rem' }}>
                <span style={{ fontSize: '2rem', fontWeight: 800 }}>
                  {selectedRow.obtainedMarks}
                </span>
                <span style={{ fontSize: '1rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  / {selectedRow.maxMarks}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${selectedRow.percentage >= 50 ? 'success' : ''}`}
                  style={{ width: `${Math.min(100, selectedRow.percentage)}%` }}
                />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.45rem' }}>
                {selectedRow.obtainedMarks} of {selectedRow.maxMarks} marks obtained •{' '}
                {selectedRow.gradedCount} of {selectedRow.totalAssessments} assessments graded
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Assessment</th>
                    <th style={{ textAlign: 'right' }}>Max</th>
                    <th style={{ textAlign: 'right' }}>Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRow.assessments.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No assessments assigned yet.
                      </td>
                    </tr>
                  ) : (
                    selectedRow.assessments.map((a) => (
                      <tr key={a.quizConfigId}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{a.title}</div>
                          {a.terminatedForCheating && (
                            <span className="badge badge-hard" style={{ marginTop: '0.2rem' }}>
                              Terminated ({a.violationCount} warnings)
                            </span>
                          )}
                          {a.modifiedByAdmin && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--primary)' }}>
                              Updated by faculty{a.adminRemark ? `: ${a.adminRemark}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                          {a.maxMarks}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800 }}>
                          {a.marks !== null && a.marks !== undefined ? a.marks : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="drawer-grand-total">
              <span>GRAND TOTAL</span>
              <span>
                {selectedRow.obtainedMarks} / {selectedRow.maxMarks}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentGradebookPage;
