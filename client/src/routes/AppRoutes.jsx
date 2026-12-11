import { Routes, Route } from "react-router-dom";

import Home from "../pages/Home";
import Login from "../pages/Login";
import Signup from "../pages/Signup";
import Dashboard from "../pages/Dashboard";
import PoliceDashboard from "../pages/PoliceDashboard";
import SOS from "../pages/SOS";
import Maps from "../pages/Maps";
import AI from "../pages/AI";
import EmergencyContacts from "../pages/EmergencyContacts";
import Profile from "../pages/Profile";
import WardSafety from "../pages/WardSafety";
import MissingPersons from "../pages/MissingPersons";
import NightSafety from "../pages/NightSafety";
import CrimeIntelligence from "../pages/CrimeIntelligence";
import PoliceCrimeDashboard from "../pages/PoliceCrimeDashboard";
import AdminDashboard from "../pages/AdminDashboard";
import TrustDashboard from "../pages/TrustDashboard";
import ReportIntelligence from "../pages/ReportIntelligence";
import MyIntelligenceCases from "../pages/MyIntelligenceCases";
import IntelligenceCaseDashboard from "../pages/IntelligenceCaseDashboard";
import OfficerAnalytics from "../pages/OfficerAnalytics";
import ProtectedRoute from "../components/common/ProtectedRoute";

function AppRoutes() {

  return (

    <Routes>

      <Route path="/" element={<Home />} />

      <Route path="/citizen/login" element={<Login role="citizen" />} />

      <Route path="/police/login" element={<Login role="police" />} />

      <Route path="/admin/login" element={<Login role="admin" />} />

      <Route path="/signup" element={<Signup />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute role="citizen">
            <Dashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/police-dashboard"
        element={
          <ProtectedRoute role="police">
            <PoliceDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/sos"
        element={
          <ProtectedRoute role="citizen">
            <SOS />
          </ProtectedRoute>
        }
      />

      <Route
        path="/maps"
        element={
          <ProtectedRoute>
            <Maps />
          </ProtectedRoute>
        }
      />

      <Route
        path="/ai"
        element={
          <ProtectedRoute>
            <AI />
          </ProtectedRoute>
        }
      />

      <Route
        path="/contacts"
        element={
          <ProtectedRoute role="citizen">
            <EmergencyContacts />
          </ProtectedRoute>
        }
      />

      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />

      <Route
        path="/wards"
        element={
          <ProtectedRoute role="citizen">
            <WardSafety />
          </ProtectedRoute>
        }
      />

      <Route
        path="/missing-persons"
        element={
          <ProtectedRoute>
            <MissingPersons />
          </ProtectedRoute>
        }
      />

      <Route
        path="/night-safety"
        element={
          <ProtectedRoute>
            <NightSafety />
          </ProtectedRoute>
        }
      />

      <Route
        path="/crime-intelligence"
        element={
          <ProtectedRoute role="citizen">
            <CrimeIntelligence />
          </ProtectedRoute>
        }
      />

      <Route
        path="/police-crime-dashboard"
        element={
          <ProtectedRoute role="police">
            <PoliceCrimeDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin">
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/trust-dashboard"
        element={
          <ProtectedRoute>
            <TrustDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/report-intelligence"
        element={
          <ProtectedRoute role="citizen">
            <ReportIntelligence />
          </ProtectedRoute>
        }
      />

      <Route
        path="/my-cases"
        element={
          <ProtectedRoute role="citizen">
            <MyIntelligenceCases />
          </ProtectedRoute>
        }
      />

      <Route
        path="/intelligence-dashboard"
        element={
          <ProtectedRoute role="police">
            <IntelligenceCaseDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/officer-analytics"
        element={
          <ProtectedRoute roles={["police", "admin"]}>
            <OfficerAnalytics />
          </ProtectedRoute>
        }
      />

    </Routes>

  );

}

export default AppRoutes;