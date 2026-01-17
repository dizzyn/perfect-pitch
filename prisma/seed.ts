import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("Starting seed...");

  // Create organization
  const organization = await prisma.organization.create({
    data: {
      name: "Abbey Road",
    },
  });
  console.log(`Created organization: ${organization.name}`);

  // Create user
  const user = await prisma.user.create({
    data: {
      name: "John",
      email: "john@example.com",
      managedOrganizations: {
        connect: { id: organization.id },
      },
    },
  });
  console.log(`Created user: ${user.email}`);

  // Create account with password using better-auth's hashPassword
  const hashedPassword = await hashPassword("london");
  
  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: hashedPassword,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
  console.log("Created account with password");

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
