import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const AdminDashboardPage = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [monitoring, setMonitoring] = useState(null);
  const [auditLogs, setAuditLogs] = useState({ totalEvents: 0, events: [] });
  const [error, setError] = useState('');

  const loadAll = async () => {
    setError('');
    try {
      const [anaRes, monRes, audRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/monitoring'),
        api.get('/admin/audit-logs?lines=40')
      ]);
      setAnalytics(anaRes.data.data);
      setMonitoring(monRes.data.data);
      setAuditLogs(audRes.data.data || { totalEvents: 0, events: [] });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard.'));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const ov = analytics?.overview || {
    totalStudents: 0,
    totalQuestions: 0,
    activeQuestions: 0,
    totalAttempts: 0,
    averageMarks: 0,
    averagePercentage: 0,
    passPercentage: 0
  };

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.2rem' }}>Main Admin Dashboard</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Manage subjects, quizzes, Subject Admins, and monitor student performance and violations.
          </p>
        </div>
        <div className="flex-row">
          <Link to="/admin/taxonomy" className="btn btn-ghost btn-sm">+ Subject</Link>
          <Link to="/admin/quizzes" className="btn btn-ghost btn-sm">+ Quiz</Link>
          <Link to="/admin/subject-admins" className="btn btn-sm">+ Subject Admin</Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          Activity Logs
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'health' ? 'active' : ''}`}
          onClick={() => setActiveTab('health')}
        >
          System Health
        </button>
      </div>

      {activeTab === 'overview' && (
        <div>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Total Students</div>
              <div className="kpi-value">{ov.totalStudents}</div>
            </div>
            <div className="kpi-card kpi-success">
              <div className="kpi-label">Quiz Attempts</div>
              <div className="kpi-value">{ov.totalAttempts}</div>
            </div>
            <div className="kpi-card kpi-warning">
              <div className="kpi-label">Average Score</div>
              <div className="kpi-value">{ov.averagePercentage}%</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Pass Rate</div>
              <div className="kpi-value">{ov.passPercentage}%</div>
            </div>
          </div>

          <div className="card">
            <h3>Subject Performance</h3>
            {!analytics?.subjectPerformance?.length ? (
              <p style={{ color: 'var(--text-muted)' }}>
                Subject performance will appear once students complete quizzes.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {analytics.subjectPerformance.map((s) => (
                  <div key={s.subjectId}>
                    <div className="flex-between" style={{ fontSize: '0.88rem', marginBottom: '0.3rem' }}>
                      <strong>{s.subjectName}</strong>
                      <span>
                        {s.correctCount} / {s.totalAnswered} correct ({s.accuracyPercentage}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${s.accuracyPercentage >= 60 ? 'success' : ''}`}
                        style={{ width: `${s.accuracyPercentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="card">
          <h3>Recent Activity &amp; Security Events</h3>
          {auditLogs.events.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No activity logs recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Event</th>
                    <th>User</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.events.map((ev, idx) => (
                    <tr key={idx}>
                      <td style={{ whiteSpace: 'nowrap' }}>{new Date(ev.timestamp).toLocaleString()}</td>
                      <td>
                        <span
                          className={`badge ${
                            ev.eventType.includes('CHEAT') ||
                            ev.eventType.includes('TERMINATED') ||
                            ev.eventType.includes('FAILED')
                              ? 'badge-hard'
                              : 'badge-student'
                          }`}
                        >
                          {ev.eventType}
                        </span>
                      </td>
                      <td>{ev.actorEmail || 'system'}</td>
                      <td>{ev.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'health' && monitoring && (
        <div className="grid-4">
          <div className="kpi-card kpi-success">
            <div className="kpi-label">Cloud Database</div>
            <div className="kpi-value" style={{ fontSize: '1.3rem' }}>
              {monitoring.databases.mongodb.status.toUpperCase()}
            </div>
            <div className="kpi-sub">
              Latency: {monitoring.databases.mongodb.pingLatencyMs ?? '—'} ms
            </div>
          </div>
          <div className="kpi-card kpi-success">
            <div className="kpi-label">Relational Store</div>
            <div className="kpi-value" style={{ fontSize: '1.3rem' }}>
              {monitoring.databases.sqlite.status.toUpperCase()}
            </div>
            <div className="kpi-sub">
              Latency: {monitoring.databases.sqlite.queryLatencyMs ?? '—'} ms
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Server Uptime</div>
            <div className="kpi-value">{monitoring.server.uptimeSeconds}s</div>
            <div className="kpi-sub">Memory: {monitoring.server.memoryMB.heapUsed} MB</div>
          </div>
          <div className="kpi-card kpi-warning">
            <div className="kpi-label">Avg Response</div>
            <div className="kpi-value">{monitoring.api.latency.avgResponseTimeMs} ms</div>
            <div className="kpi-sub">Total requests: {monitoring.api.totalRequests}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
