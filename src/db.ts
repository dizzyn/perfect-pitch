import { PrismaClient } from "@prisma/client";

let prismaInstance: PrismaClient | null = null;

function createPrismaClient() {
  return new PrismaClient();
}

export const prisma = new Proxy({} as PrismaClient, {
  get(target, prop) {
    if (!prismaInstance) {
      prismaInstance = createPrismaClient();
    }
    return (prismaInstance as any)[prop];
  }
});
