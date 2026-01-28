const express = require('express');
const { query, validationResult } = require('express-validator');
const prisma = require('../services/database');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Get leaderboard
router.get('/',
  query('type').optional().isIn(['received', 'given']),
  query('period').optional().isIn(['all', 'month', 'week']),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('department').optional().isString(),
  validate,
  async (req, res, next) => {
    try {
      const type = req.query.type || 'received';
      const period = req.query.period || 'all';
      const limit = parseInt(req.query.limit) || 10;
      const department = req.query.department;

      let dateFilter = {};
      const now = new Date();

      if (period === 'month') {
        dateFilter = {
          createdAt: {
            gte: new Date(now.getFullYear(), now.getMonth(), 1)
          }
        };
      } else if (period === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        dateFilter = { createdAt: { gte: weekAgo } };
      }

      // For time-filtered queries, we need to aggregate from kudos
      if (period !== 'all') {
        const userField = type === 'received' ? 'receiverId' : 'giverId';

        const kudosAgg = await prisma.kudos.groupBy({
          by: [userField],
          where: dateFilter,
          _count: { id: true },
          _sum: { points: true },
          orderBy: { _count: { id: 'desc' } },
          take: limit
        });

        const userIds = kudosAgg.map(k => k[userField]);
        const users = await prisma.user.findMany({
          where: {
            id: { in: userIds },
            isActive: true,
            ...(department && { department })
          },
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            department: true
          }
        });

        const userMap = new Map(users.map(u => [u.id, u]));

        const leaderboard = kudosAgg
          .map((item, index) => {
            const user = userMap.get(item[userField]);
            if (!user) return null;
            return {
              rank: index + 1,
              user,
              count: item._count.id,
              points: item._sum.points || 0
            };
          })
          .filter(Boolean);

        return res.json({
          type,
          period,
          leaderboard
        });
      }

      // For all-time, use the cached totals
      const orderField = type === 'received' ? 'totalReceived' : 'totalGiven';

      const users = await prisma.user.findMany({
        where: {
          isActive: true,
          ...(department && { department })
        },
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          department: true,
          totalGiven: true,
          totalReceived: true
        },
        orderBy: { [orderField]: 'desc' },
        take: limit
      });

      const leaderboard = users.map((user, index) => ({
        rank: index + 1,
        user: {
          id: user.id,
          name: user.name,
          avatarUrl: user.avatarUrl,
          department: user.department
        },
        count: type === 'received' ? user.totalReceived : user.totalGiven
      }));

      res.json({
        type,
        period,
        leaderboard
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get department leaderboard
router.get('/departments',
  query('period').optional().isIn(['all', 'month', 'week']),
  validate,
  async (req, res, next) => {
    try {
      const period = req.query.period || 'all';

      let dateFilter = {};
      const now = new Date();

      if (period === 'month') {
        dateFilter = {
          createdAt: {
            gte: new Date(now.getFullYear(), now.getMonth(), 1)
          }
        };
      } else if (period === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        dateFilter = { createdAt: { gte: weekAgo } };
      }

      // Get all kudos with receiver department info
      const kudos = await prisma.kudos.findMany({
        where: dateFilter,
        include: {
          receiver: { select: { department: true } }
        }
      });

      // Aggregate by department
      const deptStats = {};
      for (const k of kudos) {
        const dept = k.receiver.department || 'No Department';
        if (!deptStats[dept]) {
          deptStats[dept] = { kudosCount: 0, totalPoints: 0 };
        }
        deptStats[dept].kudosCount++;
        deptStats[dept].totalPoints += k.points;
      }

      const leaderboard = Object.entries(deptStats)
        .map(([department, stats]) => ({ department, ...stats }))
        .sort((a, b) => b.kudosCount - a.kudosCount);

      res.json({
        period,
        leaderboard
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
