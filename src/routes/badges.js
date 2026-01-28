const express = require('express');
const { body, param, validationResult } = require('express-validator');
const prisma = require('../services/database');
const BadgeService = require('../services/badges');
const AuditService = require('../services/audit');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Get all badges
router.get('/', async (req, res, next) => {
  try {
    const badges = await BadgeService.getAllBadges();
    res.json(badges);
  } catch (error) {
    next(error);
  }
});

// Get badge by ID
router.get('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const badge = await prisma.badge.findUnique({
        where: { id: req.params.id },
        include: {
          users: {
            include: {
              user: { select: { id: true, name: true, avatarUrl: true } }
            },
            orderBy: { earnedAt: 'desc' },
            take: 10
          }
        }
      });

      if (!badge) {
        return res.status(404).json({ error: 'Badge not found' });
      }

      res.json({
        ...badge,
        earnedCount: badge.users.length,
        recentEarners: badge.users.map(ub => ({
          user: ub.user,
          earnedAt: ub.earnedAt
        }))
      });
    } catch (error) {
      next(error);
    }
  }
);

// Create badge (admin)
router.post('/',
  body('name').isString().trim().isLength({ min: 2, max: 50 }),
  body('description').isString().trim().isLength({ min: 5, max: 200 }),
  body('emoji').isString().trim().isLength({ min: 1, max: 10 }),
  body('requirement').isObject(),
  validate,
  async (req, res, next) => {
    try {
      const { name, description, emoji, requirement } = req.body;

      // Validate requirement structure
      if (!requirement.type || !['kudos_given', 'kudos_received', 'streak'].includes(requirement.type)) {
        return res.status(400).json({
          error: 'Invalid requirement type. Must be: kudos_given, kudos_received, or streak'
        });
      }

      const badge = await prisma.badge.create({
        data: {
          name,
          description,
          emoji,
          requirement: JSON.stringify(requirement)
        }
      });

      await AuditService.log('BADGE_CREATED', 'Badge', badge.id, null, { name });
      res.status(201).json(badge);
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'Badge name already exists' });
      }
      next(error);
    }
  }
);

// Update badge (admin)
router.patch('/:id',
  param('id').isUUID(),
  body('name').optional().isString().trim().isLength({ min: 2, max: 50 }),
  body('description').optional().isString().trim().isLength({ min: 5, max: 200 }),
  body('emoji').optional().isString().trim().isLength({ min: 1, max: 10 }),
  validate,
  async (req, res, next) => {
    try {
      const { name, description, emoji } = req.body;

      const badge = await prisma.badge.update({
        where: { id: req.params.id },
        data: {
          ...(name && { name }),
          ...(description && { description }),
          ...(emoji && { emoji })
        }
      });

      await AuditService.log('BADGE_UPDATED', 'Badge', badge.id, null, { name });
      res.json(badge);
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Badge not found' });
      }
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'Badge name already exists' });
      }
      next(error);
    }
  }
);

// Delete badge (admin)
router.delete('/:id',
  param('id').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      // Delete user badges first (cascade)
      await prisma.userBadge.deleteMany({
        where: { badgeId: req.params.id }
      });

      await prisma.badge.delete({
        where: { id: req.params.id }
      });

      await AuditService.log('BADGE_DELETED', 'Badge', req.params.id);
      res.status(204).send();
    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({ error: 'Badge not found' });
      }
      next(error);
    }
  }
);

// Manually check badges for a user (trigger recalculation)
router.post('/check/:userId',
  param('userId').isUUID(),
  validate,
  async (req, res, next) => {
    try {
      const newBadges = await BadgeService.checkAndAwardBadges(req.params.userId);
      res.json({
        newBadges,
        message: newBadges.length > 0
          ? `Earned ${newBadges.length} new badge(s)!`
          : 'No new badges earned'
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
