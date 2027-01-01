import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const SubjectAdminQuestionsPage = () => {
  const [subjects, setSubjects] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 0 });

  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('all');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAssignedSubjects = async () => {
    try {
      const res = await api.get('/subject-admin/dashboard');
      setSubjects(res.data.data?.subjects || []);
    } catch {
      // handled elsewhere
    }
  };

  const loadQuestions = async (page = 1) => {
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (filterSubject) params.set('subjectId', filterSubject);
      if (filterDifficulty !== 'all') params.set('difficulty', filterDifficulty);

      const res = await api.get(`/questions?${params.toString()}`);
      setQuestions(res.data.data || []);
      setMeta(res.data.meta || { total: 0, page: 1, totalPages: 0 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load your subject questions.'));
    }
  };

  useEffect(() => {
    loadAssignedSubjects();
    loadQuestions(1);
  }, []);

  const toggleActive = async (q) => {
    setError('');
    setMessage('');
    try {
      await api.patch(`/questions/${q._id}`, { isActive: !q.isActive });
      setMessage(
        `Question ${!q.isActive ? 'published to students' : 'hidden from students'}.`
      );
      loadQuestions(meta.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update question visibility.'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this question from MongoDB?')) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/questions/${id}`);
      setMessage('Question deleted successfully.');
      loadQuestions(meta.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete question.'));
    }
  };

  const handleExportCsv = async () => {
    setError('');
    try {
      const params = new URLSearchParams();
      if (filterSubject) params.set('subjectId', filterSubject);
      if (filterDifficulty !== 'all') params.set('difficulty', filterDifficulty);

      const res = await api.get(
        `/subject-admin/csv/export-questions?${params.toString()}`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'my-subject-questions.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to export CSV.'));
    }
  };

  const subjectNameMap = new Map(subjects.map((s) => [s.id, s.name]));

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.2rem' }}>My Subject Questions ({meta.total})</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Strictly isolated to your assigned subject(s). Questions from other Subject Admins cannot be accessed here.
          </p>
        </div>
        <div className="flex-row">
          <button type="button" className="btn-secondary" onClick={handleExportCsv}>
            Export My Questions (CSV)
          </button>
          <Link to="/subject-admin" className="btn">
            + Upload CSV File
          </Link>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="grid-4" style={{ marginBottom: '1rem' }}>
          <input
            type="text"
            placeholder="Search your questions..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
          >
            <option value="">All My Assigned Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value)}
          >
            <option value="all">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <button type="button" onClick={() => loadQuestions(1)}>
            Apply Filters
          </button>
        </div>

        {questions.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>
            No questions found. Upload a CSV file from the Subject Admin Portal to add questions.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Question</th>
                  <th>Subject</th>
                  <th>Level</th>
                  <th>Correct Option</th>
                  <th>Student Visibility</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {questions.map((q) => (
                  <tr key={q._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{q.question}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {q.options.join(' • ')}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-student">
                        {subjectNameMap.get(q.subjectId) || `Subject #${q.subjectId}`}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${q.difficulty || 'medium'}`}>
                        {q.difficulty || 'medium'}
                      </span>
                    </td>
                    <td>Option {q.correctAnswer + 1}</td>
                    <td>
                      <button
                        type="button"
                        className={`btn-sm ${q.isActive !== false ? 'btn-success' : 'btn-ghost'}`}
                        onClick={() => toggleActive(q)}
                      >
                        {q.isActive !== false ? 'Published' : 'Hidden'}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        onClick={() => handleDelete(q._id)}
                      >
                        Delete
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
            <button
              type="button"
              className="btn-sm"
              disabled={meta.page <= 1}
              onClick={() => loadQuestions(meta.page - 1)}
            >
              Prev
            </button>
            <span>
              Page {meta.page} of {meta.totalPages}
            </span>
            <button
              type="button"
              className="btn-sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => loadQuestions(meta.page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubjectAdminQuestionsPage;
