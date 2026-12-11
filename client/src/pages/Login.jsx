import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FaEnvelope, FaEye, FaEyeSlash, FaLock, FaSignInAlt, FaUserAlt, FaUserCog, FaUserShield } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../layouts/AuthLayout";
import "./Login.css";

function Login({ role = "citizen" }) {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isPolice = role === "police";
  const isAdmin = role === "admin";

  const HOME_BY_ROLE = { police: "/police-dashboard", admin: "/admin", citizen: "/dashboard" };

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login({ email, password, role });
      toast.success(`Welcome back, ${user.name}`);
      navigate(HOME_BY_ROLE[user.role] || "/dashboard");
    } catch (err) {
      console.error("Login error:", err);
      toast.error(err.response?.data?.message || err.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to continue keeping yourself and your community safe.">
      <span className="auth-role-badge">
        {isAdmin ? <FaUserCog /> : isPolice ? <FaUserShield /> : <FaUserAlt />}
        {isAdmin ? "Admin Portal" : isPolice ? "Police Portal" : "Citizen Portal"}
      </span>

      <form onSubmit={handleLogin}>
        <div className="auth-field">
          <FaEnvelope />
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="auth-field">
          <FaLock />
          <input
            type={showPassword ? "text" : "password"}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setShowPassword((s) => !s)}
            aria-label="Toggle password visibility"
          >
            {showPassword ? <FaEyeSlash /> : <FaEye />}
          </button>
        </div>

        <button className="auth-submit-btn" type="submit" disabled={submitting}>
          {submitting ? "Logging in..." : <>Login <FaSignInAlt /></>}
        </button>
      </form>

      <p className="auth-footer">
        Don't have an account? <Link to="/signup">Signup</Link>
      </p>
    </AuthLayout>
  );
}

export default Login;
