import "./Sidebar.css";
import {
  FaHome,
  FaMapMarkedAlt,
  FaPhoneAlt,
  FaRobot,
  FaUser,
  FaShieldAlt,
  FaAddressBook,
  FaChild,
  FaSearchLocation,
  FaMoon,
  FaExclamationTriangle,
  FaUserShield,
  FaUserSecret,
  FaClipboardList,
  FaChartLine,
} from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function Sidebar({ open, onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isPolice = user?.role === "police";
  const isAdmin = user?.role === "admin";

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  if (isAdmin) {
    return (
      <aside className={`sidebar ${open ? "sidebar-open" : "sidebar-closed"}`}>
        <h2 className="logo">🛡 Guardian AI</h2>
        <nav onClick={onNavigate}>
          <Link to="/admin">
            <FaHome /> Admin Dashboard
          </Link>
          <Link to="/trust-dashboard">
            <FaUserShield /> Spam &amp; Trust
          </Link>
          <Link to="/officer-analytics">
            <FaChartLine /> Officer Analytics
          </Link>
          <a href="#" onClick={handleLogout}>
            <FaShieldAlt /> Logout
          </a>
        </nav>
      </aside>
    );
  }

  return (
    <aside className={`sidebar ${open ? "sidebar-open" : "sidebar-closed"}`}>
      <h2 className="logo">🛡 Guardian AI</h2>

      <nav onClick={onNavigate}>
        <Link to={isPolice ? "/police-dashboard" : "/dashboard"}>
          <FaHome /> Dashboard
        </Link>

        <Link to="/maps">
          <FaMapMarkedAlt /> Maps
        </Link>

        {!isPolice && (
          <Link to="/sos">
            <FaPhoneAlt /> SOS
          </Link>
        )}

        {!isPolice && (
          <Link to="/contacts">
            <FaAddressBook /> Emergency Contacts
          </Link>
        )}

        {!isPolice && (
          <Link to="/wards">
            <FaChild /> Family & Senior Safety
          </Link>
        )}

        <Link to="/missing-persons">
          <FaSearchLocation /> {isPolice ? "Missing Cases" : "Missing Persons"}
        </Link>

        <Link to="/night-safety">
          <FaMoon /> Night Safety
        </Link>

        <Link to={isPolice ? "/police-crime-dashboard" : "/crime-intelligence"}>
          <FaExclamationTriangle /> Crime Intelligence
        </Link>

        {!isPolice && (
          <Link to="/report-intelligence">
            <FaUserSecret /> Report Criminal Intelligence
          </Link>
        )}

        {!isPolice && (
          <Link to="/my-cases">
            <FaClipboardList /> My Reports
          </Link>
        )}

        {isPolice && (
          <Link to="/intelligence-dashboard">
            <FaUserSecret /> Intelligence Cases
          </Link>
        )}

        {isPolice && (
          <Link to="/officer-analytics">
            <FaChartLine /> Officer Analytics
          </Link>
        )}

        {isPolice && (
          <Link to="/trust-dashboard">
            <FaUserShield /> Spam &amp; Trust
          </Link>
        )}

        <Link to="/ai">
          <FaRobot /> AI Assistant
        </Link>

        <Link to="/profile">
          <FaUser /> Profile
        </Link>

        <a href="#" onClick={handleLogout}>
          <FaShieldAlt /> Logout
        </a>
      </nav>
    </aside>
  );
}

export default Sidebar;
