import { motion } from "framer-motion";
import { FaShieldAlt } from "react-icons/fa";
import "./AuthLayout.css";

function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth-layout">
      <div className="auth-brand">
        <div className="auth-brand-content">
          <FaShieldAlt className="auth-brand-icon" />
          <h1>Guardian AI</h1>
          <p>AI-powered safety, live tracking, and instant emergency response for citizens and police alike.</p>

          <ul className="auth-brand-features">
            <li>🚨 One-tap SOS with live location</li>
            <li>🤖 Real AI weapon &amp; voice-distress detection</li>
            <li>👮 Live police response dashboard</li>
          </ul>
        </div>
      </div>

      <div className="auth-form-side">
        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <h2>{title}</h2>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
        </motion.div>
      </div>
    </div>
  );
}

export default AuthLayout;
