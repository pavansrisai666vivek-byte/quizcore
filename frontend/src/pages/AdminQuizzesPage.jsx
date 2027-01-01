import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const EMPTY_FORM = {
  title: '',
  subject_id: '',
  duration_minutes: 10,
  question_limit: 10,
  marks_per_question: 1,
  pass_percentage: 40,
  difficulty: 'all',
  is_random: true,
  is_active: true
};

const AdminQuizzesPage = () => {
  const [subjects, setSubjects] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [subRes, qRes] = await Promise.all([
        api.get('/subjects'),
        api.get('/quizzes/configs')
      ]);
      const subs = subRes.data.data || [];
      setSubjects(subs);
      setQuizzes(qRes.data.data || []);
      if (subs.length > 0 && !form.subject_id) {
        setForm((prev) => ({ ...prev, subject_id: String(subs[0].id) }));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load quizzes.'));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!form.subject_id) {
      setError('Please select a subject for this quiz.');
      return;
    }
    try {
      await api.post('/quizzes/configs', {
        ...form,
        subject_id: Number(form.subject_id),
        duration_minutes: Number(form.duration_minutes),
        question_limit: Number(form.question_limit),
        marks_per_question: Number(form.marks_per_question),
        pass_percentage: Number(form.pass_percentage)
      });
      setMessage(`Quiz "${form.title}" assigned successfully.`);
      setForm((prev) => ({ ...EMPTY_FORM, subject_id: prev.subject_id }));
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create quiz.'));
    }
  };

  const toggleActive = async (qz) => {
    setError('');
    try {
      await api.put(`/quizzes/configs/${qz.id}`, { is_active: !qz.is_active });
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update quiz status.'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this quiz?')) return;
    setError('');
    try {
      await api.delete(`/quizzes/configs/${id}`);
      setMessage('Quiz deleted.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete quiz.'));
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1rem' }}>
        <h2 style={{ marginBottom: '0.2rem' }}>Quizzes</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Assign quizzes to subjects and set duration and marks. Subject Admins upload the questions for each subject.
        </p>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <h3>Create Quiz</h3>
        {subjects.length === 0 ? (
          <div className="alert alert-info">
            Create at least one subject in <strong>Subjects</strong> before assigning a quiz.
          </div>
        ) : (
          <form onSubmit={handleCreate}>
            <div className="grid-3">
              <div className="form-group">
                <label htmlFor="qz-title">Quiz Title</label>
                <input
                  id="qz-title"
                  type="text"
                  placeholder="e.g. Quiz 1"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="qz-sub">Subject</label>
                <select
                  id="qz-sub"
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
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
                <label htmlFor="qz-dur">Duration in Minutes</label>
                <input
                  id="qz-dur"
                  type="number"
                  min="1"
                  max="180"
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="qz-lim">Number of Questions</label>
                <input
                  id="qz-lim"
                  type="number"
                  min="1"
                  max="100"
                  value={form.question_limit}
                  onChange={(e) => setForm({ ...form, question_limit: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="qz-marks">Marks per Question</label>
                <input
                  id="qz-marks"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="100"
                  value={form.marks_per_question}
                  onChange={(e) => setForm({ ...form, marks_per_question: e.target.value })}
                  required
                />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Total marks: {Number(form.question_limit || 0) * Number(form.marks_per_question || 0)}
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="qz-pass">Pass Percentage</label>
                <input
                  id="qz-pass"
                  type="number"
                  min="1"
                  max="100"
                  value={form.pass_percentage}
                  onChange={(e) => setForm({ ...form, pass_percentage: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="qz-diff">Difficulty</label>
                <select
                  id="qz-diff"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                >
                  <option value="all">All Levels</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>
            <div className="flex-between">
              <div className="flex-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.is_random}
                    onChange={(e) => setForm({ ...form, is_random: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  Shuffle random questions
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  Visible to students
                </label>
              </div>
              <button type="submit">Assign Quiz</button>
            </div>
          </form>
        )}
      </div>

      <div className="card">
        <h3>Assigned Quizzes</h3>
        {quizzes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No quizzes assigned yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Quiz Title</th>
                  <th>Subject</th>
                  <th>Duration</th>
                  <th>Questions</th>
                  <th>Marks / Q</th>
                  <th>Total Marks</th>
                  <th>Pass %</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {quizzes.map((qz) => (
                  <tr key={qz.id}>
                    <td><strong>{qz.title}</strong></td>
                    <td>{qz.subject_name || 'Unassigned'}</td>
                    <td>{qz.duration_minutes} min</td>
                    <td>{qz.question_limit}</td>
                    <td>{qz.marks_per_question || 1}</td>
                    <td><strong>{Number(qz.question_limit) * Number(qz.marks_per_question || 1)}</strong></td>
                    <td>{qz.pass_percentage}%</td>
                    <td>
                      <button
                        type="button"
                        className={`btn-sm ${qz.is_active ? 'btn-success' : 'btn-ghost'}`}
                        onClick={() => toggleActive(qz)}
                      >
                        {qz.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        onClick={() => handleDelete(qz.id)}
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
    </div>
  );
};

export default AdminQuizzesPage;
