const prisma = require('./database');
const AuditService = require('./audit');
const BadgeService = require('./badges');

const KudosService = {
  async create({ giverId, receiverId, categoryId, message, isPublic = true }) {
    // Validate giver and receiver are different
    if (giverId === receiverId) {
      throw new Error('Cannot give kudos to yourself');
    }

    // Get giver and check balance
    const giver = await prisma.user.findUnique({ where: { id: giverId } });
    if (!giver) throw new Error('Giver not found');
    if (!giver.isActive) throw new Error('Giver account is inactive');
    if (giver.kudosBalance <= 0) {
      throw new Error('No kudos remaining this period. Balance resets monthly.');
    }

    // Get receiver
    const receiver = await prisma.user.findUnique({ where: { id: receiverId } });
    if (!receiver) throw new Error('Receiver not found');
    if (!receiver.isActive) throw new Error('Receiver account is inactive');

    // Get category
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new Error('Category not found');
    if (!category.isActive) throw new Error('Category is not active');

    // Create kudos and update user stats in a transaction
    const kudos = await prisma.$transaction(async (tx) => {
      // Create the kudos
      const newKudos = await tx.kudos.create({
        data: {
          giverId,
          receiverId,
          categoryId,
          message,
          isPublic,
          points: category.points
        },
        include: {
          giver: { select: { id: true, name: true, avatarUrl: true } },
          receiver: { select: { id: true, name: true, avatarUrl: true } },
          category: true
        }
      });

      // Decrement giver's balance and increment given count
      await tx.user.update({
        where: { id: giverId },
        data: {
          kudosBalance: { decrement: 1 },
          totalGiven: { increment: 1 }
        }
      });

      // Increment receiver's received count
      await tx.user.update({
        where: { id: receiverId },
        data: {
          totalReceived: { increment: 1 }
        }
      });

      return newKudos;
    });

    // Log the action
    await AuditService.log('KUDOS_GIVEN', 'Kudos', kudos.id, giverId, {
      receiverId,
      categoryId,
      points: category.points
    });

    // Check for new badges (async, non-blocking)
    Promise.all([
      BadgeService.checkAndAwardBadges(giverId),
      BadgeService.checkAndAwardBadges(receiverId)
    ]).catch(err => console.error('Badge check failed:', err));

    return kudos;
  },

  async getById(id) {
    return prisma.kudos.findUnique({
      where: { id },
      include: {
        giver: { select: { id: true, name: true, avatarUrl: true, department: true } },
        receiver: { select: { id: true, name: true, avatarUrl: true, department: true } },
        category: true
      }
    });
  },

  async getFeed({ page = 1, limit = 20, publicOnly = true }) {
    const skip = (page - 1) * limit;

    const [kudos, total] = await Promise.all([
      prisma.kudos.findMany({
        where: publicOnly ? { isPublic: true } : {},
        include: {
          giver: { select: { id: true, name: true, avatarUrl: true, department: true } },
          receiver: { select: { id: true, name: true, avatarUrl: true, department: true } },
          category: true
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.kudos.count({ where: publicOnly ? { isPublic: true } : {} })
    ]);

    return {
      kudos,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  },

  async getByUser(userId, type = 'received', page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = type === 'received' ? { receiverId: userId } : { giverId: userId };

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

    return {
      kudos,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    };
  },

  async delete(id, userId) {
    const kudos = await prisma.kudos.findUnique({ where: { id } });
    if (!kudos) throw new Error('Kudos not found');
    if (kudos.giverId !== userId) throw new Error('Not authorized to delete this kudos');

    // Check if kudos was created within the last hour (grace period)
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    if (kudos.createdAt < hourAgo) {
      throw new Error('Can only delete kudos within 1 hour of creation');
    }

    await prisma.$transaction(async (tx) => {
      await tx.kudos.delete({ where: { id } });

      // Refund the giver's balance
      await tx.user.update({
        where: { id: kudos.giverId },
        data: {
          kudosBalance: { increment: 1 },
          totalGiven: { decrement: 1 }
        }
      });

      // Decrement receiver's count
      await tx.user.update({
        where: { id: kudos.receiverId },
        data: {
          totalReceived: { decrement: 1 }
        }
      });
    });

    await AuditService.log('KUDOS_DELETED', 'Kudos', id, userId);
    return { success: true };
  }
};

module.exports = KudosService;
