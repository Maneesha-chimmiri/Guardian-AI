import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FaEnvelope, FaEye, FaEyeSlash, FaIdCard, FaLock, FaUser, FaUserAlt, FaUserShield } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import AuthLayout from "../../layouts/AuthLayout";

// Deliberately simple: no government-database match, no face verification,
// no admin approval - role:'police' is granted the moment this submits, the
// same instant a citizen signup would be. The only remaining gate is
// policeId uniqueness, enforced server-side (User.policeId's sparse unique
// index) - a given ID can only ever be used to register once.
function PoliceRegistrationWizard({ onSwitchToCitizen }) {
  const navigate = useNavigate();
  const { signupPolice } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [policeId, setPoliceId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await signupPolice({ name, email, password, policeId });
      toast.success("Officer account created");
      navigate("/police-dashboard");
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Police Officer Registration"
      subtitle="Create your Guardian AI Police Dashboard account."
    >
      <div className="role-pills">
        <button type="button" className="role-pill" onClick={onSwitchToCitizen}>
          <FaUserAlt /> Citizen
        </button>
        <button type="button" className="role-pill active">
          <FaUserShield /> Police Officer
        </button>
      </div>

      <form onSubmit={handleSubmit}>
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
          <FaIdCard />
          <input
            placeholder="Police ID Number"
            value={policeId}
            onChange={(e) => setPoliceId(e.target.value)}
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
          {submitting ? "Creating..." : "Signup"}
        </button>
      </form>
    </AuthLayout>
  );
}

export default PoliceRegistrationWizard;
