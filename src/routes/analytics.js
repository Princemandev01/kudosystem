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

// Get overall system stats
router.get('/overview', async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalKudos,
      totalPoints,
      totalBadgesEarned,
      recentKudos
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.kudos.count(),
      prisma.kudos.aggregate({ _sum: { points: true } }),
      prisma.userBadge.count(),
      prisma.kudos.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
          }
        }
      })
    ]);

    res.json({
      totalUsers,
      activeUsers,
      totalKudos,
      totalPoints: totalPoints._sum.points || 0,
      totalBadgesEarned,
      kudosThisWeek: recentKudos,
      averageKudosPerUser: totalUsers > 0 ? (totalKudos / totalUsers).toFixed(2) : 0
    });
  } catch (error) {
    next(error);
  }
});

// Get kudos trends over time
router.get('/trends',
  query('days').optional().isInt({ min: 7, max: 365 }),
  query('groupBy').optional().isIn(['day', 'week', 'month']),
  validate,
  async (req, res, next) => {
    try {
      const days = parseInt(req.query.days) || 30;
      const groupBy = req.query.groupBy || 'day';

      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const kudos = await prisma.kudos.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true, points: true }
      });

      // Group by time period
      const trends = {};

      for (const k of kudos) {
        let key;
        const date = new Date(k.createdAt);

        if (groupBy === 'day') {
          key = date.toISOString().split('T')[0];
        } else if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }

        if (!trends[key]) {
          trends[key] = { count: 0, points: 0 };
        }
        trends[key].count++;
        trends[key].points += k.points;
      }

      const data = Object.entries(trends)
        .map(([date, stats]) => ({ date, ...stats }))
        .sort((a, b) => a.date.localeCompare(b.date));

      res.json({
        period: { days, groupBy },
        data
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get category breakdown
router.get('/categories',
  query('period').optional().isIn(['all', 'month', 'week']),
  validate,
  async (req, res, next) => {
    try {
      const period = req.query.period || 'all';

      let dateFilter = {};
      const now = new Date();

      if (period === 'month') {
        dateFilter = {
          createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) }
        };
      } else if (period === 'week') {
        dateFilter = {
          createdAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) }
        };
      }

      const categories = await prisma.category.findMany({
        where: { isActive: true },
        include: {
          kudos: {
            where: dateFilter,
            select: { id: true, points: true }
          }
        }
      });

      const breakdown = categories.map(cat => ({
        id: cat.id,
        name: cat.name,
        emoji: cat.emoji,
        kudosCount: cat.kudos.length,
        totalPoints: cat.kudos.reduce((sum, k) => sum + k.points, 0)
      })).sort((a, b) => b.kudosCount - a.kudosCount);

      const total = breakdown.reduce((sum, cat) => sum + cat.kudosCount, 0);

      res.json({
        period,
        total,
        breakdown: breakdown.map(cat => ({
          ...cat,
          percentage: total > 0 ? ((cat.kudosCount / total) * 100).toFixed(1) : 0
        }))
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get department analytics
router.get('/departments', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        department: true,
        totalGiven: true,
        totalReceived: true
      }
    });

    const deptStats = {};

    for (const user of users) {
      const dept = user.department || 'No Department';
      if (!deptStats[dept]) {
        deptStats[dept] = { userCount: 0, totalGiven: 0, totalReceived: 0 };
      }
      deptStats[dept].userCount++;
      deptStats[dept].totalGiven += user.totalGiven;
      deptStats[dept].totalReceived += user.totalReceived;
    }

    const departments = Object.entries(deptStats)
      .map(([name, stats]) => ({
        name,
        ...stats,
        avgGivenPerUser: stats.userCount > 0 ? (stats.totalGiven / stats.userCount).toFixed(2) : 0,
        avgReceivedPerUser: stats.userCount > 0 ? (stats.totalReceived / stats.userCount).toFixed(2) : 0
      }))
      .sort((a, b) => b.totalReceived - a.totalReceived);

    res.json({ departments });
  } catch (error) {
    next(error);
  }
});

// Get engagement metrics
router.get('/engagement', async (req, res, next) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Users who have given kudos in the last 30 days
    const activeGivers = await prisma.kudos.groupBy({
      by: ['giverId'],
      where: { createdAt: { gte: thirtyDaysAgo } }
    });

    // Users who have received kudos in the last 30 days
    const activeReceivers = await prisma.kudos.groupBy({
      by: ['receiverId'],
      where: { createdAt: { gte: thirtyDaysAgo } }
    });

    const totalUsers = await prisma.user.count({ where: { isActive: true } });

    // Users who never gave or received
    const usersWithActivity = await prisma.user.count({
      where: {
        isActive: true,
        OR: [
          { totalGiven: { gt: 0 } },
          { totalReceived: { gt: 0 } }
        ]
      }
    });

    res.json({
      period: 'last_30_days',
      totalUsers,
      activeGivers: activeGivers.length,
      activeReceivers: activeReceivers.length,
      giverEngagementRate: totalUsers > 0 ? ((activeGivers.length / totalUsers) * 100).toFixed(1) : 0,
      receiverEngagementRate: totalUsers > 0 ? ((activeReceivers.length / totalUsers) * 100).toFixed(1) : 0,
      overallEngagementRate: totalUsers > 0 ? ((usersWithActivity / totalUsers) * 100).toFixed(1) : 0
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
