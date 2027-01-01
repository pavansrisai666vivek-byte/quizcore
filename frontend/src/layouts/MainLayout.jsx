import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  admin: 'Main Admin',
  subject_admin: 'Subject Admin',
  student: 'Student'
};

const MainLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!user) {
    return <Outlet />;
  }

  const badgeClass =
    user.role === 'admin'
      ? 'badge-admin'
      : user.role === 'subject_admin'
        ? 'badge-medium'
        : 'badge-student';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand-box">
          <div className="brand-logo">Q</div>
          <div>
            <div className="brand-title">QuizCore</div>
            <div className="brand-sub">Assessment Portal</div>
          </div>
        </NavLink>

        <nav className="sidebar-nav">
          {user.role === 'student' && (
            <>
              <div className="nav-section-label">Academics</div>
              <NavLink to="/student" end>
                Assessments
              </NavLink>
              <NavLink to="/student/gradebook">Gradebook</NavLink>
              <NavLink to="/student/syllabus">Syllabus</NavLink>
              <NavLink to="/leaderboard">Leaderboard</NavLink>
            </>
          )}

          {user.role === 'subject_admin' && (
            <>
              <div className="nav-section-label">Subject Admin</div>
              <NavLink to="/subject-admin" end>
                Upload CSV
              </NavLink>
              <NavLink to="/subject-admin/questions">Questions</NavLink>
              <NavLink to="/subject-admin/results">Violations &amp; Marks</NavLink>
              <NavLink to="/subject-admin/syllabus">Syllabus</NavLink>
            </>
          )}

          {user.role === 'admin' && (
            <>
              <div className="nav-section-label">Main Admin</div>
              <NavLink to="/admin" end>
                Dashboard
              </NavLink>
              <NavLink to="/admin/taxonomy">Subjects</NavLink>
              <NavLink to="/admin/quizzes">Quizzes</NavLink>
              <NavLink to="/admin/subject-admins">Subject Admins</NavLink>
              <NavLink to="/admin/results">Students &amp; Violations</NavLink>
              <NavLink to="/leaderboard">Leaderboard</NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="flex-between" style={{ marginBottom: '0.25rem' }}>
              <span className="user-chip-name">{user.name}</span>
              <span className={`badge ${badgeClass}`}>
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
            <div className="user-chip-email">{user.email}</div>
          </div>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">QuizCore Online Examination Portal</div>
          <div className="flex-row">
            <span className="badge badge-active">System Online</span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
