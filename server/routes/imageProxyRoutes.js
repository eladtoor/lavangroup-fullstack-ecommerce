const express = require('express');
const router = express.Router();
const { uploadExternalImageToCloudinary } = require('../controllers/imageProxyController');

const { adminOnly } = require('../middleware/authMiddleware');

// POST /api/images/proxy - Upload external image to Cloudinary (admin panel only)
router.post('/proxy', adminOnly, uploadExternalImageToCloudinary);

module.exports = router;

