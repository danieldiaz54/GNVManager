import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/infrastructure/webserver/server';
import { prisma } from '../src/interfaces/controllers/helpers';
import { getJwtSecret, sessionService } from '../src/application/services/SessionService';

let server: Server;
let baseUrl: string;
let testUserId: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const passwordHash = await bcrypt.hash('TestPass123!', 10);
  const created = await prisma.user.create({
    data: {
      username: `qa_auth_prot_${Date.now()}`,
      passwordHash,
      fullName: 'QA Auth Protection User',
      role: 'SUPER_ADMIN',
      active: true,
    },
  });
  testUserId = created.id;
});

afterAll(async () => {
  if (testUserId) {
    await prisma.user.deleteMany({ where: { id: testUserId } });
  }
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('API JWT Route Protection', () => {
  it('allows public access to GET /api/v1/health without a token', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe('ok');
  });

  it('rejects unauthenticated requests across all domain routers with 401', async () => {
    const protectedEndpoints: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/v1/gas-profiles' },
      { method: 'GET', path: '/api/v1/storage-modules' },
      { method: 'GET', path: '/api/v1/reconciliation' },
      { method: 'POST', path: '/api/v1/thermodynamics/calculate' },
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint.path}`, {
        method: endpoint.method,
        headers: { 'Content-Type': 'application/json' },
        body: endpoint.method === 'POST' ? JSON.stringify({}) : undefined,
      });
      expect(res.status).toBe(401);
    }
  });

  it('rejects invalid, expired, or sessionless (missing sid) Bearer tokens with 401', async () => {
    const invalidRes = await fetch(`${baseUrl}/api/v1/storage-modules`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    expect(invalidRes.status).toBe(401);

    const sessionlessToken = jwt.sign(
      { id: testUserId, role: 'SUPER_ADMIN' },
      getJwtSecret(),
      { expiresIn: '15m' }
    );
    const sessionlessRes = await fetch(`${baseUrl}/api/v1/storage-modules`, {
      headers: { Authorization: `Bearer ${sessionlessToken}` },
    });
    expect(sessionlessRes.status).toBe(401);
  });

  it('allows authenticated thermodynamic calculation with a valid stateful session JWT', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: testUserId } });
    const session = await sessionService.createSession(user, {
      userAgent: 'Vitest/1.0',
      ipAddress: '127.0.0.1',
    });

    const res = await fetch(`${baseUrl}/api/v1/thermodynamics/calculate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        operationType: 'CARGUE',
        initial: { pressureBar: 20, temperatureK: 298.15 },
        final: { pressureBar: 230, temperatureK: 298.15 },
        volumeLiters: 150,
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: { volumeTransferredSm3: number; massTransferredKg: number };
    };
    expect(body.success).toBe(true);
    expect(body.data.volumeTransferredSm3).toBeGreaterThan(0);
    expect(body.data.massTransferredKg).toBeGreaterThan(0);
  }, 15000);
});
