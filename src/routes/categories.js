const express = require('express');
const { body, param, validationResult } = require('express-validator');
const prisma = require('../services/database');
const AuditService = require('../services/audit');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Get all categories
router.get('/', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' }
    });
    res.json(categories);
  } catch (error) {
    next(error);
  }
});

// Get category by ID
router.get('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const category = await prisma.category.findUnique({
        where: { id: req.params.id }
      });

      if (!category) {
        return res.status(404).json({ error: 'Category not found' });
      }

      res.json(category);
    } catch (error) {
      next(error);
    }
  }
);

// Create category (admin)
router.post('/',
  body('name').isString().trim().isLength({ min: 2, max: 50 }),
  body('description').optional().isString().trim().isLength({ max: 200 }),
  body('emoji').optional().isString().trim().isLength({ min: 1, max: 10 }),
  body('points').optional().isInt({ min: 1, max: 10 }),
  validate,
  async (req, res, next) => {
    try {
      const { name, description, emoji, points } = req.body;

      // Check if category name already exists
      const existing = await prisma.category.findUnique({ where: { name } });
      if (existing) {
        return res.status(409).json({ error: 'Category name already exists' });
      }

      const category = await prisma.category.create({
        data: {
          name,
          description,
          emoji: emoji || '⭐',
          points: points || 1
        }
      });

      await AuditService.log('CATEGORY_CREATED', 'Category', category.id, null, { name });
      res.status(201).json(category);
    } catch (error) {
      next(error);
    }
  }
);

// Update category (admin)
router.patch('/:id',
  param('id').isUUID(),
  body('name').optional().isString().trim().isLength({ min: 2, max: 50 }),
  body('description').optional().isString().trim().isLength({ max: 200 }),
  body('emoji').optional().isString().trim().isLength({ min: 1, max: 10 }),
  body('points').optional().isInt({ min: 1, max: 10 }),
  body('isActive').optional().isBoolean(),
  validate,
  async (req, res, next) => {
    try {
      const { name, description, emoji, points, isActive } = req.body;

      const category = await prisma.category.update({
        where: { id: req.params.id },
        data: {
          ...(name && { name }),
          ...(description !== undefined && { description }),
          ...(emoji && { emoji }),
          ...(points && { points }),
          ...(isActive !== undefined && { isActive })
        }
      });

      await AuditService.log('CATEGORY_UPDATED', 'Category', category.id, null, { name });
      res.json(category);
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Category not found' });
      }
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'Category name already exists' });
      }
      next(error);
    }
  }
);

// Delete category (soft delete)
router.delete('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      await prisma.category.update({
        where: { id: req.params.id },
        data: { isActive: false }
      });

      await AuditService.log('CATEGORY_DELETED', 'Category', req.params.id);
      res.status(204).send();
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Category not found' });
      }
      next(error);
    }
  }
);

// Get category stats
router.get('/:id/stats',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const [category, kudosCount, totalPoints] = await Promise.all([
        prisma.category.findUnique({ where: { id: req.params.id } }),
        prisma.kudos.count({ where: { categoryId: req.params.id } }),
        prisma.kudos.aggregate({
          where: { categoryId: req.params.id },
          _sum: { points: true }
        })
      ]);

      if (!category) {
        return res.status(404).json({ error: 'Category not found' });
      }

      res.json({
        ...category,
        stats: {
          kudosCount,
          totalPoints: totalPoints._sum.points || 0
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
