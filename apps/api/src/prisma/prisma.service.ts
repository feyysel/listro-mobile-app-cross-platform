import 'dotenv/config';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error('DATABASE_URL is missing from the environment');
    }

    // Serverless instances should use a small pool: each lambda gets its own
    // process, so a large default pool can exhaust the Postgres connection limit.
    const configuredMax = Number.parseInt(process.env.DATABASE_POOL_MAX ?? '1', 10);
    const pool = new Pool({
      connectionString,
      max: Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : 1,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: true,
    });
    attachDatabasePool(pool);
    const adapter = new PrismaPg(pool);

    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}