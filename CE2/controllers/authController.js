/**
 * RouteWise Backend — Auth Controller
 * Handles user registration, login, profile updates, JWT generation,
 * and avatar uploads.
 * Demonstrates bcrypt password hashing, JWT generation, and graceful in-memory
 * fallback when MongoDB is offline.
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const appEvents = require('../utils/appEvents');
const { JWT_SECRET } = require('../middleware/auth');
const { requireDbOrFallback } = require('../config/db');
const { deleteUploadedFile, deleteStoredUpload } = require('../middleware/upload');
const {
    parseBody,
    registerSchema,
    loginSchema,
    updateProfileSchema
} = require('../utils/validation');

// Development-only in-memory user registry (never pre-seeded with hardcoded credentials)
const memoryUsers = [];

const COMMON_PASSWORDS = new Set([
    'password123',
    'password1234',
    '1234567890',
    '123456789012',
    'qwerty12345',
    'admin12345',
    'adminpassword123',
    'routewise123',
    'letmein1234',
    'welcome1234',
    'iloveyou123'
]);

function getMemoryUsers() {
    return memoryUsers;
}

/**
 * Helper to generate JWT token
 */
function generateToken(id) {
    const expire = process.env.JWT_EXPIRE || '7d';
    return jwt.sign({ id: String(id) }, JWT_SECRET, { expiresIn: expire });
}

/**
 * Helper to send token response
 */
function sendTokenResponse(user, statusCode, res, message = 'Success') {
    const token = generateToken(user._id);

    res.status(statusCode).json({
        success: true,
        message,
        token,
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            fuelPreference: user.fuelPreference,
            vehicleMileage: user.vehicleMileage,
            avatar: user.avatar,
            createdAt: user.createdAt
        }
    });
}

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
async function register(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(registerSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const { name, email, password, fuelPreference, vehicleMileage } = data;

        if (COMMON_PASSWORDS.has(password.toLowerCase())) {
            return res.status(400).json({
                success: false,
                message: 'Please choose a stronger password that is not commonly used.'
            });
        }

        const cleanEmail = email.toLowerCase();

        if (mode === 'db') {
            const existingUser = await User.findOne({ email: cleanEmail });
            if (existingUser) {
                return res.status(409).json({
                    success: false,
                    message: `An account with email '${cleanEmail}' is already registered. Please sign in.`
                });
            }

            const user = await User.create({
                name,
                email: cleanEmail,
                password,
                fuelPreference: fuelPreference || 'cng',
                vehicleMileage: vehicleMileage !== undefined ? vehicleMileage : 24
            });

            appEvents.emit('user:registered', {
                id: user._id,
                email: user.email,
                name: user.name
            });

            return sendTokenResponse(user, 201, res, 'Account created successfully!');
        }

        // Memory fallback mode (development/test only)
        const existingMemUser = memoryUsers.find(u => u.email === cleanEmail);
        if (existingMemUser) {
            return res.status(409).json({
                success: false,
                message: `An account with email '${cleanEmail}' is already registered. Please sign in.`
            });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const newMemUser = {
            _id: 'usr_' + Date.now() + Math.floor(Math.random() * 1000),
            name,
            email: cleanEmail,
            passwordHash,
            role: 'user',
            fuelPreference: fuelPreference || 'cng',
            vehicleMileage: vehicleMileage !== undefined ? vehicleMileage : 24,
            avatar: null,
            createdAt: new Date().toISOString()
        };
        memoryUsers.push(newMemUser);

        appEvents.emit('user:registered', {
            id: newMemUser._id,
            email: newMemUser.email,
            name: newMemUser.name
        });

        sendTokenResponse(newMemUser, 201, res, 'Account created successfully!');
    } catch (err) {
        next(err);
    }
}

// @desc    Login existing user
// @route   POST /api/auth/login
// @access  Public
async function login(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(loginSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: 'Invalid input.'
            });
        }

        const cleanEmail = data.email.toLowerCase();
        const { password } = data;

        if (mode === 'db') {
            const user = await User.findOne({ email: cleanEmail }).select('+password');
            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid email or password.'
                });
            }

            const isMatch = await user.comparePassword(password);
            if (!isMatch) {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid email or password.'
                });
            }

            appEvents.emit('user:login', { id: user._id, email: user.email });
            return sendTokenResponse(user, 200, res, `Welcome back, ${user.name}!`);
        }

        // Memory fallback mode (development/test only)
        const memUser = memoryUsers.find(u => u.email === cleanEmail);
        if (!memUser) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        const isMatch = await bcrypt.compare(password, memUser.passwordHash);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        appEvents.emit('user:login', { id: memUser._id, email: memUser.email });
        sendTokenResponse(memUser, 200, res, `Welcome back, ${memUser.name}!`);
    } catch (err) {
        next(err);
    }
}

// @desc    Get current logged in user profile
// @route   GET /api/auth/me
// @access  Private (Protected)
async function getMe(req, res, next) {
    try {
        res.status(200).json({
            success: true,
            user: req.user
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Update current user profile
// @route   PUT /api/auth/profile
// @access  Private (Protected)
async function updateProfile(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(updateProfileSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const { name, fuelPreference, vehicleMileage } = data;

        if (mode === 'db') {
            const updates = {};
            if (name !== undefined) updates.name = name;
            if (fuelPreference !== undefined) updates.fuelPreference = fuelPreference;
            if (vehicleMileage !== undefined) updates.vehicleMileage = vehicleMileage;

            const updatedUser = await User.findByIdAndUpdate(
                req.user._id,
                updates,
                { new: true, runValidators: true }
            );

            return res.status(200).json({
                success: true,
                message: 'Profile updated successfully',
                user: updatedUser
            });
        }

        // Memory fallback mode (development/test only)
        const user = memoryUsers.find(u => String(u._id) === String(req.user._id));
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }
        if (name !== undefined) user.name = name;
        if (fuelPreference !== undefined) user.fuelPreference = fuelPreference;
        if (vehicleMileage !== undefined) user.vehicleMileage = vehicleMileage;

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            user
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Upload profile avatar image
// @route   POST /api/auth/avatar
// @access  Private (Protected)
async function uploadAvatar(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) {
            if (req.file) deleteUploadedFile(req.file.path);
            return;
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please select an image file to upload as your avatar.'
            });
        }

        const avatarUrl = `/uploads/avatars/${req.file.filename}`;

        if (mode === 'db') {
            const existing = await User.findById(req.user._id);
            if (!existing) {
                deleteUploadedFile(req.file.path);
                return res.status(404).json({ success: false, message: 'User not found.' });
            }
            const previousAvatar = existing.avatar;
            existing.avatar = avatarUrl;
            await existing.save();
            if (previousAvatar && previousAvatar !== avatarUrl) {
                deleteStoredUpload(previousAvatar);
            }

            return res.status(200).json({
                success: true,
                message: 'Avatar uploaded and updated successfully!',
                avatar: avatarUrl,
                user: existing
            });
        }

        const user = memoryUsers.find(u => String(u._id) === String(req.user._id));
        if (!user) {
            deleteUploadedFile(req.file.path);
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }
        const previousAvatar = user.avatar;
        user.avatar = avatarUrl;
        if (previousAvatar && previousAvatar !== avatarUrl) {
            deleteStoredUpload(previousAvatar);
        }

        res.status(200).json({
            success: true,
            message: 'Avatar uploaded and updated successfully!',
            avatar: avatarUrl,
            user
        });
    } catch (err) {
        if (req.file) deleteUploadedFile(req.file.path);
        next(err);
    }
}

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Public
async function logout(req, res) {
    res.status(200).json({
        success: true,
        message: 'Successfully logged out. Client token cleared.'
    });
}

module.exports = {
    register,
    login,
    getMe,
    updateProfile,
    uploadAvatar,
    logout,
    getMemoryUsers
};
