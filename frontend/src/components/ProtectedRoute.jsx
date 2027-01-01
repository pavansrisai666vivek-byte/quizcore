import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const getHomeForRole = (role) => {
  if (role === 'admin') return '/admin';
  if (role === 'subject_admin') return '/subject-admin';
  return '/student';
};

const ProtectedRoute = ({ children, allowedRole, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="container">
        <div className="card">Verifying session with backend...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={getHomeForRole(user.role)} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomeForRole(user.role)} replace />;
  }

  return children;
};

export default ProtectedRoute;
