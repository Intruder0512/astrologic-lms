const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Course materials (PDFs) are kept outside the public /uploads folder and are
// only served to enrolled students and staff via GET /api/learn/lessons/:id/file
const uploadDir = path.join(__dirname, '..', 'private', 'materials');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

module.exports = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => cb(null, `mat-${Date.now()}-${Math.round(Math.random() * 1e9)}.pdf`),
  }),
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === '.pdf') return cb(null, true);
    cb(new Error('Only PDF files can be uploaded as course material'), false);
  },
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});
