import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const AdminTaxonomyPage = () => {
  const [subjects, setSubjects] = useState([]);
  const [categories, setCategories] = useState([]);

  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', description: '' });
  const [categoryForm, setCategoryForm] = useState({
    subject_id: '',
    name: '',
    description: ''
  });

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [subRes, catRes] = await Promise.all([
        api.get('/subjects'),
        api.get('/categories')
      ]);
      const subs = subRes.data.data || [];
      setSubjects(subs);
      setCategories(catRes.data.data || []);
      if (subs.length > 0 && !categoryForm.subject_id) {
        setCategoryForm((prev) => ({ ...prev, subject_id: String(subs[0].id) }));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load subjects.'));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/subjects', subjectForm);
      setSubjectForm({ code: '', name: '', description: '' });
      setMessage('Subject created successfully.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create subject.'));
    }
  };

  const handleDeleteSubject = async (id) => {
    if (!window.confirm('Delete this subject and all its topics, quizzes, and syllabus?')) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/subjects/${id}`);
      setMessage('Subject deleted.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete subject.'));
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/categories', {
        subject_id: Number(categoryForm.subject_id),
        name: categoryForm.name,
        description: categoryForm.description
      });
      setCategoryForm((prev) => ({ ...prev, name: '', description: '' }));
      setMessage('Topic added successfully.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add topic.'));
    }
  };

  const handleDeleteCategory = async (id) => {
    setError('');
    setMessage('');
    try {
      await api.delete(`/categories/${id}`);
      setMessage('Topic deleted.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete topic.'));
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h2 style={{ marginBottom: '0.2rem' }}>Subjects &amp; Topics</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Create the subjects students will study and optionally organize topics under each subject.
        </p>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h3>Add Subject</h3>
          <form onSubmit={handleCreateSubject}>
            <div className="grid-2">
              <div className="form-group">
                <label htmlFor="sub-code">Subject Code</label>
                <input
                  id="sub-code"
                  type="text"
                  placeholder="e.g. CS209"
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label htmlFor="sub-name">Subject Name</label>
                <input
                  id="sub-name"
                  type="text"
                  placeholder="e.g. Data Structures"
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="sub-desc">Description</label>
              <input
                id="sub-desc"
                type="text"
                placeholder="Brief subject description"
                value={subjectForm.description}
                onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })}
              />
            </div>
            <button type="submit">Add Subject</button>
          </form>
        </div>

        <div className="card">
          <h3>Add Topic</h3>
          <form onSubmit={handleCreateCategory}>
            <div className="form-group">
              <label htmlFor="cat-sub">Subject</label>
              <select
                id="cat-sub"
                value={categoryForm.subject_id}
                onChange={(e) => setCategoryForm({ ...categoryForm, subject_id: e.target.value })}
                required
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} – ` : ''}{s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="cat-name">Topic Name</label>
              <input
                id="cat-name"
                type="text"
                placeholder="e.g. Unit 1"
                value={categoryForm.name}
                onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="cat-desc">Description</label>
              <input
                id="cat-desc"
                type="text"
                placeholder="Optional topic notes"
                value={categoryForm.description}
                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
              />
            </div>
            <button type="submit" disabled={subjects.length === 0}>
              Add Topic
            </button>
          </form>
        </div>
      </div>

      <div className="card">
        <h3>All Subjects</h3>
        {subjects.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No subjects created yet. Add your first subject above.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Subject Name</th>
                  <th>Description</th>
                  <th>Topics</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id}>
                    <td><span className="badge badge-student">{s.code || `SUB${s.id}`}</span></td>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.description || '—'}</td>
                    <td>{s.categoryCount}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        onClick={() => handleDeleteSubject(s.id)}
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
      </div>

      {categories.length > 0 && (
        <div className="card">
          <h3>Topics</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Topic Name</th>
                  <th>Description</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>{c.subject_name}</td>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.description || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        onClick={() => handleDeleteCategory(c.id)}
                      >
                        Delete
                      </button>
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

export default AdminTaxonomyPage;
