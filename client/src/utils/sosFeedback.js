import toast from "react-hot-toast";

// One place that turns the POST /api/sos response into a user-facing status
// message, so button / shake / voice / AI triggers all report identically.
export function showSOSStatus(alert) {
  const lastKnown = alert.locationSource === "last_known";
  const loc = lastKnown ? " (using last known location - GPS unavailable)" : "";
  const failed = alert.emailsFailed || [];

  if (!alert.contactsTotal) {
    toast.success(`SOS sent to police${loc}. Add emergency contacts to also alert them by email.`);
  } else if (!alert.emailEnabled) {
    toast.error(`SOS sent to police${loc}, but email alerts aren't configured on the server - contacts were NOT emailed.`, { duration: 8000 });
  } else if (!alert.emailContactsTotal) {
    toast.error(`SOS sent to police${loc}, but none of your contacts have an email address.`, { duration: 8000 });
  } else if (!failed.length) {
    toast.success(`SOS sent to police and ${alert.emailsSent} contact(s) emailed${loc}.`, { duration: 6000 });
  } else {
    const names = failed.map((f) => f.contact).join(", ");
    toast.error(
      `SOS sent to police${loc}. Emailed ${alert.emailsSent}/${alert.emailContactsTotal}; failed: ${names}.`,
      { duration: 8000 }
    );
  }
}
