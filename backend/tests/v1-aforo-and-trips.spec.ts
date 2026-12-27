import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import bcrypt from 'bcryptjs';
import app from '../src/infrastructure/webserver/server';
import { CalculateThermodynamicTransferUseCase } from '../src/application/use-cases/CalculateThermodynamicTransfer';
import { PressureExceededException } from '../src/domain/entities/Thermodynamics';
import { prisma } from '../src/interfaces/controllers/helpers';
import { sessionService } from '../src/application/services/SessionService';

describe('Fase 1 Motor de Aforo y Transferencia por Cilindros', () => {
  const thermo = new CalculateThermodynamicTransferUseCase();

  it('diferencia correctamente el aforo por plaza (Bogotá almacena más Sm³ que Montería al mismo barg)', () => {
    const volumeLiters = 27840;
    const monteria = thermo.calculateInstantInventory(250, 30, volumeLiters, 1.01325);
    const bogota = thermo.calculateInstantInventory(250, 15, volumeLiters, 0.747);

    expect(monteria.volumeSm3).toBeGreaterThan(6000);
    expect(bogota.volumeSm3).toBeGreaterThan(monteria.volumeSm3);
    expect(monteria.massKg).toBeGreaterThan(4000);
    expect(bogota.massKg).toBeGreaterThan(monteria.massKg);
  });

  it('retorna inventario 0 cuando la presión es 0 bar y lanza error si excede 265 bar abs', () => {
    const zero = thermo.calculateInstantInventory(0, 30, 13490, 1.01325);
    expect(zero.volumeSm3).toBe(0);
    expect(zero.massKg).toBe(0);

    expect(() =>
      thermo.calculateInstantInventory(264.5, 30, 13490, 1.01325)
    ).toThrow(PressureExceededException);
  });

  it('calcula el descargue real cilindro por cilindro de EDS La Mota #30839 (12 tubos)', () => {
    const finalPressures = [90, 90, 90, 120, 120, 120, 130, 130, 130, 150, 150, 150];
    const cylinders = finalPressures.map((pf, idx) => ({
      cylinderNumber: idx + 1,
      initialPressureBarg: 220,
      finalPressureBarg: pf,
      volumeLiters: 2320,
    }));

    const res = thermo.calculateCylinderBatchTransfer(cylinders, 30, 30, 'DESCARGUE', 1.01325);

    expect(res.items).toHaveLength(12);
    expect(res.items[0]!.volumeSm3).toBeGreaterThan(res.items[9]!.volumeSm3);
    expect(res.totalVolumeSm3).toBeGreaterThan(2500);
    expect(res.totalMassKg).toBeGreaterThan(1800);
  });

  it('calcula el descargue real cilindro por cilindro de EDS Circunvalar #28212 (12 tubos)', () => {
    const finalPressures = [90, 90, 120, 120, 140, 140, 160, 160, 170, 170, 180, 180];
    const cylinders = finalPressures.map((pf, idx) => ({
      cylinderNumber: idx + 1,
      initialPressureBarg: 235,
      finalPressureBarg: pf,
      volumeLiters: 2320,
    }));

    const res = thermo.calculateCylinderBatchTransfer(cylinders, 30, 30, 'DESCARGUE', 1.01325);
    expect(res.items).toHaveLength(12);
    expect(res.totalVolumeSm3).toBeGreaterThan(2400);
  });

  it('elimina faltantes fantasma por enfriamiento térmico entre Sabanas (42°C) y llegada a EDS (30°C)', () => {
    const volumeLiters = 27840;
    const hotLoaded = thermo.calculateInstantInventory(250, 42, volumeLiters, 1.01325);
    const cooledArrival = thermo.calculateInstantInventory(230.5, 30, volumeLiters, 1.01325);

    const diffPct = Math.abs((cooledArrival.volumeSm3 - hotLoaded.volumeSm3) / hotLoaded.volumeSm3) * 100;
    expect(diffPct).toBeLessThan(1.5);
  });

  it('convierte masa de medidor másico a Sm³ y evalúa semáforo de variación (2% interno / 3% SIC)', () => {
    const massConv = thermo.convertMassToStandardVolume(1000);
    expect(massConv.volumeSm3).toBeGreaterThan(1200);
    expect(massConv.standardDensityKgPerSm3).toBeGreaterThan(0.6);

    expect(thermo.evaluateVariation(1000, 985, 2.0, 3.0).status).toBe('OK');
    expect(thermo.evaluateVariation(1000, 974, 2.0, 3.0).status).toBe('WARNING');
    expect(thermo.evaluateVariation(1000, 955, 2.0, 3.0).status).toBe('ALERT');
  });
});

describe('Protección JWT en nuevos endpoints Fase 1', () => {
  let server: Server;
  let baseUrl: string;
  let hijaUserId: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const hijaStation = await prisma.station.findFirst({ where: { stationType: 'HIJA' } });
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    const created = await prisma.user.create({
      data: {
        username: `qa_v1_hija_${Date.now()}`,
        passwordHash,
        fullName: 'QA Hija Operator',
        role: 'OPERATOR',
        stationId: hijaStation?.id ?? null,
        active: true,
      },
    });
    hijaUserId = created.id;
  });

  afterAll(async () => {
    if (hijaUserId) {
      await prisma.user.deleteMany({ where: { id: hijaUserId } });
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('rechaza con 401 peticiones sin token en /stations, /trailers, /trips, /users y /thermodynamics/aforo-instant', async () => {
    const endpoints: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/v1/stations' },
      { method: 'GET', path: '/api/v1/trailers' },
      { method: 'GET', path: '/api/v1/trips' },
      { method: 'GET', path: '/api/v1/users' },
      { method: 'POST', path: '/api/v1/thermodynamics/aforo-instant' },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: { 'Content-Type': 'application/json' },
        body: ep.method === 'POST' ? JSON.stringify({}) : undefined,
      });
      expect(res.status).toBe(401);
    }
  });

  it('bloquea con 403 a OPERATOR HIJA en rutas administrativas y al intentar crear viajes', async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: hijaUserId },
      include: { station: true },
    });
    const session = await sessionService.createSession(user, {
      userAgent: 'Vitest/1.0',
      ipAddress: '127.0.0.1',
    });

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    };

    const usersRes = await fetch(`${baseUrl}/api/v1/users`, { headers });
    expect(usersRes.status).toBe(403);

    const createStationRes = await fetch(`${baseUrl}/api/v1/stations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Test', city: 'Montería' }),
    });
    expect(createStationRes.status).toBe(403);

    const createTripRes = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        remisionNumber: '9999',
        originStationId: 'station-madre-id',
        trailerId: 'trailer-1',
      }),
    });
    expect(createTripRes.status).toBe(403);
  }, 20000);
});
