// Free, offline rule-based Safety Assistant - no API key, no external calls.
// Matches the user's message against keyword groups and returns the first hit.
// Order matters: more specific topics are checked before broad ones (e.g.
// "contact" before "emergency", so "add emergency contacts" doesn't get
// swallowed by the general SOS/emergency rule).
const RULES = [
  {
    keywords: ['contact', 'contacts'],
    reply:
      'Go to Emergency Contacts in the sidebar to add people who get a text with your live location whenever you trigger an SOS. ' +
      'Enter their phone number with the country code, e.g. +919876543210.',
  },
  {
    keywords: ['voice', 'audio', 'distress'],
    reply:
      'Upload an audio clip under Voice Distress on this page - it transcribes the audio and flags phrases like "help" or "please help". If distress is detected, you can trigger an SOS directly from the result.',
  },
  {
    keywords: ['weapon', 'gun', 'knife', 'detect', 'detection'],
    reply:
      'The AI Detection section on this page can scan an uploaded photo for weapon-relevant objects (like knives) using real object-detection, and can transcribe an audio clip to check for distress keywords.',
  },
  {
    keywords: ['sos', 'emergency', 'help me', 'in danger', 'unsafe'],
    reply:
      "If you're in immediate danger, call your local emergency number right now (e.g. 911 in the US, 112 in the EU, 112/100 in India) - don't wait on this app. " +
      'To alert the app: go to the SOS page and press the SOS button. It sends your live location to police and texts your saved emergency contacts.',
  },
  {
    keywords: ['track', 'tracking', 'location', 'gps'],
    reply:
      "While an SOS alert is active, your live location streams to the police dashboard automatically. Make sure you've granted the app location permission in your browser.",
  },
  {
    keywords: ['police', 'officer'],
    reply:
      'Police accounts see a live dashboard of active SOS alerts with each citizen\'s location, and can mark alerts resolved once handled. Sign up with the Police role to get this view.',
  },
  {
    keywords: ['signup', 'sign up', 'register', 'account', 'login', 'log in'],
    reply:
      'You can sign up as a Citizen or Police officer from the Signup page. Citizens get SOS, emergency contacts, and AI tools; Police get the live alerts dashboard.',
  },
  {
    keywords: ['hi', 'hello', 'hey'],
    reply: "Hi! I can help with using the app (SOS, emergency contacts, live tracking) or general safety questions. What do you need?",
  },
  {
    keywords: ['thank', 'thanks'],
    reply: "You're welcome. Stay safe!",
  },
];

const DEFAULT_REPLY =
  "I can help with: triggering SOS, adding emergency contacts, live location tracking, the AI weapon/voice detection tools, or signing up as a citizen/police officer. " +
  "What would you like to know? If this is an active emergency, use the SOS button or call your local emergency number now.";

// Whole-word match so short keywords ("hi") don't false-positive inside
// unrelated words ("this", "which") the way a plain substring check would.
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matchesKeyword = (text, keyword) => new RegExp(`\\b${escapeRegex(keyword)}\\b`, 'i').test(text);

const getRuleBasedReply = (message) => {
  const match = RULES.find((rule) => rule.keywords.some((kw) => matchesKeyword(message, kw)));
  return match ? match.reply : DEFAULT_REPLY;
};

module.exports = { getRuleBasedReply };
