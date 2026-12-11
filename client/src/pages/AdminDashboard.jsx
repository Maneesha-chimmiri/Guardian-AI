import { Fragment, useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import {
  approveVerification,
  getFlaggedVerifications,
  getPendingVerifications,
  getVerification,
  rejectVerification,
} from "../services/policeVerificationService";
import { getBoundaries, createBoundary, deleteBoundary } from "../services/boundaryService";
import "./AdminDashboard.css";

const EMPTY_BOUNDARY_FORM = {
  name: "",
  policeStationName: "",
  district: "",
  state: "",
  centerLat: "",
  centerLng: "",
  radiusKm: "",
};

function AdminDashboard() {
  const [pending, setPending] = useState([]);
  const [flagged, setFlagged] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [expandedDetail, setExpandedDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [boundaries, setBoundaries] = useState([]);
  const [boundaryForm, setBoundaryForm] = useState(EMPTY_BOUNDARY_FORM);
  const [creatingBoundary, setCreatingBoundary] = useState(false);

  const load = () => {
    getPendingVerifications().then(setPending).catch(() => toast.error("Failed to load pending applications"));
    getFlaggedVerifications().then(setFlagged).catch(() => {});
    getBoundaries().then(setBoundaries).catch(() => toast.error("Failed to load police boundaries"));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateBoundary = async (e) => {
    e.preventDefault();
    const { name, policeStationName, district, state, centerLat, centerLng, radiusKm } = boundaryForm;
    if (!name || !policeStationName || !district || !state || !centerLat || !centerLng || !radiusKm) {
      toast.error("All boundary fields are required");
      return;
    }
    setCreatingBoundary(true);
    try {
      await createBoundary({
        name,
        policeStationName,
        district,
        state,
        centerLat: Number(centerLat),
        centerLng: Number(centerLng),
        radiusKm: Number(radiusKm),
      });
      toast.success("Boundary created");
      setBoundaryForm(EMPTY_BOUNDARY_FORM);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create boundary");
    } finally {
      setCreatingBoundary(false);
    }
  };

  const handleDeleteBoundary = async (id) => {
    if (!window.confirm("Delete this jurisdiction boundary?")) return;
    try {
      await deleteBoundary(id);
      toast.success("Boundary deleted");
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete boundary");
    }
  };

  const toggleDocuments = async (id) => {
    if (expandedId === id) {
      setExpandedId(null);
      setExpandedDetail(null);
      return;
    }
    setExpandedId(id);
    try {
      setExpandedDetail(await getVerification(id));
    } catch {
      toast.error("Failed to load documents");
    }
  };

  const handleApprove = async (id) => {
    setBusyId(id);
    try {
      await approveVerification(id);
      toast.success("Officer approved");
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to approve");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id) => {
    const reason = window.prompt("Reason for rejection (optional):") || undefined;
    setBusyId(id);
    try {
      await rejectVerification(id, reason);
      toast.success("Application rejected");
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reject");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="admin-dashboard">
        <div className="admin-header">
          <h1>🛡️ Admin Dashboard</h1>
          <p>Review police verification applications and fraud flags.</p>
        </div>

        <div className="admin-grid">
          <div className="admin-card">
            <h2>{pending.length}</h2>
            <p>Pending Registrations</p>
          </div>
          <div className="admin-card">
            <h2>{flagged.length}</h2>
            <p>Flagged Accounts</p>
          </div>
        </div>

        <div className="users-table">
          <h2>Pending Police Registrations</h2>
          <table>
            <thead>
              <tr>
                <th>Officer</th>
                <th>Police ID</th>
                <th>Rank / Station</th>
                <th>Verification Score</th>
                <th>Face Match</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pending.length ? (
                pending.map((v) => (
                  <Fragment key={v._id}>
                    <tr>
                      <td>{v.officerId?.name || v.name}</td>
                      <td>{v.policeId}</td>
                      <td>
                        {v.rank} / {v.station}
                      </td>
                      <td>{v.verificationScore}%</td>
                      <td>{v.faceMatchScore != null ? `${v.faceMatchScore}%` : "unavailable"}</td>
                      <td className="admin-actions">
                        <button className="admin-view-btn" onClick={() => toggleDocuments(v._id)}>
                          {expandedId === v._id ? "Hide" : "Documents"}
                        </button>
                        <button className="admin-approve-btn" disabled={busyId === v._id} onClick={() => handleApprove(v._id)}>
                          Approve
                        </button>
                        <button className="admin-reject-btn" disabled={busyId === v._id} onClick={() => handleReject(v._id)}>
                          Reject
                        </button>
                      </td>
                    </tr>
                    {expandedId === v._id && (
                      <tr>
                        <td colSpan={6}>
                          <div className="admin-docs">
                            <div>
                              <p>Police ID Card</p>
                              {expandedDetail?.idCardImage ? (
                                <img src={expandedDetail.idCardImage} alt="ID card" />
                              ) : (
                                <p>Loading...</p>
                              )}
                            </div>
                            <div>
                              <p>Selfie</p>
                              {expandedDetail?.selfieImage ? (
                                <img src={expandedDetail.selfieImage} alt="Selfie" />
                              ) : (
                                <p>Loading...</p>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No pending applications.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="users-table">
          <h2>Flagged Accounts</h2>
          <table>
            <thead>
              <tr>
                <th>Officer</th>
                <th>Police ID</th>
                <th>Flags</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {flagged.length ? (
                flagged.map((v) => (
                  <tr key={v._id}>
                    <td>{v.officerId?.name || v.name}</td>
                    <td>{v.policeId}</td>
                    <td>{v.flagReasons.join(", ")}</td>
                    <td>
                      {v.verificationStatus} / {v.adminApproval}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>No flagged accounts.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="users-table">
          <h2>Police Jurisdiction Boundaries</h2>
          <p style={{ color: "#64748B", marginBottom: "15px" }}>
            Circle-only jurisdictions (center + radius) - each SOS alert is tagged with the boundary it falls
            inside, or flagged as outside every jurisdiction if it doesn't.
          </p>

          <form className="boundary-form-grid" onSubmit={handleCreateBoundary}>
            <input
              className="safety-input"
              placeholder="Boundary name"
              value={boundaryForm.name}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, name: e.target.value })}
            />
            <input
              className="safety-input"
              placeholder="Police station name"
              value={boundaryForm.policeStationName}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, policeStationName: e.target.value })}
            />
            <input
              className="safety-input"
              placeholder="District"
              value={boundaryForm.district}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, district: e.target.value })}
            />
            <input
              className="safety-input"
              placeholder="State"
              value={boundaryForm.state}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, state: e.target.value })}
            />
            <input
              className="safety-input"
              type="number"
              step="any"
              placeholder="Center latitude"
              value={boundaryForm.centerLat}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, centerLat: e.target.value })}
            />
            <input
              className="safety-input"
              type="number"
              step="any"
              placeholder="Center longitude"
              value={boundaryForm.centerLng}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, centerLng: e.target.value })}
            />
            <input
              className="safety-input"
              type="number"
              step="any"
              placeholder="Radius (km)"
              value={boundaryForm.radiusKm}
              onChange={(e) => setBoundaryForm({ ...boundaryForm, radiusKm: e.target.value })}
            />
            <button className="admin-view-btn" type="submit" disabled={creatingBoundary}>
              {creatingBoundary ? "Creating..." : "Create Boundary"}
            </button>
          </form>

          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Station</th>
                <th>District</th>
                <th>State</th>
                <th>Radius</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {boundaries.length ? (
                boundaries.map((b) => (
                  <tr key={b._id}>
                    <td>{b.name}</td>
                    <td>{b.policeStationName}</td>
                    <td>{b.district}</td>
                    <td>{b.state}</td>
                    <td>{b.radiusKm} km</td>
                    <td>
                      <button className="admin-reject-btn" onClick={() => handleDeleteBoundary(b._id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No jurisdiction boundaries yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default AdminDashboard;
