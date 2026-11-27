/**
 * @function asyncHandler
 * @description Wraps async route handlers to automatically catch errors and pass them to Express next().
 * @param {Function} fn - The asynchronous controller function.
 * @returns {Function} Express middleware function.
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    // Resolve the promise, and if it rejects, catch it and hand it to the Express global error handler
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

module.exports = asyncHandler;