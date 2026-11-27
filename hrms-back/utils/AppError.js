/**
 * @class AppError
 * @extends Error
 * @description Custom error class to handle predictable, operational errors in the API.
 */
class AppError extends Error {
  /**
   * @param {string} message - The error message to send to the client.
   * @param {number} statusCode - The HTTP status code (e.g., 400, 404, 500).
   */
  constructor(message, statusCode) {
    super(message);
    
    this.statusCode = statusCode;
    // If the status code starts with 4 (e.g., 400, 404), it's a client 'fail'. Otherwise, it's a server 'error'.
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    
    // We set this flag to true to identify errors we triggered intentionally.
    this.isOperational = true;

    // Capture the stack trace, but exclude this constructor class from polluting it.
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;