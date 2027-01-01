import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const formatSize = (bytes) => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
};

const StudentSyllabusPage = () => {
  const [syllabi, setSyllabi] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/syllabus')
      .then((res) => setSyllabi(res.data.data || []))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load syllabus files.')));
  }, []);

  const handleOpenPdf = async (row) => {
    setError('');
    try {
      const res = await api.get(`/syllabus/${row.id}/download`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to open PDF syllabus.'));
    }
  };

  const filtered = syllabi.filter((sy) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      sy.title.toLowerCase().includes(q) ||
      sy.subject_name.toLowerCase().includes(q) ||
      (sy.subject_code && sy.subject_code.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <div className="card">
        <div className="flex-between">
          <div>
            <div className="kpi-label">Academics</div>
            <h2 style={{ margin: '0.15rem 0 0' }}>Course Syllabus</h2>
          </div>
          <div style={{ minWidth: '240px' }}>
            <input
              type="text"
              placeholder="Search subject or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
          No syllabus PDFs have been uploaded by faculty yet.
        </div>
      ) : (
        <div className="grid-3">
          {filtered.map((sy) => (
            <div key={sy.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
              <div className="flex-between">
                <span className="badge badge-student">
                  {sy.subject_code || sy.subject_name}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  PDF • {formatSize(sy.file_size)}
                </span>
              </div>
              <div>
                <h3 style={{ marginBottom: '0.2rem', fontSize: '1.05rem' }}>{sy.title}</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {sy.subject_name}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Uploaded {new Date(sy.created_at).toLocaleDateString()}
                </div>
              </div>
              <button
                type="button"
                style={{ marginTop: 'auto' }}
                onClick={() => handleOpenPdf(sy)}
              >
                View / Download PDF
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudentSyllabusPage;
