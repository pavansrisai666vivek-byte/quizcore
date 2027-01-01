import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const EMPTY_FORM = {
  question: '',
  option0: '',
  option1: '',
  option2: '',
  option3: '',
  correctAnswer: 0,
  difficulty: 'medium',
  isActive: true,
  subjectId: 1,
  categoryId: 1
};

const EMPTY_QUIZ_FORM = {
  title: '',
  subject_id: '',
  category_id: '',
  difficulty: 'all',
  duration_minutes: 10,
  question_limit: 10,
  pass_percentage: 40,
  is_random: true,
  is_active: true
};

const AdminQuestionsPage = () => {
  const [activeTab, setActiveTab] = useState('bank');

  const [subjects, setSubjects] = useState([]);
  const [categories, setCategories] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 0 });
  const [quizConfigs, setQuizConfigs] = useState([]);

  // Filters & Random preview
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('all');
  const [filterActive, setFilterActive] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [randomMode, setRandomMode] = useState(false);

  // Reusable question selection for creating a custom quiz
  const [selectedQuestionIds, setSelectedQuestionIds] = useState([]);

  // Question Create / Edit state
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);

  // Timed Quiz Config form
  const [quizForm, setQuizForm] = useState(EMPTY_QUIZ_FORM);

  // Bulk Import / Export
  const [csvFile, setCsvFile] = useState(null);
  const [csvReport, setCsvReport] = useState(null);
  const [jsonFile, setJsonFile] = useState(null);
  const [exportFiles, setExportFiles] = useState([]);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadTaxonomy = async () => {
    try {
      const [subRes, catRes, cfgRes] = await Promise.all([
        api.get('/subjects'),
        api.get('/categories'),
        api.get('/quizzes/configs')
      ]);
      setSubjects(subRes.data.data || []);
      setCategories(catRes.data.data || []);
      setQuizConfigs(cfgRes.data.data || []);
    } catch {
      // handled elsewhere
    }
  };

  const loadQuestions = async (page = 1, useRandom = randomMode) => {
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10', sort });
      if (search.trim()) params.set('search', search.trim());
      if (filterSubject) params.set('subjectId', filterSubject);
      if (filterDifficulty !== 'all') params.set('difficulty', filterDifficulty);
      if (filterActive !== '') params.set('isActive', filterActive);
      if (useRandom) params.set('random', 'true');

      const res = await api.get(`/questions?${params.toString()}`);
      setQuestions(res.data.data || []);
      setMeta(res.data.meta || { total: 0, page: 1, totalPages: 0 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch questions.'));
    }
  };

  const loadExportFiles = async () => {
    try {
      const res = await api.get('/admin/files/exports');
      setExportFiles(res.data.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadTaxonomy();
    loadQuestions(1, false);
    loadExportFiles();
  }, []);

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const payload = {
      question: form.question,
      options: [form.option0, form.option1, form.option2, form.option3],
      correctAnswer: Number(form.correctAnswer),
      difficulty: form.difficulty,
      isActive: Boolean(form.isActive),
      subjectId: Number(form.subjectId),
      categoryId: Number(form.categoryId)
    };

    try {
      if (editingId) {
        await api.put(`/questions/${editingId}`, payload);
        setMessage('Question updated in MongoDB.');
      } else {
        await api.post('/questions', payload);
        setMessage('Question created in MongoDB and published for students.');
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      loadQuestions(meta.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save question.'));
    }
  };

  const toggleQuestionActive = async (q) => {
    setError('');
    try {
      await api.patch(`/questions/${q._id}`, { isActive: !q.isActive });
      setMessage(`Question ${!q.isActive ? 'published to' : 'hidden from'} students.`);
      loadQuestions(meta.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update question visibility.'));
    }
  };

  const toggleSelectQuestion = (id) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const startEdit = (q) => {
    setEditingId(q._id);
    setForm({
      question: q.question,
      option0: q.options[0] || '',
      option1: q.options[1] || '',
      option2: q.options[2] || '',
      option3: q.options[3] || '',
      correctAnswer: q.correctAnswer,
      difficulty: q.difficulty || 'medium',
      isActive: q.isActive !== false,
      subjectId: q.subjectId,
      categoryId: q.categoryId
    });
    setActiveTab('bank');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    setError('');
    setMessage('');
    try {
      await api.delete(`/questions/${id}`);
      setMessage('Question deleted from MongoDB.');
      loadQuestions(meta.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete question.'));
    }
  };

  const handleCreateQuizConfig = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/quizzes/configs', {
        ...quizForm,
        subject_id: quizForm.subject_id ? Number(quizForm.subject_id) : null,
        category_id: quizForm.category_id ? Number(quizForm.category_id) : null,
        duration_minutes: Number(quizForm.duration_minutes),
        question_limit: Number(quizForm.question_limit),
        pass_percentage: Number(quizForm.pass_percentage),
        question_ids: selectedQuestionIds
      });
      setMessage(
        `Timed quiz "${quizForm.title}" created (${quizForm.duration_minutes} min) with ${
          selectedQuestionIds.length > 0
            ? `${selectedQuestionIds.length} pinned reusable questions`
            : 'dynamic question pool'
        }.`
      );
      setQuizForm(EMPTY_QUIZ_FORM);
      setSelectedQuestionIds([]);
      loadTaxonomy();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create timed quiz.'));
    }
  };

  const toggleQuizConfigActive = async (cfg) => {
    setError('');
    try {
      await api.put(`/quizzes/configs/${cfg.id}`, { is_active: !cfg.is_active });
      loadTaxonomy();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to toggle quiz status.'));
    }
  };

  const deleteQuizConfig = async (id) => {
    setError('');
    try {
      await api.delete(`/quizzes/configs/${id}`);
      loadTaxonomy();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete quiz configuration.'));
    }
  };

  const handleCsvImport = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setError('Select a CSV file first.');
      return;
    }
    setError('');
    setMessage('');
    setCsvReport(null);
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      formData.append('subjectId', String(form.subjectId));
      formData.append('categoryId', String(form.categoryId));
      formData.append('difficulty', form.difficulty);

      const res = await api.post('/admin/csv/import-questions', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const r = res.data.data;
      setCsvReport(r);
      setMessage(
        `Bulk CSV stream import: ${r.importedCount} valid questions added for students, ${r.failedCount} invalid rows flagged.`
      );
      setCsvFile(null);
      loadQuestions(1);
    } catch (err) {
      setError(getErrorMessage(err, 'CSV import failed.'));
    }
  };

  const downloadCsvTemplate = () => {
    const template =
      'question,optionA,optionB,optionC,optionD,correctAnswer,difficulty\n' +
      '"What does HTTP 401 status code represent?",Success,Unauthorized,Forbidden,Not Found,1,easy\n' +
      '"Which Node.js stream handles backpressure via pipe()?",Buffer,EventEmitter,Readable/Writable,Cluster,2,medium\n';
    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'quizcore_questions_template.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportQuestionsCsv = async () => {
    setError('');
    try {
      const response = await api.get('/admin/csv/export-questions', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'quizcore-questions.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setMessage('Streamed CSV question bank export downloaded.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to export CSV questions.'));
    }
  };

  const handleJsonExport = async () => {
    setError('');
    setMessage('');
    try {
      const res = await api.post('/admin/files/export-questions', {});
      setMessage(`Exported ${res.data.data.count} questions to ${res.data.data.fileName}.`);
      loadExportFiles();
    } catch (err) {
      setError(getErrorMessage(err, 'JSON export failed.'));
    }
  };

  const handleJsonImport = async (e) => {
    e.preventDefault();
    if (!jsonFile) {
      setError('Select a JSON file first.');
      return;
    }
    setError('');
    setMessage('');
    try {
      const formData = new FormData();
      formData.append('file', jsonFile);
      const res = await api.post('/admin/files/import-questions', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const r = res.data.data;
      setMessage(
        `JSON import: ${r.importedCount} imported for students, ${r.invalidCount} invalid out of ${r.totalRecords}.`
      );
      setJsonFile(null);
      loadQuestions(1);
    } catch (err) {
      setError(getErrorMessage(err, 'JSON import failed.'));
    }
  };

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.2rem' }}>Question Bank, Timed Quizzes &amp; Bulk I/O</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Admin controls all questions, difficulty levels, exam timers, and bulk CSV/JSON imports exposed to students.
          </p>
        </div>
        {selectedQuestionIds.length > 0 && (
          <button type="button" className="btn-success" onClick={() => setActiveTab('quizzes')}>
            Reuse {selectedQuestionIds.length} Selected Questions in Timed Quiz
          </button>
        )}
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'bank' ? 'active' : ''}`}
          onClick={() => setActiveTab('bank')}
        >
          Question Bank ({meta.total})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'quizzes' ? 'active' : ''}`}
          onClick={() => setActiveTab('quizzes')}
        >
          Timed Exam Controller ({quizConfigs.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'bulk' ? 'active' : ''}`}
          onClick={() => setActiveTab('bulk')}
        >
          Bulk Import &amp; Export (CSV / JSON)
        </button>
      </div>

      {/* TAB 1: QUESTION BANK */}
      {activeTab === 'bank' && (
        <div>
          <div className="card">
            <h3>{editingId ? 'Edit Question' : 'Add Question to Bank'}</h3>
            <form onSubmit={handleSaveQuestion}>
              <div className="form-group">
                <label htmlFor="q-text">Question Text (min 10 chars)</label>
                <input
                  id="q-text"
                  type="text"
                  value={form.question}
                  onChange={(e) => setForm({ ...form, question: e.target.value })}
                  required
                />
              </div>

              <div className="grid-2">
                {[0, 1, 2, 3].map((idx) => (
                  <div className="form-group" key={idx}>
                    <label htmlFor={`opt-${idx}`}>Option {idx + 1}</label>
                    <input
                      id={`opt-${idx}`}
                      type="text"
                      value={form[`option${idx}`]}
                      onChange={(e) => setForm({ ...form, [`option${idx}`]: e.target.value })}
                      required
                    />
                  </div>
                ))}
              </div>

              <div className="grid-4">
                <div className="form-group">
                  <label htmlFor="q-correct">Correct Option</label>
                  <select
                    id="q-correct"
                    value={form.correctAnswer}
                    onChange={(e) => setForm({ ...form, correctAnswer: Number(e.target.value) })}
                  >
                    <option value={0}>0 (Option 1)</option>
                    <option value={1}>1 (Option 2)</option>
                    <option value={2}>2 (Option 3)</option>
                    <option value={3}>3 (Option 4)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="q-diff">Difficulty</label>
                  <select
                    id="q-diff"
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="q-sub">Subject (SQLite)</label>
                  <select
                    id="q-sub"
                    value={form.subjectId}
                    onChange={(e) => setForm({ ...form, subjectId: Number(e.target.value) })}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} – {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="q-cat">Category (SQLite)</label>
                  <select
                    id="q-cat"
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                  >
                    {categories
                      .filter((c) => Number(c.subject_id) === Number(form.subjectId))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} – {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex-between">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  Publish to students immediately
                </label>

                <div className="flex-row">
                  <button type="submit">{editingId ? 'Update Question' : 'Create Question'}</button>
                  {editingId && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setEditingId(null);
                        setForm(EMPTY_FORM);
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Manage Questions (Select checkboxes to reuse in a Timed Quiz)</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={randomMode}
                  onChange={(e) => {
                    setRandomMode(e.target.checked);
                    loadQuestions(1, e.target.checked);
                  }}
                  style={{ width: 'auto' }}
                />
                Random Sample ($sample)
              </label>
            </div>

            <div className="grid-4" style={{ marginBottom: '1rem' }}>
              <input
                type="text"
                placeholder="Search question text..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                <option value="">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select value={filterDifficulty} onChange={(e) => setFilterDifficulty(e.target.value)}>
                <option value="all">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <div className="flex-row">
                <select value={filterActive} onChange={(e) => setFilterActive(e.target.value)}>
                  <option value="">All Status</option>
                  <option value="true">Published</option>
                  <option value="false">Hidden</option>
                </select>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="-createdAt">Newest</option>
                  <option value="createdAt">Oldest</option>
                  <option value="difficulty">Difficulty</option>
                  <option value="question">A–Z</option>
                </select>
                <button type="button" onClick={() => loadQuestions(1, randomMode)}>
                  Filter
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Reuse</th>
                    <th>Question</th>
                    <th>Level</th>
                    <th>Status</th>
                    <th>Correct</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((q) => (
                    <tr key={q._id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedQuestionIds.includes(q._id)}
                          onChange={() => toggleSelectQuestion(q._id)}
                          style={{ width: 'auto' }}
                        />
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{q.question}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {q.options.join(' • ')}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${q.difficulty || 'medium'}`}>
                          {q.difficulty || 'medium'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`btn-sm ${q.isActive !== false ? 'btn-success' : 'btn-ghost'}`}
                          onClick={() => toggleQuestionActive(q)}
                        >
                          {q.isActive !== false ? 'Published' : 'Hidden'}
                        </button>
                      </td>
                      <td>Option {q.correctAnswer + 1}</td>
                      <td>
                        <div className="flex-row">
                          <button type="button" className="btn-sm btn-secondary" onClick={() => startEdit(q)}>
                            Edit
                          </button>
                          <button type="button" className="btn-sm btn-danger" onClick={() => handleDelete(q._id)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {meta.totalPages > 1 && !randomMode && (
              <div className="flex-row" style={{ marginTop: '1rem' }}>
                <button type="button" className="btn-sm" disabled={meta.page <= 1} onClick={() => loadQuestions(meta.page - 1)}>
                  Prev
                </button>
                <span>
                  Page {meta.page} of {meta.totalPages}
                </span>
                <button type="button" className="btn-sm" disabled={meta.page >= meta.totalPages} onClick={() => loadQuestions(meta.page + 1)}>
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TIMED EXAM CONTROLLER */}
      {activeTab === 'quizzes' && (
        <div>
          <div className="card">
            <h3>Create Timed Examination (SQLite + Reusable Questions)</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Set duration, pass threshold, and question pool. Selected questions ({selectedQuestionIds.length}) will be pinned &amp; reused in this quiz.
            </p>
            <form onSubmit={handleCreateQuizConfig}>
              <div className="grid-3">
                <div className="form-group">
                  <label htmlFor="qc-title">Exam Title</label>
                  <input
                    id="qc-title"
                    type="text"
                    placeholder="Midterm Backend Assessment"
                    value={quizForm.title}
                    onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="qc-dur">Duration (minutes)</label>
                  <input
                    id="qc-dur"
                    type="number"
                    min="1"
                    max="180"
                    value={quizForm.duration_minutes}
                    onChange={(e) => setQuizForm({ ...quizForm, duration_minutes: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="qc-lim">Question Count</label>
                  <input
                    id="qc-lim"
                    type="number"
                    min="1"
                    max="100"
                    value={quizForm.question_limit}
                    onChange={(e) => setQuizForm({ ...quizForm, question_limit: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="qc-pass">Pass Percentage (%)</label>
                  <input
                    id="qc-pass"
                    type="number"
                    min="1"
                    max="100"
                    value={quizForm.pass_percentage}
                    onChange={(e) => setQuizForm({ ...quizForm, pass_percentage: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="qc-sub">Subject Filter</label>
                  <select
                    id="qc-sub"
                    value={quizForm.subject_id}
                    onChange={(e) => setQuizForm({ ...quizForm, subject_id: e.target.value })}
                  >
                    <option value="">All Subjects</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="qc-diff">Difficulty Filter</label>
                  <select
                    id="qc-diff"
                    value={quizForm.difficulty}
                    onChange={(e) => setQuizForm({ ...quizForm, difficulty: e.target.value })}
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
                      checked={quizForm.is_random}
                      onChange={(e) => setQuizForm({ ...quizForm, is_random: e.target.checked })}
                      style={{ width: 'auto' }}
                    />
                    Random selection
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={quizForm.is_active}
                      onChange={(e) => setQuizForm({ ...quizForm, is_active: e.target.checked })}
                      style={{ width: 'auto' }}
                    />
                    Active for students
                  </label>
                </div>
                <button type="submit">Save Timed Exam</button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3>Configured Timed Examinations</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Subject</th>
                    <th>Duration</th>
                    <th>Questions</th>
                    <th>Pass %</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {quizConfigs.map((cfg) => (
                    <tr key={cfg.id}>
                      <td>
                        <strong>{cfg.title}</strong>
                        {cfg.question_ids?.length > 0 && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--primary)' }}>
                            Uses {cfg.question_ids.length} pinned reusable questions
                          </div>
                        )}
                      </td>
                      <td>{cfg.subject_name || 'All'}</td>
                      <td>{cfg.duration_minutes} min</td>
                      <td>{cfg.question_limit} ({cfg.is_random ? 'Random' : 'Ordered'})</td>
                      <td>{cfg.pass_percentage}%</td>
                      <td>
                        <button
                          type="button"
                          className={`btn-sm ${cfg.is_active ? 'btn-success' : 'btn-ghost'}`}
                          onClick={() => toggleQuizConfigActive(cfg)}
                        >
                          {cfg.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => deleteQuizConfig(cfg.id)}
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
        </div>
      )}

      {/* TAB 3: BULK IMPORT & EXPORT */}
      {activeTab === 'bulk' && (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3>CSV Stream Bulk Import (Module 7)</h3>
              <button type="button" className="btn-sm btn-ghost" onClick={downloadCsvTemplate}>
                Download CSV Template
              </button>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Columns: <code>question,optionA,optionB,optionC,optionD,correctAnswer[,difficulty,subjectId,categoryId]</code>.
              Validates every row via Transform stream and inserts valid questions directly for students.
            </p>
            <form onSubmit={handleCsvImport}>
              <div className="grid-2">
                <div className="form-group">
                  <label htmlFor="csv-sub">Default Subject</label>
                  <select
                    id="csv-sub"
                    value={form.subjectId}
                    onChange={(e) => setForm({ ...form, subjectId: Number(e.target.value) })}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="csv-cat">Default Category</label>
                  <select
                    id="csv-cat"
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                  >
                    {categories
                      .filter((c) => Number(c.subject_id) === Number(form.subjectId))
                      .map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
              </div>
              <div className="flex-row">
                <button type="submit">Stream Import CSV</button>
                <button type="button" className="btn-secondary" onClick={handleExportQuestionsCsv}>
                  Export Question Bank (CSV Stream)
                </button>
              </div>
            </form>

            {csvReport && (
              <div style={{ marginTop: '1rem' }}>
                <div className="alert alert-info">
                  Rows processed: {csvReport.totalRows} • Imported: {csvReport.importedCount} • Invalid rows: {csvReport.failedCount}
                </div>
                {csvReport.failedRows?.length > 0 && (
                  <pre>{JSON.stringify(csvReport.failedRows, null, 2)}</pre>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <h3>JSON File Export &amp; Import (Module 6)</h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Uses Node.js <code>fs.promises</code> and <code>Buffer</code> operations to store and restore question archives.
            </p>
            <div className="flex-row" style={{ marginBottom: '1rem' }}>
              <button type="button" onClick={handleJsonExport}>
                Export Questions to JSON Archive
              </button>
            </div>
            <form onSubmit={handleJsonImport}>
              <div className="form-group">
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => setJsonFile(e.target.files?.[0] || null)}
                />
              </div>
              <button type="submit" className="btn-secondary">
                Import Questions from JSON
              </button>
            </form>

            {exportFiles.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                <strong>Saved Archives in backend/exports/:</strong>
                <ul style={{ fontSize: '0.84rem', color: 'var(--text-muted)', paddingLeft: '1.2rem' }}>
                  {exportFiles.map((f) => (
                    <li key={f.fileName}>
                      {f.fileName} ({f.sizeBytes} bytes)
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminQuestionsPage;
