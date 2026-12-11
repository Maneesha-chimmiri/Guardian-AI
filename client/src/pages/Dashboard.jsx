import DashboardLayout from "../layouts/DashboardLayout";

import WelcomeCard from "../components/dashboard/WelcomeCard";
import StatsCards from "../components/dashboard/StatsCards";
import CrimeChart from "../components/dashboard/CrimeChart";
import SOSCard from "../components/dashboard/SOSCard";
import CrimeRiskCard from "../components/dashboard/CrimeRiskCard";
import MapCard from "../components/dashboard/MapCard";
import AIAssistant from "../components/dashboard/AIAssistant";
import AlertPanel from "../components/dashboard/AlertPanel";

import "./Dashboard.css";

function Dashboard() {
  return (
    <DashboardLayout>
      <div className="dashboard-content">

        <WelcomeCard />

        <StatsCards />

        <div className="dashboard-grid">

          <div className="left-column">

            <CrimeChart />

            <SOSCard />

            <CrimeRiskCard />

          </div>

          <div className="right-column">

            <MapCard />

            <AIAssistant />

          </div>

        </div>

        <AlertPanel />

      </div>
    </DashboardLayout>
  );
}

export default Dashboard;
