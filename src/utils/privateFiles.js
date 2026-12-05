const path = require('path');
const fs = require('fs');

const PRIVATE_ROOT = path.join(__dirname, '..', 'private');

// Stream a private file inline. `folder` is 'materials' or 'assignments'.
// path.basename() blocks any ../ traversal in the stored name.
const sendPrivateFile = (res, folder, storedName, downloadName) => {
  const safe = path.basename(String(storedName || ''));
  const full = path.join(PRIVATE_ROOT, folder, safe);
  if (!safe || !fs.existsSync(full)) {
    res.status(404);
    throw new Error('File not found');
  }
  res.setHeader('Content-Disposition', `inline; filename="${String(downloadName || safe).replace(/[^\w.\- ]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(full);
};

module.exports = { sendPrivateFile };
