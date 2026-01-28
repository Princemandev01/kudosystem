const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const KudosService = require('../services/kudos');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Get kudos feed
router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
  async (req, res, next) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;

      const result = await KudosService.getFeed({ page, limit });
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

// Get single kudos
router.get('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const kudos = await KudosService.getById(req.params.id);

      if (!kudos) {
        return res.status(404).json({ error: 'Kudos not found' });
      }

      res.json(kudos);
    } catch (error) {
      next(error);
    }
  }
);

// Create new kudos
router.post('/',
  body('giverId').isUUID(),
  body('receiverId').isUUID(),
  body('categoryId').isUUID(),
  body('message').isString().trim().isLength({ min: 5, max: 500 }),
  body('isPublic').optional().isBoolean(),
  validate,
  async (req, res, next) => {
    try {
      const { giverId, receiverId, categoryId, message, isPublic } = req.body;

      const kudos = await KudosService.create({
        giverId,
        receiverId,
        categoryId,
        message,
        isPublic
      });

      res.status(201).json(kudos);
    } catch (error) {
      if (error.message.includes('Cannot give kudos to yourself') ||
          error.message.includes('No kudos remaining') ||
          error.message.includes('not found') ||
          error.message.includes('inactive')) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  }
);

// Delete kudos (within grace period)
router.delete('/:id',
  param('id').isUUID(),
  body('userId').isUUID(), // The user requesting deletion
  validate,
  async (req, res, next) => {
    try {
      await KudosService.delete(req.params.id, req.body.userId);
      res.status(204).send();
    } catch (error) {
      if (error.message.includes('not found')) {
        return res.status(404).json({ error: error.message });
      }
      if (error.message.includes('Not authorized') ||
          error.message.includes('Can only delete')) {
        return res.status(403).json({ error: error.message });
      }
      next(error);
    }
  }
);

module.exports = router;
