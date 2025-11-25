const cloudinary = require('cloudinary').v2;
const logger = require('../../utils/logger/app-logger');

const cloudinaryConfig = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
};

// Configure Cloudinary
cloudinary.config(cloudinaryConfig);

// Cloudinary utility functions
const cloudinaryUtils = {
  // Upload image
  async uploadImage(file, folder = 'bookstore') {
    try {
      const result = await cloudinary.uploader.upload(file, {
        folder: `${folder}/images`,
        resource_type: 'image',
        quality: 'auto',
        fetch_format: 'auto'
      });

      return {
        public_id: result.public_id,
        url: result.secure_url,
        format: result.format,
        bytes: result.bytes
      };
    } catch (error) {
      logger.error('Cloudinary upload error:', error);
      throw new Error('Image upload failed');
    }
  },

  // Upload document
  async uploadDocument(file, folder = 'bookstore') {
    try {
      const result = await cloudinary.uploader.upload(file, {
        folder: `${folder}/documents`,
        resource_type: 'raw'
      });

      return {
        public_id: result.public_id,
        url: result.secure_url,
        bytes: result.bytes
      };
    } catch (error) {
      logger.error('Cloudinary document upload error:', error);
      throw new Error('Document upload failed');
    }
  },

  // Delete asset
  async deleteAsset(publicId) {
    try {
      const result = await cloudinary.uploader.destroy(publicId);
      return result;
    } catch (error) {
      logger.error('Cloudinary delete error:', error);
      throw new Error('Asset deletion failed');
    }
  },

  // Generate image URL with transformations
  generateImageUrl(publicId, transformations = {}) {
    const defaultTransformations = {
      width: 400,
      height: 600,
      crop: 'fill',
      quality: 'auto',
      format: 'webp'
    };

    const finalTransformations = { ...defaultTransformations, ...transformations };
    
    return cloudinary.url(publicId, {
      ...finalTransformations,
      secure: true
    });
  }
};

module.exports = cloudinaryUtils;