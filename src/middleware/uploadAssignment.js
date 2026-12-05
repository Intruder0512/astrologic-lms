const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'private', 'assignments') // not under /uploads: served only through authenticated endpoints;
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const suffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `asg-${suffix}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'];

module.exports = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
    cb(new Error('Only PDF, JPG, PNG, DOC and DOCX files are allowed'), false);
  },
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
});
