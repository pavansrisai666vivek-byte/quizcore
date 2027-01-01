import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const formatSize = (bytes) => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
};

const SubjectAdminSyllabusPage = () => {
  const [subjects, setSubjects] = useState([]);
  const [syllabi, setSyllabi] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [dashRes, syRes] = await Promise.all([
        api.get('/subject-admin/dashboard'),
        api.get('/syllabus')
      ]);
      const subs = dashRes.data.data?.subjects || [];
      setSubjects(subs);
      setSyllabi(syRes.data.data || []);
      if (subs.length > 0 && !subjectId) {
        setSubjectId(String(subs[0].id));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load syllabus.'));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!pdfFile) {
      setError('Please select a PDF file to upload.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', pdfFile);
      formData.append('subjectId', subjectId);
      formData.append('title', title);

      await api.post('/syllabus', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setMessage('Syllabus PDF uploaded and published for students.');
      setTitle('');
      setPdfFile(null);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload syllabus PDF.'));
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPdf = async (row) => {
    try {
      const res = await api.get(`/syllabus/${row.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to open PDF.'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this syllabus PDF?')) return;
    setError('');
    try {
      await api.delete(`/syllabus/${id}`);
      setMessage('Syllabus deleted.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete syllabus.'));
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h2 style={{ marginBottom: '0.2rem' }}>Syllabus Management</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Upload PDF syllabus documents for your assigned subjects. Students can immediately view and download them.
        </p>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <h3>Upload Syllabus PDF</h3>
        <form onSubmit={handleUpload}>
          <div className="grid-2">
            <div className="form-group">
              <label htmlFor="sy-sub">Subject</label>
              <select
                id="sy-sub"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} – ` : ''}{s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="sy-title">Syllabus Title</label>
              <input
                id="sy-title"
                type="text"
                placeholder="e.g. Complete Term Syllabus"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
          </div>

          <div
            style={{
              border: '2px dashed #c2410c',
              borderRadius: '10px',
              padding: '1.25rem',
              background: '#faf7f2',
              marginBottom: '1rem'
            }}
          >
            <label htmlFor="sy-file" style={{ fontWeight: 700, display: 'block', marginBottom: '0.4rem' }}>
              Select PDF File
            </label>
            <input
              id="sy-file"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
            />
          </div>

          <button type="submit" disabled={uploading || !subjectId}>
            {uploading ? 'Uploading PDF...' : 'Upload Syllabus PDF'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>Uploaded Syllabi</h3>
        {syllabi.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No syllabus PDFs uploaded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Subject</th>
                  <th>File</th>
                  <th>Size</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {syllabi.map((sy) => (
                  <tr key={sy.id}>
                    <td><strong>{sy.title}</strong></td>
                    <td>{sy.subject_name}</td>
                    <td>{sy.original_filename}</td>
                    <td>{formatSize(sy.file_size)}</td>
                    <td>
                      <div className="flex-row">
                        <button
                          type="button"
                          className="btn-sm btn-secondary"
                          onClick={() => handleOpenPdf(sy)}
                        >
                          View PDF
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => handleDelete(sy.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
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

export default SubjectAdminSyllabusPage;
