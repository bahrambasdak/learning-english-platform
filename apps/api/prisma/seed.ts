import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { practiceScenarioSeeds } from "../src/modules/practice/practice.scenarios.js";

const connectionString = process.env["DATABASE_URL"];
if (!connectionString) {
  throw new Error("DATABASE_URL must be configured before seeding scenarios.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

try {
  for (const scenario of practiceScenarioSeeds) {
    await prisma.practiceScenario.upsert({
      where: { slug: scenario.slug },
      create: scenario,
      update: {},
    });
  }
  console.log(`Seeded ${practiceScenarioSeeds.length} practice scenarios.`);
} finally {
  await prisma.$disconnect();
}
