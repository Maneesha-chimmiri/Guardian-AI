import "./DashboardWidgets.css";
import { FaShieldAlt } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";

function WelcomeCard() {
  const { user } = useAuth();

  return (
    <div className="welcome-card">

      <div>

        <h1>Welcome Back 👋</h1>

        <h2>{user?.name || "Guardian"}</h2>

        <p>
          Guardian AI is actively monitoring your safety.
          Stay safe and connected.
        </p>

      </div>

      <div className="welcome-icon">

        <FaShieldAlt />

      </div>

    </div>
  );
}

export default WelcomeCard;
