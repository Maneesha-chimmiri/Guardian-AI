import "./Navbar.css";
import { FaBars, FaUserCircle } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "./NotificationBell";

function Navbar({ onToggleSidebar }) {
  const { user } = useAuth();

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button className="sidebar-toggle-btn" onClick={onToggleSidebar} aria-label="Toggle sidebar">
          <FaBars />
        </button>

        <div className="navbar-title">
          🛡 Guardian AI
        </div>
      </div>

      <div className="navbar-right">
        <NotificationBell />

        <div className="profile">
          <FaUserCircle size={32} />
          <span>{user?.name || "Guest"}</span>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
