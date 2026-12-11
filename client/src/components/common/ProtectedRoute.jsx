import { Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function ProtectedRoute({ children, role, roles }) {
  const token = localStorage.getItem("token");
  const { user } = useAuth();

  if (!token) {
    return <Navigate to="/citizen/login" replace />;
  }

  const HOME_BY_ROLE = { police: "/police-dashboard", admin: "/admin", citizen: "/dashboard" };

  if (role && user && user.role !== role) {
    return <Navigate to={HOME_BY_ROLE[user.role] || "/dashboard"} replace />;
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to={HOME_BY_ROLE[user.role] || "/dashboard"} replace />;
  }

  return children;
}

export default ProtectedRoute;
