const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;

let client = null;
const isConfigured = Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_PHONE_NUMBER);

if (isConfigured) {
  client = require('twilio')(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
} else {
  console.warn(
    '[sms] Twilio credentials not set - SOS alerts will NOT be texted to emergency contacts. ' +
      'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER in server/.env to enable this.'
  );
}

// Sends one SMS. Never throws - a failed/missing SMS should not block the SOS
// flow itself, so callers just get back { ok, error? } to log/report.
const sendSMS = async (to, body) => {
  if (!isConfigured) {
    return { ok: false, error: 'Twilio is not configured' };
  }

  try {
    await client.messages.create({ to, from: TWILIO_PHONE_NUMBER, body });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};

// Texts every contact with the citizen's name and a Google Maps link to the
// SOS location. Runs all sends concurrently and returns a per-contact result
// list so the caller can log failures without anything throwing.
const sendSOSAlerts = async (contacts, { userName, lat, lng }) => {
  // No credentials = no SMS attempt (and no cost). Report nothing as sent.
  if (!isConfigured) return [];
  const mapLink = `https://www.google.com/maps?q=${lat},${lng}`;
  const body = `EMERGENCY ALERT: ${userName} has triggered an SOS via Guardian AI. Their live location: ${mapLink}`;

  const results = await Promise.all(
    contacts.map(async (contact) => ({
      contact: contact.name,
      phone: contact.phone,
      ...(await sendSMS(contact.phone, body)),
    }))
  );

  return results;
};

module.exports = { sendSMS, sendSOSAlerts, isSmsConfigured: isConfigured };
