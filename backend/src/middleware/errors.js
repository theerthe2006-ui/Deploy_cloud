export function notFound(req, res) { res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} was not found.` }); }
export function errorHandler(err, req, res, next) {
  console.error(err);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: 'Uploaded file exceeds the maximum allowed size limit.' });
  }
  if (err?.code === 'LIMIT_FILE_COUNT') {
    return res.status(413).json({ message: 'Too many files in upload.' });
  }
  const status = err.status || 500;
  res.status(status).json({ message: status === 500 ? 'An unexpected server error occurred.' : err.message });
}
