import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FaEnvelope, FaEye, FaEyeSlash, FaLock, FaUser, FaUserAlt, FaUserPlus, FaUserShield } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../layouts/AuthLayout";
import PoliceRegistrationWizard from "../components/policeSignup/PoliceRegistrationWizard";
import "./Login.css";

function Signup() {
  const [role, setRole] = useState("citizen");

  if (role === "police") {
    return <PoliceRegistrationWizard onSwitchToCitizen={() => setRole("citizen")} />;
  }

  return <CitizenSignup onSwitchToPolice={() => setRole("police")} />;
}

function CitizenSignup({ onSwitchToPolice }) {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSignup = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Public signup only ever creates a citizen account - police access
      // requires the separate verification wizard (see PoliceRegistrationWizard).
      await signup({ name, email, password });
      toast.success("Account created");
      navigate("/dashboard");
    } catch (err) {
      console.error("Signup error:", err);
      toast.error(err.response?.data?.message || err.message || "Signup failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Join Guardian AI to unlock instant emergency response.">
      <div className="role-pills">
        <button type="button" className="role-pill active">
          <FaUserAlt /> Citizen
        </button>
        <button type="button" className="role-pill" onClick={onSwitchToPolice}>
          <FaUserShield /> Police Officer
        </button>
      </div>

      <form onSubmit={handleSignup}>
        <div className="auth-field">
          <FaUser />
          <input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>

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
          {submitting ? "Creating..." : <>Signup <FaUserPlus /></>}
        </button>
      </form>

      <p className="auth-footer">
        Already have an account? <Link to="/citizen/login">Login</Link>
      </p>
    </AuthLayout>
  );
}

export default Signup;
