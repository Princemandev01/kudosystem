const prisma = require('./database');

const AuditService = {
  async log(action, entityType, entityId, userId = null, metadata = null) {
    try {
      await prisma.auditLog.create({
        data: {
          action,
          entityType,
          entityId,
          userId,
          metadata: metadata ? JSON.stringify(metadata) : null
        }
      });
    } catch (error) {
      console.error('Audit log failed:', error);
      // Don't throw - audit failures shouldn't break main operations
    }
  },

  async getRecentLogs(limit = 50) {
    return prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  },

  async getLogsByEntity(entityType, entityId) {
    return prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'desc' }
    });
  },

  async getLogsByUser(userId, limit = 50) {
    return prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }
};

module.exports = AuditService;
