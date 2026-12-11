const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { HttpError } = require('../middleware/errors');

// Cloud upload (Cloudinary) when CLOUDINARY_URL is set; local disk fallback for development.
const useCloud = !!process.env.CLOUDINARY_URL;
let cloudinary = null;
if (useCloud) cloudinary = require('cloudinary').v2; // reads CLOUDINARY_URL automatically

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.mimetype)) {
      return cb(new HttpError(400, 'Only PNG, JPG or WEBP images are allowed'));
    }
    cb(null, true);
  },
});

async function storeImage(file) {
  if (useCloud) {
    return new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'campus-booking' }, (err, result) => (err ? reject(err) : resolve(result.secure_url)))
        .end(file.buffer);
    });
  }
  const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
  const name = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  fs.writeFileSync(path.join(uploadDir, name), file.buffer);
  return `/uploads/${name}`;
}

module.exports = { upload, storeImage, uploadDir };
