import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  assignedSubjects: [],
  isActive: true
};

const AdminSubjectAdminsPage = () => {
  const [subjectAdmins, setSubjectAdmins] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setError('');
    try {
      const [admRes, subRes] = await Promise.all([
        api.get('/admin/subject-admins'),
        api.get('/subjects')
      ]);
      setSubjectAdmins(admRes.data.data || []);
      setSubjects(subRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load Subject Admins.'));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleSubjectSelection = (subjectId) => {
    setForm((prev) => {
      const exists = prev.assignedSubjects.includes(subjectId);
      return {
        ...prev,
        assignedSubjects: exists
          ? prev.assignedSubjects.filter((id) => id !== subjectId)
          : [...prev.assignedSubjects, subjectId]
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (form.assignedSubjects.length === 0) {
      setError('Please assign at least one subject to this Subject Admin.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const payload = {
          name: form.name,
          assignedSubjects: form.assignedSubjects,
          isActive: form.isActive
        };
        if (form.password.trim()) {
          payload.password = form.password;
        }
        await api.put(`/admin/subject-admins/${editingId}`, payload);
        setMessage('Subject Admin updated successfully.');
      } else {
        await api.post('/admin/subject-admins', form);
        setMessage(
          `Subject Admin "${form.email}" created! They can now log in and upload CSV questions for their assigned subject(s).`
        );
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save Subject Admin.'));
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (adm) => {
    setEditingId(adm._id);
    setForm({
      name: adm.name,
      email: adm.email,
      password: '',
      assignedSubjects: (adm.assignedSubjects || []).map(Number),
      isActive: adm.isActive !== false
    });
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleStatus = async (adm) => {
    setError('');
    setMessage('');
    try {
      const res = await api.patch(`/admin/subject-admins/${adm._id}/toggle`);
      setMessage(res.data.message);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update Subject Admin status.'));
    }
  };

  const handleDelete = async (adm) => {
    if (!window.confirm(`Remove Subject Admin "${adm.name}" (${adm.email})?`)) {
      return;
    }
    setError('');
    setMessage('');
    try {
      await api.delete(`/admin/subject-admins/${adm._id}`);
      setMessage(`Subject Admin "${adm.email}" removed.`);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete Subject Admin.'));
    }
  };

  const activeCount = subjectAdmins.filter((a) => a.isActive !== false).length;

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.2rem' }}>Subject Admins Management</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Main Admin controls who can be a Subject Admin and which subjects they can manage.
            Each Subject Admin can only upload CSV questions for their assigned subject(s).
          </p>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
        <div className="kpi-card">
          <div className="kpi-label">Total Subject Admins</div>
          <div className="kpi-value">{subjectAdmins.length}</div>
          <div className="kpi-sub">Assigned departmental admins</div>
        </div>
        <div className="kpi-card kpi-success">
          <div className="kpi-label">Active Access</div>
          <div className="kpi-value">{activeCount}</div>
          <div className="kpi-sub">Authorized to upload CSVs</div>
        </div>
        <div className="kpi-card kpi-warning">
          <div className="kpi-label">Revoked / Suspended</div>
          <div className="kpi-value">{subjectAdmins.length - activeCount}</div>
          <div className="kpi-sub">Login &amp; API access blocked</div>
        </div>
      </div>

      <div className="card">
        <h3>
          {editingId ? 'Edit Subject Admin Permissions' : 'Appoint New Subject Admin'}
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="grid-3">
            <div className="form-group">
              <label htmlFor="sa-name">Full Name</label>
              <input
                id="sa-name"
                type="text"
                placeholder="Prof. Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="sa-email">Email Address</label>
              <input
                id="sa-email"
                type="email"
                placeholder="dbms.admin@quizcore.edu"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled={Boolean(editingId)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="sa-pass">
                {editingId ? 'New Password (leave blank to keep)' : 'Initial Password (min 6 chars)'}
              </label>
              <input
                id="sa-pass"
                type="password"
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={!editingId}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Assign Subjects</label>
            {subjects.length === 0 ? (
              <div className="alert alert-info">
                Create subjects first in <strong>Subjects &amp; Categories</strong>.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: '0.65rem',
                  marginTop: '0.4rem'
                }}
              >
                {subjects.map((sub) => {
                  const checked = form.assignedSubjects.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className={`option-card ${checked ? 'selected' : ''}`}
                      style={{ marginBottom: 0 }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubjectSelection(sub.id)}
                        style={{ width: 'auto' }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                          #{sub.id} {sub.name}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {sub.categoryCount} categories
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex-between">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                style={{ width: 'auto' }}
              />
              Allow login and CSV upload access
            </label>

            <div className="flex-row">
              <button type="submit" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : 'Create Subject Admin'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Appointed Subject Admins ({subjectAdmins.length})</h3>
        </div>
        {subjectAdmins.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>
            No Subject Admins appointed yet. Use the form above to assign a Subject Admin to a subject.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject Admin</th>
                  <th>Assigned Subjects</th>
                  <th>Managed Qs</th>
                  <th>Access Status</th>
                  <th>Controls</th>
                </tr>
              </thead>
              <tbody>
                {subjectAdmins.map((adm) => (
                  <tr key={adm._id}>
                    <td>
                      <strong>{adm.name}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {adm.email}
                      </div>
                    </td>
                    <td>
                      <div className="flex-row">
                        {(adm.assignedSubjectDetails || []).map((s) => (
                          <span key={s.id} className="badge badge-student">
                            {s.name} ({s.publishedCount}/{s.total || s.questionCount})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td><strong>{adm.totalManagedQuestions}</strong></td>
                    <td>
                      <span
                        className={`badge ${
                          adm.isActive !== false ? 'badge-easy' : 'badge-hard'
                        }`}
                      >
                        {adm.isActive !== false ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td>
                      <div className="flex-row">
                        <button
                          type="button"
                          className={`btn-sm ${
                            adm.isActive !== false ? 'btn-ghost' : 'btn-success'
                          }`}
                          onClick={() => handleToggleStatus(adm)}
                        >
                          {adm.isActive !== false ? 'Suspend' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-secondary"
                          onClick={() => startEdit(adm)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => handleDelete(adm)}
                        >
                          Remove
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

export default AdminSubjectAdminsPage;
