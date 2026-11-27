const multer = require('multer');
const fs = require('fs');
const path = require('path');

// Ensure the avatars subdirectory exists
const avatarDir = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(avatarDir)) {
    fs.mkdirSync(avatarDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, avatarDir);
    },
    filename: function (req, file, cb) {
        // Cache-busting filename: avatar-{userId}-{timestamp}.{ext}
        const userId = req.params.id || 'unknown';
        const timestamp = Date.now();
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        cb(null, `avatar-${userId}-${timestamp}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only JPG, JPEG, PNG, and WEBP images are allowed.'), false);
    }
};

const avatarUpload = multer({
    storage,
    limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
    fileFilter
});

module.exports = avatarUpload;
