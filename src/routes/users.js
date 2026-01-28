const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const prisma = require('../services/database');
const AuditService = require('../services/audit');

const router = express.Router();

// Validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Get all users
router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('department').optional().isString(),
  validate,
  async (req, res, next) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const skip = (page - 1) * limit;

      const where = {
        isActive: true,
        ...(req.query.department && { department: req.query.department })
      };

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            name: true,
            email: true,
            department: true,
            avatarUrl: true,
            totalGiven: true,
            totalReceived: true,
            createdAt: true
          },
          orderBy: { name: 'asc' },
          skip,
          take: limit
        }),
        prisma.user.count({ where })
      ]);

      res.json({
        users,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) }
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get user by ID
router.get('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          name: true,
          email: true,
          department: true,
          avatarUrl: true,
          kudosBalance: true,
          totalGiven: true,
          totalReceived: true,
          createdAt: true,
          badges: {
            include: { badge: true },
            orderBy: { earnedAt: 'desc' }
          }
        }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json(user);
    } catch (error) {
      next(error);
    }
  }
);

// Create user
router.post('/',
  body('email').isEmail().normalizeEmail(),
  body('name').isString().trim().isLength({ min: 2, max: 100 }),
  body('department').optional().isString().trim(),
  body('avatarUrl').optional().isURL(),
  validate,
  async (req, res, next) => {
    try {
      const { email, name, department, avatarUrl } = req.body;

      // Check if email already exists
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return res.status(409).json({ error: 'Email already registered' });
      }

      const user = await prisma.user.create({
        data: { email, name, department, avatarUrl },
        select: {
          id: true,
          name: true,
          email: true,
          department: true,
          avatarUrl: true,
          kudosBalance: true,
          createdAt: true
        }
      });

      await AuditService.log('USER_CREATED', 'User', user.id, user.id);
      res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  }
);

// Update user
router.patch('/:id',
  param('id').isUUID(),
  body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
  body('department').optional().isString().trim(),
  body('avatarUrl').optional().isURL(),
  validate,
  async (req, res, next) => {
    try {
      const { name, department, avatarUrl } = req.body;

      const user = await prisma.user.update({
        where: { id: req.params.id },
        data: {
          ...(name && { name }),
          ...(department !== undefined && { department }),
          ...(avatarUrl && { avatarUrl })
        },
        select: {
          id: true,
          name: true,
          email: true,
          department: true,
          avatarUrl: true,
          kudosBalance: true,
          totalGiven: true,
          totalReceived: true
        }
      });

      await AuditService.log('USER_UPDATED', 'User', user.id, user.id);
      res.json(user);
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'User not found' });
      }
      next(error);
    }
  }
);

// Deactivate user (soft delete)
router.delete('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      await prisma.user.update({
        where: { id: req.params.id },
        data: { isActive: false }
      });

      await AuditService.log('USER_DEACTIVATED', 'User', req.params.id, req.params.id);
      res.status(204).send();
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'User not found' });
      }
      next(error);
    }
  }
);

// Get user's kudos history
router.get('/:id/kudos',
  param('id').isUUID(),
  query('type').optional().isIn(['given', 'received']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const type = req.query.type || 'received';
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const skip = (page - 1) * limit;

      const where = type === 'received' ? { receiverId: id } : { giverId: id };

      const [kudos, total] = await Promise.all([
        prisma.kudos.findMany({
          where,
          include: {
            giver: { select: { id: true, name: true, avatarUrl: true } },
            receiver: { select: { id: true, name: true, avatarUrl: true } },
            category: true
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit
        }),
        prisma.kudos.count({ where })
      ]);

      res.json({
        kudos,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) }
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
