const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create categories
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { name: 'Teamwork' },
      update: {},
      create: {
        name: 'Teamwork',
        description: 'Great collaboration and team spirit',
        emoji: '🤝',
        points: 2
      }
    }),
    prisma.category.upsert({
      where: { name: 'Innovation' },
      update: {},
      create: {
        name: 'Innovation',
        description: 'Creative problem solving and new ideas',
        emoji: '💡',
        points: 3
      }
    }),
    prisma.category.upsert({
      where: { name: 'Helpfulness' },
      update: {},
      create: {
        name: 'Helpfulness',
        description: 'Going above and beyond to help others',
        emoji: '🙌',
        points: 2
      }
    }),
    prisma.category.upsert({
      where: { name: 'Excellence' },
      update: {},
      create: {
        name: 'Excellence',
        description: 'Outstanding work quality',
        emoji: '⭐',
        points: 3
      }
    }),
    prisma.category.upsert({
      where: { name: 'Leadership' },
      update: {},
      create: {
        name: 'Leadership',
        description: 'Inspiring and guiding others',
        emoji: '🎯',
        points: 3
      }
    }),
    prisma.category.upsert({
      where: { name: 'Mentorship' },
      update: {},
      create: {
        name: 'Mentorship',
        description: 'Teaching and developing others',
        emoji: '📚',
        points: 2
      }
    }),
    prisma.category.upsert({
      where: { name: 'Problem Solving' },
      update: {},
      create: {
        name: 'Problem Solving',
        description: 'Finding solutions to difficult challenges',
        emoji: '🔧',
        points: 2
      }
    }),
    prisma.category.upsert({
      where: { name: 'Customer Focus' },
      update: {},
      create: {
        name: 'Customer Focus',
        description: 'Exceptional customer service',
        emoji: '💯',
        points: 2
      }
    })
  ]);

  console.log(`✓ Created ${categories.length} categories`);

  // Create badges
  const badges = await Promise.all([
    prisma.badge.upsert({
      where: { name: 'First Kudos' },
      update: {},
      create: {
        name: 'First Kudos',
        description: 'Gave your first kudos',
        emoji: '🎉',
        requirement: JSON.stringify({ type: 'kudos_given', count: 1 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Generous Giver' },
      update: {},
      create: {
        name: 'Generous Giver',
        description: 'Gave 10 kudos',
        emoji: '💝',
        requirement: JSON.stringify({ type: 'kudos_given', count: 10 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Super Supporter' },
      update: {},
      create: {
        name: 'Super Supporter',
        description: 'Gave 50 kudos',
        emoji: '🦸',
        requirement: JSON.stringify({ type: 'kudos_given', count: 50 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Kudos Champion' },
      update: {},
      create: {
        name: 'Kudos Champion',
        description: 'Gave 100 kudos',
        emoji: '🏆',
        requirement: JSON.stringify({ type: 'kudos_given', count: 100 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Rising Star' },
      update: {},
      create: {
        name: 'Rising Star',
        description: 'Received 10 kudos',
        emoji: '🌟',
        requirement: JSON.stringify({ type: 'kudos_received', count: 10 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Team Favorite' },
      update: {},
      create: {
        name: 'Team Favorite',
        description: 'Received 50 kudos',
        emoji: '❤️',
        requirement: JSON.stringify({ type: 'kudos_received', count: 50 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Legend' },
      update: {},
      create: {
        name: 'Legend',
        description: 'Received 100 kudos',
        emoji: '👑',
        requirement: JSON.stringify({ type: 'kudos_received', count: 100 })
      }
    }),
    prisma.badge.upsert({
      where: { name: 'Week Streak' },
      update: {},
      create: {
        name: 'Week Streak',
        description: 'Gave kudos 7 days in a row',
        emoji: '🔥',
        requirement: JSON.stringify({ type: 'streak', days: 7 })
      }
    })
  ]);

  console.log(`✓ Created ${badges.length} badges`);

  // Create sample users
  const users = await Promise.all([
    prisma.user.upsert({
      where: { email: 'alice@example.com' },
      update: {},
      create: {
        email: 'alice@example.com',
        name: 'Alice Johnson',
        department: 'Engineering',
        kudosBalance: 5
      }
    }),
    prisma.user.upsert({
      where: { email: 'bob@example.com' },
      update: {},
      create: {
        email: 'bob@example.com',
        name: 'Bob Smith',
        department: 'Engineering',
        kudosBalance: 5
      }
    }),
    prisma.user.upsert({
      where: { email: 'carol@example.com' },
      update: {},
      create: {
        email: 'carol@example.com',
        name: 'Carol Williams',
        department: 'Design',
        kudosBalance: 5
      }
    }),
    prisma.user.upsert({
      where: { email: 'david@example.com' },
      update: {},
      create: {
        email: 'david@example.com',
        name: 'David Brown',
        department: 'Product',
        kudosBalance: 5
      }
    }),
    prisma.user.upsert({
      where: { email: 'emma@example.com' },
      update: {},
      create: {
        email: 'emma@example.com',
        name: 'Emma Davis',
        department: 'Marketing',
        kudosBalance: 5
      }
    })
  ]);

  console.log(`✓ Created ${users.length} sample users`);

  // Create sample kudos
  const sampleKudos = [
    { giverIdx: 0, receiverIdx: 1, categoryIdx: 0, message: 'Thanks for helping me debug that tricky issue! Your patience and expertise saved me hours.' },
    { giverIdx: 1, receiverIdx: 2, categoryIdx: 1, message: 'The new design system looks amazing! Your creativity really shines through.' },
    { giverIdx: 2, receiverIdx: 3, categoryIdx: 4, message: 'Great job leading the product launch meeting. You kept everyone focused and engaged.' },
    { giverIdx: 3, receiverIdx: 4, categoryIdx: 7, message: 'Your customer presentation was outstanding. The client was impressed!' },
    { giverIdx: 4, receiverIdx: 0, categoryIdx: 2, message: 'Thank you for staying late to help onboard the new team member. You went above and beyond!' }
  ];

  for (const k of sampleKudos) {
    await prisma.kudos.create({
      data: {
        giverId: users[k.giverIdx].id,
        receiverId: users[k.receiverIdx].id,
        categoryId: categories[k.categoryIdx].id,
        message: k.message,
        points: categories[k.categoryIdx].points
      }
    });

    // Update stats
    await prisma.user.update({
      where: { id: users[k.giverIdx].id },
      data: { kudosBalance: { decrement: 1 }, totalGiven: { increment: 1 } }
    });
    await prisma.user.update({
      where: { id: users[k.receiverIdx].id },
      data: { totalReceived: { increment: 1 } }
    });
  }

  console.log(`✓ Created ${sampleKudos.length} sample kudos`);
  console.log('✓ Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
