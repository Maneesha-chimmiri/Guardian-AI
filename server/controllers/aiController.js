const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getRuleBasedReply } = require('../utils/safetyBot');

const ALLOWED_ROLES = new Set(['user', 'assistant']);
const MAX_HISTORY = 20;

// POST /api/ai/chat
// Free, offline rule-based assistant - no external API, no cost. Only the
// latest user message is matched; older turns are accepted (for a consistent
// request shape with the UI) but not required for the reply.
const chat = catchAsync(async (req, res, next) => {
  const { messages } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return next(new AppError('messages must be a non-empty array', 400));
  }

  if (messages.length > MAX_HISTORY) {
    return next(new AppError(`messages cannot exceed ${MAX_HISTORY} turns`, 400));
  }

  const isValid = messages.every(
    (m) => m && ALLOWED_ROLES.has(m.role) && typeof m.content === 'string' && m.content.trim()
  );
  if (!isValid) {
    return next(new AppError('each message needs a role of "user"/"assistant" and non-empty string content', 400));
  }

  const lastMessage = messages[messages.length - 1];
  if (lastMessage.role !== 'user') {
    return next(new AppError('the last message must be from the user', 400));
  }

  const reply = getRuleBasedReply(lastMessage.content);
  res.status(200).json({ reply });
});

// GET /api/ai/status
// Always available - no external dependency to be unconfigured.
const status = (req, res) => {
  res.status(200).json({ configured: true });
};

module.exports = { chat, status };
