import { Navigate } from 'react-router-dom';
import { homeFor, useAuth } from '../../auth/AuthContext';

// Shows its children only to a logged-in user, and only to the listed roles when `roles` is given.
// This is for the user's convenience, not security: the API enforces the same rules on every request.
const ProtectedRoute = ({ roles, children }) => {
  const { user, loading } = useAuth();

  if (loading) return <p style={{ padding: '2rem' }}>Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
};

export default ProtectedRoute;
