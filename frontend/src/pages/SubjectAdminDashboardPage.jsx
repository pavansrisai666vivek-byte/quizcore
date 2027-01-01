import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

const SubjectAdminDashboardPage = () => {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);

  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [defaultDifficulty, setDefaultDifficulty] = useState('medium');
  const [csvFile, setCsvFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadReport, setUploadReport] = useState(null);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    try {
      const res = await api.get('/subject-admin/dashboard');
      const data = res.data.data;
      setDashboard(data);

      if (data.subjects?.length > 0 && !selectedSubjectId) {
        const firstSub = data.subjects[0];
        setSelectedSubjectId(String(firstSub.id));
        if (firstSub.categories?.length > 0) {
          setSelectedCategoryId(String(firstSub.categories[0].id));
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load Subject Admin portal.'));
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const currentSubject = dashboard?.subjects?.find(
    (s) => String(s.id) === String(selectedSubjectId)
  );
  const availableCategories = currentSubject?.categories || [];

  const handleSubjectChange = (nextSubId) => {
    setSelectedSubjectId(nextSubId);
    const sub = dashboard?.subjects?.find((s) => String(s.id) === String(nextSubId));
    setSelectedCategoryId(sub?.categories?.[0] ? String(sub.categories[0].id) : '');
  };

  const handleDownloadTemplate = async () => {
    setError('');
    try {
      const params = new URLSearchParams();
      if (selectedSubjectId) params.set('subjectId', selectedSubjectId);
      if (selectedCategoryId) params.set('categoryId', selectedCategoryId);

      const res = await api.get(`/subject-admin/csv/template?${params.toString()}`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `questions_template.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to download CSV template.'));
    }
  };

  const handleDirectCsvUpload = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setUploadReport(null);

    if (!csvFile) {
      setError('Please choose a CSV file to upload.');
      return;
    }
    if (!selectedSubjectId) {
      setError('Please select a target subject.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      formData.append('subjectId', selectedSubjectId);
      if (selectedCategoryId) formData.append('categoryId', selectedCategoryId);
      formData.append('difficulty', defaultDifficulty);

      const res = await api.post('/subject-admin/csv/import-questions', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const report = res.data.data;
      setUploadReport(report);
      if (report.importedCount === 0 && report.failedCount > 0) {
        setError(
          `No questions were published (${report.failedCount} of ${report.totalRows} rows rejected). Check the error reasons below and try again.`
        );
      } else {
        setMessage(res.data.message);
      }
      setCsvFile(null);
      loadDashboard();
    } catch (err) {
      setError(getErrorMessage(err, 'CSV upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const totals = dashboard?.totals || {
    totalQuestions: 0,
    publishedQuestions: 0,
    hiddenQuestions: 0
  };
  const diff = dashboard?.difficultyBreakdown || { easy: 0, medium: 0, hard: 0 };

  return (
    <div>
      <div
        className="card"
        style={{
          background: 'linear-gradient(125deg, #18181b 0%, #14532d 70%, #c2410c 140%)',
          color: '#faf7f2',
          border: 'none'
        }}
      >
        <div className="flex-between">
          <div>
            <h2 style={{ color: '#faf7f2', marginBottom: '0.35rem' }}>
              Welcome, {user?.name}
            </h2>
            <p style={{ color: '#e7e5e4', margin: 0, fontSize: '0.92rem' }}>
              Upload CSV question files directly for your assigned subjects. Valid questions appear immediately in student assessments.
            </p>
          </div>
          <Link
            to="/subject-admin/questions"
            className="btn"
            style={{ background: '#faf7f2', color: '#14532d' }}
          >
            My Questions: {totals.totalQuestions}
          </Link>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Assigned Subjects</div>
          <div className="kpi-value">{dashboard?.subjects?.length || 0}</div>
        </div>
        <div className="kpi-card kpi-success">
          <div className="kpi-label">Published Questions</div>
          <div className="kpi-value">{totals.publishedQuestions}</div>
        </div>
        <div className="kpi-card kpi-warning">
          <div className="kpi-label">Hidden Drafts</div>
          <div className="kpi-value">{totals.hiddenQuestions}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Difficulty Mix</div>
          <div className="kpi-value" style={{ fontSize: '1.1rem', paddingTop: '0.35rem' }}>
            E:{diff.easy} • M:{diff.medium} • H:{diff.hard}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>Upload Questions CSV</h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Upload a CSV file to publish questions directly to students without manual typing.
            </p>
          </div>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={handleDownloadTemplate}
            disabled={!selectedSubjectId}
          >
            Download Sample CSV
          </button>
        </div>

        <form onSubmit={handleDirectCsvUpload}>
          <div className="grid-3">
            <div className="form-group">
              <label htmlFor="sa-sub">Target Subject</label>
              <select
                id="sa-sub"
                value={selectedSubjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                required
              >
                {(dashboard?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} – ` : ''}{s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="sa-cat">Topic</label>
              <select
                id="sa-cat"
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
              >
                <option value="">General</option>
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="sa-diff">Default Difficulty</label>
              <select
                id="sa-diff"
                value={defaultDifficulty}
                onChange={(e) => setDefaultDifficulty(e.target.value)}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <div
            style={{
              border: '2px dashed #c2410c',
              borderRadius: '10px',
              padding: '1.35rem',
              background: '#faf7f2',
              marginBottom: '1rem'
            }}
          >
            <label htmlFor="sa-csv-file" style={{ display: 'block', fontWeight: 700, marginBottom: '0.5rem' }}>
              Select CSV File
            </label>
            <input
              id="sa-csv-file"
              type="file"
              accept=".csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
            />
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
              Columns: <code>question,optionA,optionB,optionC,optionD,correctAnswer,difficulty</code>
            </div>
          </div>

          <button type="submit" disabled={uploading || !selectedSubjectId}>
            {uploading ? 'Uploading & Publishing...' : 'Upload & Publish Questions'}
          </button>
        </form>

        {uploadReport && (
          <div style={{ marginTop: '1.25rem' }}>
            <div className={`alert ${uploadReport.importedCount > 0 ? 'alert-info' : 'alert-error'}`}>
              Total rows: {uploadReport.totalRows} • Published: <strong>{uploadReport.importedCount}</strong> • Rejected: <strong>{uploadReport.failedCount}</strong>
            </div>
            {uploadReport.failedRows?.length > 0 && (
              <div className="table-wrap" style={{ marginTop: '0.75rem' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Row #</th>
                      <th>Reason Rejected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploadReport.failedRows.map((row, idx) => (
                      <tr key={idx}>
                        <td><strong>Row {row.lineNumber}</strong></td>
                        <td>{Array.isArray(row.errors) ? row.errors.join(' • ') : String(row.errors)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3>My Assigned Subjects</h3>
        {!dashboard?.subjects?.length ? (
          <div className="alert alert-info">
            No subjects are currently assigned to your account. Contact the Main Admin.
          </div>
        ) : (
          <div className="grid-2">
            {dashboard.subjects.map((sub) => (
              <div
                key={sub.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '1rem'
                }}
              >
                <div className="flex-between" style={{ marginBottom: '0.35rem' }}>
                  <strong>{sub.code ? `${sub.code} – ` : ''}{sub.name}</strong>
                  <span className="badge badge-easy">{sub.publishedQuestions} live</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {sub.description || 'Assigned subject'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SubjectAdminDashboardPage;
