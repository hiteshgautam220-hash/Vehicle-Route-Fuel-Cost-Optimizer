/**
 * RouteWise Backend — Trip Routes
 * Endpoints for CRUD operations on trips and receipt file attachments.
 */

const express = require('express');
const router = express.Router();
const {
    createTrip,
    getTrips,
    getTripStats,
    getTripById,
    updateTrip,
    deleteTrip,
    uploadTripAttachment,
    getTripAttachment
} = require('../controllers/tripController');
const { protect } = require('../middleware/auth');
const { uploadTripAttachment: attachmentUploader } = require('../middleware/upload');

// All trip routes require authentication
router.use(protect);

router.get('/stats', getTripStats);

router.route('/')
    .get(getTrips)
    .post(createTrip);

router.route('/:id')
    .get(getTripById)
    .put(updateTrip)
    .delete(deleteTrip);

router.route('/:id/attachment')
    .get(getTripAttachment)
    .post(attachmentUploader, uploadTripAttachment);

module.exports = router;
