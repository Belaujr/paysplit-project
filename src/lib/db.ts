import { PrismaClient } from "@prisma/client";

// One shared client. The globalThis trick stops Next.js dev mode from opening a new connection on every reload.
//
// transactionOptions: Prisma cancels any database transaction that takes longer than 5 seconds by default.
// A salary split makes many small database calls inside ONE all-or-nothing transaction, and each call is slower when the
// database is far away (e.g. a hosted database in another country). So we allow up to 30 seconds. If a transaction ever does time out,
// nothing is saved, so retrying is always safe.
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma =
  g.prisma ?? new PrismaClient({ transactionOptions: { maxWait: 10_000, timeout: 30_000 } });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
