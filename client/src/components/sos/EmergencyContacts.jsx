import { useState } from "react";
import { FaTrash } from "react-icons/fa";

function EmergencyContacts({ contacts, onDelete }) {
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (id) => {
    setDeletingId(id);
    await onDelete(id);
    setDeletingId(null);
  };

  if (!contacts.length) {
    return <p>No emergency contacts added yet.</p>;
  }

  return (
    <div className="contacts-grid">
      {contacts.map((contact) => (
        <div className="contact-card" key={contact._id}>
          <div>
            <h3>{contact.name}</h3>
            <p>{contact.email}</p>
            {contact.phone && <p>{contact.phone}</p>}
            <p>{contact.relation}</p>
          </div>

          <button
            className="contact-btn"
            onClick={() => handleDelete(contact._id)}
            disabled={deletingId === contact._id}
          >
            <FaTrash />
          </button>
        </div>
      ))}
    </div>
  );
}

export default EmergencyContacts;
