const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const storage = multer.diskStorage({
  // Vercel only allows writing to the temp folder; the file is moved to Cloudinary right after
  destination: process.env.VERCEL ? os.tmpdir() : path.join(__dirname, '..', 'uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ok = /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype);
  if (ok) return cb(null, true);
  cb(new Error('Only image files are allowed'));
};

module.exports = multer({ storage, fileFilter, limits: { fileSize: 2 * 1024 * 1024 } });
