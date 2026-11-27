// Optional Cloudinary storage for profile pictures.
// Enabled only when CLOUDINARY_URL is set (cloudinary://API_KEY:API_SECRET@CLOUD_NAME).
// Without it the app keeps saving pictures in /uploads, exactly as before.
const fs = require('fs');
const logger = require('./logger');

const enabled = () => !!process.env.CLOUDINARY_URL;
const sdk = () => require('cloudinary').v2;

// middleware: runs after multer, moves the saved file to Cloudinary and sets req.file.url
const cloudify = async (req, res, next) => {
  if (!req.file || !enabled()) return next();
  try {
    const r = await sdk().uploader.upload(req.file.path, { folder: 'fittrack/avatars', resource_type: 'image' });
    req.file.url = r.secure_url;
    fs.unlink(req.file.path, () => {});
    next();
  } catch (err) {
    logger.error && logger.error('Cloudinary upload failed: ' + err.message);
    fs.unlink(req.file.path, () => {});
    next(new Error('Could not upload the picture. Please try again.'));
  }
};

const isCloud = (p) => typeof p === 'string' && p.includes('res.cloudinary.com');

const removeCloud = (url) => {
  if (!enabled() || !isCloud(url)) return;
  const m = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i);
  if (m) sdk().uploader.destroy(m[1]).catch(() => {});
};

module.exports = { cloudify, removeCloud, isCloud, enabled };
