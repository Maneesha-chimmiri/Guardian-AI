import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import EmergencyContactsList from "../components/sos/EmergencyContacts";
import { getContacts, addContact, deleteContact } from "../services/contactService";
import "./EmergencyContacts.css";

function EmergencyContacts() {
  const [contacts, setContacts] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", relation: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getContacts().then(setContacts).catch(() => toast.error("Failed to load contacts"));
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await addContact(form);
      setContacts((prev) => [...prev, created]);
      setForm({ name: "", email: "", phone: "", relation: "" });
      toast.success("Contact added");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add contact");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteContact(id);
      setContacts((prev) => prev.filter((c) => c._id !== id));
      toast.success("Contact removed");
    } catch {
      toast.error("Failed to remove contact");
    }
  };

  return (
    <DashboardLayout>
      <div className="contacts-page">
        <h1 style={{ marginBottom: "10px" }}>Emergency Contacts</h1>
        <p style={{ color: "#64748B", marginBottom: "5px" }}>
          These contacts get an email with your message and live location whenever you trigger an SOS.
        </p>
        <p style={{ color: "#94A3B8", fontSize: "13px", marginBottom: "25px" }}>
          Phone is optional (for SMS); if added it must include the country code (e.g. +91 for India, +1 for US).
        </p>

        <form className="contact-card" style={{ marginBottom: "25px", display: "flex", gap: "15px", flexWrap: "wrap" }} onSubmit={handleAdd}>
          <input
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            style={{ flex: 1, padding: "12px", border: "1px solid #ddd", borderRadius: "10px" }}
            required
          />
          <input
            type="email"
            placeholder="Email, e.g. mom@example.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            style={{ flex: 1, padding: "12px", border: "1px solid #ddd", borderRadius: "10px" }}
            required
          />
          <input
            placeholder="Phone (optional), e.g. +919876543210"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            style={{ flex: 1, padding: "12px", border: "1px solid #ddd", borderRadius: "10px" }}
          />
          <input
            placeholder="Relation"
            value={form.relation}
            onChange={(e) => setForm({ ...form, relation: e.target.value })}
            style={{ flex: 1, padding: "12px", border: "1px solid #ddd", borderRadius: "10px" }}
          />
          <button className="contact-btn" type="submit" disabled={submitting}>
            {submitting ? "Adding..." : "Add"}
          </button>
        </form>

        <EmergencyContactsList contacts={contacts} onDelete={handleDelete} />
      </div>
    </DashboardLayout>
  );
}

export default EmergencyContacts;
