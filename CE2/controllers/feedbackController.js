/**
 * RouteWise Backend — Feedback & Community Controller
 * Saves user suggestions, rate updates, bug reports, and emits notifications.
 */

const Feedback = require('../models/Feedback');
const appEvents = require('../utils/appEvents');
const { requireDbOrFallback } = require('../config/db');
const { parseBody, feedbackSchema } = require('../utils/validation');

const MAX_FALLBACK_FEEDBACK = 200;
const memoryFeedbackFallback = [];

// @desc    Submit user feedback or inquiry
// @route   POST /api/feedback
// @access  Public (optional auth attaches user ID)
async function submitFeedback(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(feedbackSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const feedbackData = {
            name: data.name.trim(),
            email: data.email.toLowerCase(),
            topic: data.topic.trim(),
            subject: data.subject.trim(),
            message: data.message.trim(),
            user: req.user ? req.user._id : null
        };

        let savedRecord;
        if (mode === 'db') {
            savedRecord = await Feedback.create(feedbackData);
        } else {
            savedRecord = {
                _id: 'fb_' + Date.now(),
                ...feedbackData,
                createdAt: new Date().toISOString()
            };
            memoryFeedbackFallback.unshift(savedRecord);
            if (memoryFeedbackFallback.length > MAX_FALLBACK_FEEDBACK) {
                memoryFeedbackFallback.length = MAX_FALLBACK_FEEDBACK;
            }
        }

        // Emit application event
        appEvents.emit('feedback:received', {
            id: savedRecord._id,
            name: savedRecord.name,
            email: savedRecord.email,
            topic: savedRecord.topic,
            subject: savedRecord.subject
        });

        res.status(201).json({
            success: true,
            message: 'Thank you for your feedback! The RouteWise team has received your message.',
            feedbackId: savedRecord._id
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get all feedback messages
// @route   GET /api/feedback
// @access  Private (Admin / Fleet Manager)
async function getFeedback(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        if (mode === 'fallback') {
            return res.status(200).json({
                success: true,
                count: memoryFeedbackFallback.length,
                feedback: memoryFeedbackFallback
            });
        }

        const list = await Feedback.find().sort({ createdAt: -1 }).populate('user', 'name email');

        res.status(200).json({
            success: true,
            count: list.length,
            feedback: list
        });
    } catch (err) {
        next(err);
    }
}

module.exports = {
    submitFeedback,
    getFeedback
};
