// Simple error class carrying an HTTP status code, used by controllers to
// signal expected failures (validation, auth, not found, etc.) to the
// centralized error handler.
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = AppError;
