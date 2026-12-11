import { useState } from "react";
import Sidebar from "../components/common/Sidebar";
import Navbar from "../components/common/Navbar";
import "./DashboardLayout.css";

function DashboardLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 1100);

  const closeSidebar = () => setSidebarOpen(false);
  const toggleSidebar = () => setSidebarOpen((open) => !open);

  return (
    <div className="dashboard-layout">
      <Sidebar open={sidebarOpen} onNavigate={closeSidebar} />

      {sidebarOpen && <div className="sidebar-overlay" onClick={closeSidebar} />}

      <div className={`dashboard-main ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
        <Navbar onToggleSidebar={toggleSidebar} />
        {children}
      </div>
    </div>
  );
}

export default DashboardLayout;
