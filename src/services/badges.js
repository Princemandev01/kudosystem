const prisma = require('./database');
const AuditService = require('./audit');

const BadgeService = {
  // Check and award badges after kudos activity
  async checkAndAwardBadges(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { badges: { include: { badge: true } } }
    });

    if (!user) return [];

    const earnedBadgeIds = user.badges.map(ub => ub.badgeId);
    const allBadges = await prisma.badge.findMany();
    const newBadges = [];

    for (const badge of allBadges) {
      if (earnedBadgeIds.includes(badge.id)) continue;

      const requirement = JSON.parse(badge.requirement);
      const earned = await this.checkRequirement(user, requirement);

      if (earned) {
        await prisma.userBadge.create({
          data: { userId, badgeId: badge.id }
        });
        newBadges.push(badge);
        await AuditService.log('BADGE_EARNED', 'Badge', badge.id, userId, { badgeName: badge.name });
      }
    }

    return newBadges;
  },

  async checkRequirement(user, requirement) {
    switch (requirement.type) {
      case 'kudos_given':
        return user.totalGiven >= requirement.count;
      case 'kudos_received':
        return user.totalReceived >= requirement.count;
      case 'streak':
        return await this.checkStreak(user.id, requirement.days);
      default:
        return false;
    }
  },

  async checkStreak(userId, days) {
    const kudos = await prisma.kudos.findMany({
      where: { giverId: userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true }
    });

    if (kudos.length < days) return false;

    // Check for consecutive days
    let streak = 1;
    let lastDate = new Date(kudos[0].createdAt).toDateString();

    for (let i = 1; i < kudos.length && streak < days; i++) {
      const currentDate = new Date(kudos[i].createdAt).toDateString();
      const prevDate = new Date(lastDate);
      prevDate.setDate(prevDate.getDate() - 1);

      if (currentDate === prevDate.toDateString()) {
        streak++;
        lastDate = currentDate;
      } else if (currentDate !== lastDate) {
        streak = 1;
        lastDate = currentDate;
      }
    }

    return streak >= days;
  },

  async getUserBadges(userId) {
    return prisma.userBadge.findMany({
      where: { userId },
      include: { badge: true },
      orderBy: { earnedAt: 'desc' }
    });
  },

  async getAllBadges() {
    return prisma.badge.findMany({
      orderBy: { name: 'asc' }
    });
  }
};

module.exports = BadgeService;
