const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:P@ssw0rd1234@localhost:5432/myapp?schema=public"
    }
  }
});

async function seed() {
  console.log('Seeding users...');
  
  // Admin user (password: admin123)
  const adminPassword = await bcrypt.hash('admin123', 10);
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: adminPassword,
      role: 'ADMIN',
      employeeId: 1
    }
  });
  console.log('Admin created: admin / admin123');
  
  // Asset Manager (password: asset123)
  const assetPassword = await bcrypt.hash('asset123', 10);
  await prisma.user.upsert({
    where: { username: 'asset_manager' },
    update: {},
    create: {
      username: 'asset_manager',
      password: assetPassword,
      role: 'ASSET_MANAGER',
      employeeId: 4
    }
  });
  console.log('Asset Manager created: asset_manager / asset123');
  
  // IT Technician (password: it123)
  const itPassword = await bcrypt.hash('it123', 10);
  await prisma.user.upsert({
    where: { username: 'it_tech' },
    update: {},
    create: {
      username: 'it_tech',
      password: itPassword,
      role: 'IT_TECHNICIAN',
      employeeId: 3
    }
  });
  console.log('IT Technician created: it_tech / it123');
  
  // Normal User (password: user123)
  const userPassword = await bcrypt.hash('user123', 10);
  await prisma.user.upsert({
    where: { username: 'user' },
    update: {},
    create: {
      username: 'user',
      password: userPassword,
      role: 'USER',
      employeeId: 2
    }
  });
  console.log('Normal User created: user / user123');
  
  console.log('User seeding completed!');
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
