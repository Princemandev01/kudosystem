// Test setup
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Clean up database before each test file
beforeAll(async () => {
  // Delete in order due to foreign keys
  await prisma.auditLog.deleteMany();
  await prisma.userBadge.deleteMany();
  await prisma.kudos.deleteMany();
  await prisma.badge.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

module.exports = { prisma };
