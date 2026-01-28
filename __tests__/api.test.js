const request = require('supertest');
const app = require('../src/app');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

describe('API Endpoints', () => {
  let testUser1, testUser2, testCategory;

  beforeAll(async () => {
    // Create test data
    testUser1 = await prisma.user.create({
      data: {
        email: 'test1@example.com',
        name: 'Test User 1',
        department: 'Engineering',
        kudosBalance: 5
      }
    });

    testUser2 = await prisma.user.create({
      data: {
        email: 'test2@example.com',
        name: 'Test User 2',
        department: 'Design',
        kudosBalance: 5
      }
    });

    testCategory = await prisma.category.create({
      data: {
        name: 'Test Category',
        description: 'A test category',
        emoji: '🧪',
        points: 2
      }
    });
  });

  afterAll(async () => {
    await prisma.kudos.deleteMany();
    await prisma.category.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.timestamp).toBeDefined();
    });
  });

  describe('Users API', () => {
    it('GET /api/users should return users list', async () => {
      const res = await request(app).get('/api/users');
      expect(res.status).toBe(200);
      expect(res.body.users).toBeInstanceOf(Array);
      expect(res.body.pagination).toBeDefined();
    });

    it('GET /api/users/:id should return a user', async () => {
      const res = await request(app).get(`/api/users/${testUser1.id}`);
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Test User 1');
      expect(res.body.email).toBe('test1@example.com');
    });

    it('GET /api/users/:id should return 404 for non-existent user', async () => {
      const res = await request(app).get('/api/users/00000000-0000-0000-0000-000000000000');
      expect(res.status).toBe(404);
    });

    it('POST /api/users should create a new user', async () => {
      const res = await request(app)
        .post('/api/users')
        .send({
          email: 'newuser@example.com',
          name: 'New User',
          department: 'Marketing'
        });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe('New User');
      expect(res.body.kudosBalance).toBe(5);

      // Cleanup
      await prisma.user.delete({ where: { id: res.body.id } });
    });

    it('POST /api/users should reject invalid email', async () => {
      const res = await request(app)
        .post('/api/users')
        .send({
          email: 'invalid-email',
          name: 'Test'
        });

      expect(res.status).toBe(400);
    });

    it('POST /api/users should reject duplicate email', async () => {
      const res = await request(app)
        .post('/api/users')
        .send({
          email: 'test1@example.com',
          name: 'Duplicate User'
        });

      expect(res.status).toBe(409);
    });
  });

  describe('Categories API', () => {
    it('GET /api/categories should return categories list', async () => {
      const res = await request(app).get('/api/categories');
      expect(res.status).toBe(200);
      expect(res.body).toBeInstanceOf(Array);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('POST /api/categories should create a category', async () => {
      const res = await request(app)
        .post('/api/categories')
        .send({
          name: 'New Category',
          description: 'A new category',
          emoji: '🆕',
          points: 3
        });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe('New Category');

      // Cleanup
      await prisma.category.delete({ where: { id: res.body.id } });
    });
  });

  describe('Kudos API', () => {
    it('GET /api/kudos should return kudos feed', async () => {
      const res = await request(app).get('/api/kudos');
      expect(res.status).toBe(200);
      expect(res.body.kudos).toBeInstanceOf(Array);
      expect(res.body.pagination).toBeDefined();
    });

    it('POST /api/kudos should create kudos', async () => {
      const res = await request(app)
        .post('/api/kudos')
        .send({
          giverId: testUser1.id,
          receiverId: testUser2.id,
          categoryId: testCategory.id,
          message: 'Great job on the project!',
          isPublic: true
        });

      expect(res.status).toBe(201);
      expect(res.body.message).toBe('Great job on the project!');
      expect(res.body.giver.id).toBe(testUser1.id);
      expect(res.body.receiver.id).toBe(testUser2.id);
    });

    it('POST /api/kudos should reject self-kudos', async () => {
      const res = await request(app)
        .post('/api/kudos')
        .send({
          giverId: testUser1.id,
          receiverId: testUser1.id,
          categoryId: testCategory.id,
          message: 'Self kudos attempt'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('yourself');
    });

    it('POST /api/kudos should reject short messages', async () => {
      const res = await request(app)
        .post('/api/kudos')
        .send({
          giverId: testUser1.id,
          receiverId: testUser2.id,
          categoryId: testCategory.id,
          message: 'Hi'
        });

      expect(res.status).toBe(400);
    });
  });

  describe('Leaderboard API', () => {
    it('GET /api/leaderboard should return leaderboard', async () => {
      const res = await request(app).get('/api/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body.leaderboard).toBeInstanceOf(Array);
      expect(res.body.type).toBeDefined();
      expect(res.body.period).toBeDefined();
    });

    it('GET /api/leaderboard with type=given', async () => {
      const res = await request(app).get('/api/leaderboard?type=given');
      expect(res.status).toBe(200);
      expect(res.body.type).toBe('given');
    });

    it('GET /api/leaderboard with period=week', async () => {
      const res = await request(app).get('/api/leaderboard?period=week');
      expect(res.status).toBe(200);
      expect(res.body.period).toBe('week');
    });
  });

  describe('Analytics API', () => {
    it('GET /api/analytics/overview should return stats', async () => {
      const res = await request(app).get('/api/analytics/overview');
      expect(res.status).toBe(200);
      expect(res.body.totalUsers).toBeDefined();
      expect(res.body.totalKudos).toBeDefined();
    });

    it('GET /api/analytics/trends should return trends data', async () => {
      const res = await request(app).get('/api/analytics/trends?days=30');
      expect(res.status).toBe(200);
      expect(res.body.period).toBeDefined();
      expect(res.body.data).toBeInstanceOf(Array);
    });

    it('GET /api/analytics/categories should return category breakdown', async () => {
      const res = await request(app).get('/api/analytics/categories');
      expect(res.status).toBe(200);
      expect(res.body.breakdown).toBeInstanceOf(Array);
    });
  });
});
