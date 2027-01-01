import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import MainLayout from './layouts/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import StudentGradebookPage from './pages/StudentGradebookPage';
import StudentSyllabusPage from './pages/StudentSyllabusPage';
import TakeQuizPage from './pages/TakeQuizPage';
import LeaderboardPage from './pages/LeaderboardPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminSubjectAdminsPage from './pages/AdminSubjectAdminsPage';
import AdminQuizzesPage from './pages/AdminQuizzesPage';
import AdminTaxonomyPage from './pages/AdminTaxonomyPage';
import AdminResultsPage from './pages/AdminResultsPage';
import SubjectAdminDashboardPage from './pages/SubjectAdminDashboardPage';
import SubjectAdminQuestionsPage from './pages/SubjectAdminQuestionsPage';
import SubjectAdminResultsPage from './pages/SubjectAdminResultsPage';
import SubjectAdminSyllabusPage from './pages/SubjectAdminSyllabusPage';

const HomeRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-content">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'subject_admin') return <Navigate to="/subject-admin" replace />;
  return <Navigate to="/student" replace />;
};

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/leaderboard"
              element={
                <ProtectedRoute allowedRoles={['student', 'admin']}>
                  <LeaderboardPage />
                </ProtectedRoute>
              }
            />

            {/* Student Portal */}
            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRole="student">
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/gradebook"
              element={
                <ProtectedRoute allowedRole="student">
                  <StudentGradebookPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/syllabus"
              element={
                <ProtectedRoute allowedRole="student">
                  <StudentSyllabusPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/quiz"
              element={
                <ProtectedRoute allowedRole="student">
                  <TakeQuizPage />
                </ProtectedRoute>
              }
            />

            {/* Subject Admin Portal */}
            <Route
              path="/subject-admin"
              element={
                <ProtectedRoute allowedRole="subject_admin">
                  <SubjectAdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subject-admin/questions"
              element={
                <ProtectedRoute allowedRole="subject_admin">
                  <SubjectAdminQuestionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subject-admin/results"
              element={
                <ProtectedRoute allowedRole="subject_admin">
                  <SubjectAdminResultsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subject-admin/syllabus"
              element={
                <ProtectedRoute allowedRole="subject_admin">
                  <SubjectAdminSyllabusPage />
                </ProtectedRoute>
              }
            />

            {/* Main Admin Portal */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/taxonomy"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminTaxonomyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/quizzes"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminQuizzesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/subject-admins"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminSubjectAdminsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/results"
              element={
                <ProtectedRoute allowedRole="admin">
                  <AdminResultsPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
