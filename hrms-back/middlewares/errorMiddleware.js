const fs = require('fs');
const path = require('path');

/**
 * @function globalErrorHandler
 * @description Centralized error handling middleware. Formats errors into predictable JSON.
 */
const globalErrorHandler = (err, req, res, next) => {
  // Centralized Mongoose Error Mapping
  if (err.name === 'ValidationError') {
    err.statusCode = 400;
    err.status = 'fail';
    // Format the validation error messages cleanly
    const messages = Object.values(err.errors).map(el => el.message);
    err.message = `Validation failed: ${messages.join('. ')}`;
  } else if (err.name === 'CastError') {
    err.statusCode = 400;
    err.status = 'fail';
    err.message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    err.statusCode = 400;
    err.status = 'fail';
    const field = Object.keys(err.keyValue)[0];
    err.message = `Duplicate field value for '${field}'. Please use another value!`;
  }

  // Default to 500 Internal Server Error if the error doesn't have a status code
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  // Log the error to the server console for terminal visibility
  console.error("❌ Global Error Handler captured:", req.method, req.originalUrl, err);

  try {
    const errorLogPath = path.join(__dirname, '../last_error.log');
    fs.writeFileSync(errorLogPath, JSON.stringify({
      timestamp: new Date().toISOString(),
      method: req.method,
      url: req.originalUrl,
      name: err.name,
      message: err.message,
      statusCode: err.statusCode,
      stack: err.stack
    }, null, 2));
  } catch (e) {}

  // We structure the response exactly how our frontend Toast notifications will expect it
  res.status(err.statusCode).json({
    status: err.status,
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
};

module.exports = globalErrorHandler;