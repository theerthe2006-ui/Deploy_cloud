export function notFound(req, res) { res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} was not found.` }); }
export function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ message: status === 500 ? 'An unexpected server error occurred.' : err.message });
}
