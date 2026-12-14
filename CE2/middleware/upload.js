/**
 * RouteWise Backend — File Upload Middleware (Multer + Magic-Byte Verification)
 * Validates MIME type, file extension, file size (2MB), and actual binary magic bytes.
 */

const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure upload directories exist
const baseUploadDir = path.join(__dirname, '..', 'uploads');
const avatarUploadDir = path.join(baseUploadDir, 'avatars');
const tripUploadDir = path.join(baseUploadDir, 'trips');

[baseUploadDir, avatarUploadDir, tripUploadDir].forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const TRIP_EXTENSIONS = [...IMAGE_EXTENSIONS, '.pdf'];
const TRIP_MIME_TYPES = [...IMAGE_MIME_TYPES, 'application/pdf'];

/**
 * Safely deletes a file from disk if it exists.
 */
function deleteUploadedFile(filePath) {
    if (!filePath) return;
    try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (_) {}
}

/**
 * Resolves a stored attachment/avatar URL like `/uploads/trips/file.png` to an on-disk path
 * strictly within `baseUploadDir`, returning null if invalid or outside baseUploadDir.
 */
function resolveStoredUploadPath(storedUrl) {
    if (!storedUrl || typeof storedUrl !== 'string') return null;
    const match = storedUrl.match(/^\/uploads\/(avatars|trips)\/([^/\\]+)$/);
    if (!match) return null;

    const targetDir = match[1] === 'avatars' ? avatarUploadDir : tripUploadDir;
    const filename = path.basename(match[2]);
    const resolved = path.resolve(targetDir, filename);
    if (!resolved.startsWith(path.resolve(targetDir) + path.sep)) {
        return null;
    }
    return resolved;
}

/**
 * Deletes an old stored upload given its stored `/uploads/...` path.
 */
function deleteStoredUpload(storedUrl) {
    const resolved = resolveStoredUploadPath(storedUrl);
    if (resolved) {
        deleteUploadedFile(resolved);
    }
}

/**
 * Reads the first 12 bytes of a file and verifies its binary signature matches its extension.
 */
function verifyMagicBytes(filePath, ext) {
    let fd;
    try {
        fd = fs.openSync(filePath, 'r');
        const buf = Buffer.alloc(12);
        const bytesRead = fs.readSync(fd, buf, 0, 12, 0);

        if (ext === '.jpg' || ext === '.jpeg') {
            return bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
        }
        if (ext === '.png') {
            return (
                bytesRead >= 8 &&
                buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
                buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
            );
        }
        if (ext === '.webp') {
            return (
                bytesRead >= 12 &&
                buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
                buf.subarray(8, 12).toString('ascii') === 'WEBP'
            );
        }
        if (ext === '.pdf') {
            return bytesRead >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
        }
        return false;
    } catch (e) {
        return false;
    } finally {
        if (fd !== undefined) {
            try { fs.closeSync(fd); } catch (e) {}
        }
    }
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'avatar') {
            cb(null, avatarUploadDir);
        } else {
            cb(null, tripUploadDir);
        }
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    }
});

function createFileFilter(allowedExtensions, allowedMimeTypes) {
    return (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const mime = file.mimetype;
        if (allowedExtensions.includes(ext) && allowedMimeTypes.includes(mime)) {
            cb(null, true);
        } else {
            cb(new Error(`Invalid file type. Only ${allowedExtensions.join(', ')} files are allowed.`), false);
        }
    };
}

const maxFileSize = (parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 2) * 1024 * 1024; // 2MB default

const avatarUpload = multer({
    storage,
    fileFilter: createFileFilter(IMAGE_EXTENSIONS, IMAGE_MIME_TYPES),
    limits: { fileSize: maxFileSize }
});

const tripUpload = multer({
    storage,
    fileFilter: createFileFilter(TRIP_EXTENSIONS, TRIP_MIME_TYPES),
    limits: { fileSize: maxFileSize }
});

/**
 * Wrapper middleware for handling multer errors and verifying file magic bytes.
 */
function handleUpload(uploader) {
    return (req, res, next) => {
        uploader(req, res, (err) => {
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({
                        success: false,
                        message: `File too large. Maximum allowed size is ${maxFileSize / (1024 * 1024)}MB.`
                    });
                }
                return res.status(400).json({
                    success: false,
                    message: `File upload error: ${err.message}`
                });
            } else if (err) {
                return res.status(400).json({
                    success: false,
                    message: err.message
                });
            }

            if (req.file) {
                const ext = path.extname(req.file.originalname).toLowerCase();
                if (!verifyMagicBytes(req.file.path, ext)) {
                    deleteUploadedFile(req.file.path);
                    req.file = undefined;
                    return res.status(400).json({
                        success: false,
                        message: 'File content does not match its declared type.'
                    });
                }
            }

            next();
        });
    };
}

module.exports = {
    uploadAvatar: handleUpload(avatarUpload.single('avatar')),
    uploadTripAttachment: handleUpload(tripUpload.single('attachment')),
    deleteUploadedFile,
    deleteStoredUpload,
    resolveStoredUploadPath,
    avatarUploadDir,
    tripUploadDir
};
