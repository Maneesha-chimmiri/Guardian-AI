const nodemailer = require('nodemailer');

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

const isConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

let transporter = null;
if (isConfigured) {
  const port = Number(SMTP_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    // Fail fast so an unreachable mail server can't stall the SOS response.
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
} else {
  console.warn(
    '[email] SMTP credentials not set - SOS alerts will NOT be emailed to emergency contacts. ' +
      'Set SMTP_HOST, SMTP_USER, SMTP_PASS (and optionally SMTP_PORT, SMTP_FROM) in server/.env to enable this.'
  );
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Sends one email. Never throws - a failed email must not block the SOS flow.
const sendEmail = async (to, subject, text, html) => {
  if (!isConfigured) return { ok: false, error: 'SMTP is not configured' };
  try {
    await transporter.sendMail({ from: SMTP_FROM || SMTP_USER, to, subject, text, html });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || err.code || 'Mail server unreachable' };
  }
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIMEZONE = process.env.SOS_TIMEZONE || 'Asia/Kolkata';

const formatWhen = (date) => {
  try {
    return `${date.toLocaleString('en-IN', { timeZone: TIMEZONE, dateStyle: 'full', timeStyle: 'medium' })} (${TIMEZONE})`;
  } catch {
    return date.toUTCString();
  }
};

// Emails every contact that has a valid email address with the citizen's name,
// SOS message, coordinates, a Google Maps link, whether the location is live or
// last-known, and when the SOS was triggered. Recipients are de-duplicated
// (case-insensitive) and one failing recipient never affects the others.
const sendSOSEmails = async (contacts, { userName, message, lat, lng, locationSource, triggeredAt }) => {
  const mapLink = `https://www.google.com/maps?q=${lat},${lng}`;
  const note = message || 'Emergency SOS triggered';
  const when = formatWhen(triggeredAt ? new Date(triggeredAt) : new Date());
  const isLast = locationSource === 'last_known';
  const locLabel = isLast
    ? 'LAST KNOWN location (live GPS was unavailable - they may have moved)'
    : 'CURRENT live GPS location';
  const subject = `EMERGENCY: ${userName} has triggered an SOS`;
  const text =
    `EMERGENCY ALERT: ${userName} has triggered an SOS via Guardian AI and may need help immediately.\n\n` +
    `Message: ${note}\nTriggered: ${when}\n` +
    `Location type: ${locLabel}\nCoordinates: ${lat}, ${lng}\nGoogle Maps: ${mapLink}\n\n` +
    `Please try to contact them right away or call your local emergency number.`;
  const html =
    `<h2 style="color:#dc2626">&#9888; EMERGENCY ALERT</h2>` +
    `<p><b>${escapeHtml(userName)}</b> has triggered an SOS via Guardian AI and may need help immediately.</p>` +
    `<p><b>Message:</b> ${escapeHtml(note)}<br><b>Triggered:</b> ${escapeHtml(when)}</p>` +
    `<p><b>Location type:</b> ${escapeHtml(locLabel)}<br><b>Coordinates:</b> ${lat}, ${lng}<br>` +
    `<a href="${mapLink}" style="font-size:16px"><b>Open exact location in Google Maps</b></a></p>` +
    `<p>Please try to contact them right away or call your local emergency number.</p>`;

  const seen = new Set();
  const results = [];
  const jobs = [];
  for (const c of contacts) {
    const addr = (c.email || '').trim().toLowerCase();
    if (!addr) continue;
    if (seen.has(addr)) continue; // avoid duplicate emails to the same address
    seen.add(addr);
    if (!EMAIL_RE.test(addr)) {
      results.push({ contact: c.name, email: addr, ok: false, error: 'Invalid email address' });
      continue;
    }
    jobs.push(
      sendEmail(addr, subject, text, html).then((r) => results.push({ contact: c.name, email: addr, ...r }))
    );
  }
  await Promise.all(jobs);
  return results;
};

module.exports = { sendEmail, sendSOSEmails, isEmailConfigured: isConfigured };
