// Seed idempotente: crea/actualiza ADMIN y GUARD con password hasheado (bcrypt) + PIN.
// Usa las mismas funciones de hash que src/lib/auth.ts (bcryptjs, salt 10).
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const db = new PrismaClient();

const USERS = [
  {
    email: 'admin@secureapp.com',
    name: 'Administrador',
    role: 'ADMIN',
    password: 'Admin#2026',
    pin: '0000',
  },
  {
    email: 'anthony.leon@secureapp.com',
    name: 'Anthony Leon',
    role: 'GUARD',
    password: 'Guard#2026',
    pin: '1234',
  },
];

(async () => {
  try {
    for (const u of USERS) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      const result = await db.user.upsert({
        where: { email: u.email },
        update: { name: u.name, role: u.role, passwordHash, pin: u.pin },
        create: { email: u.email, name: u.name, role: u.role, passwordHash, pin: u.pin },
      });
      console.log(`OK  ${result.role.padEnd(6)} ${result.email} (id ${result.id.slice(0, 8)})`);
    }
    console.log('SEED_DONE');
  } catch (e) {
    console.error('SEED_ERROR:', e.message);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
})();
