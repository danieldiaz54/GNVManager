import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import bcrypt from 'bcryptjs';
import app from '../src/infrastructure/webserver/server';
import { prisma } from '../src/interfaces/controllers/helpers';
import {
  IDLE_TIMEOUT_MS,
  REFRESH_COOKIE_NAME,
  parseDeviceLabel,
} from '../src/application/services/SessionService';

interface LoginResponseBody {
  token: string;
  user: {
    id: string;
    username: string;
    role: string;
    stationId: string | null;
    stationType: string | null;
  };
  session: {
    id: string;
    idleTimeoutMinutes: number;
    absoluteTimeoutHours: number;
  };
}

function extractRefreshCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(new RegExp(`${REFRESH_COOKIE_NAME}=([^;]+)`));
  return match ? `${REFRESH_COOKIE_NAME}=${match[1]}` : '';
}

describe('Fase 1.5 — Sesiones OWASP, Rotación de Refresh Tokens y RBAC Jerárquico 3 Roles', () => {
  let server: Server;
  let baseUrl: string;
  const suffix = Date.now();
  const createdUserIds: string[] = [];

  const superUsername = `qa_super_${suffix}`;
  const adminUsername = `qa_admin_${suffix}`;
  const madreUsername = `qa_madre_${suffix}`;
  const hijaUsername = `qa_hija_${suffix}`;
  const passwordPlain = 'GnvSecure2026!';

  let superUserId = '';
  let adminUserId = '';
  let madreUserId = '';
  let hijaUserId = '';
  let madreStationId = '';
  let hijaStationId = '';

  async function loginAs(username: string, password = passwordPlain, ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/125.0') {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': ua,
      },
      body: JSON.stringify({ username, password }),
    });
    const cookie = extractRefreshCookie(res);
    const body = (await res.json()) as LoginResponseBody & { error?: string };
    return { status: res.status, cookie, setCookieHeader: res.headers.get('set-cookie') || '', body };
  }

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const madreStation = await prisma.station.findFirst({ where: { stationType: 'MADRE' } });
    const hijaStation = await prisma.station.findFirst({ where: { stationType: 'HIJA' } });
    if (!madreStation || !hijaStation) {
      throw new Error('Se requieren estaciones MADRE y HIJA en la base de desarrollo para QA.');
    }
    madreStationId = madreStation.id;
    hijaStationId = hijaStation.id;

    const passwordHash = await bcrypt.hash(passwordPlain, 10);

    const superUser = await prisma.user.create({
      data: {
        username: superUsername,
        passwordHash,
        fullName: 'QA Ingeniero',
        role: 'SUPER_ADMIN',
        active: true,
      },
    });
    const adminUser = await prisma.user.create({
      data: {
        username: adminUsername,
        passwordHash,
        fullName: 'QA Gerencia',
        role: 'ADMIN',
        active: true,
      },
    });
    const madreUser = await prisma.user.create({
      data: {
        username: madreUsername,
        passwordHash,
        fullName: 'QA Operador Madre',
        role: 'OPERATOR',
        stationId: madreStationId,
        active: true,
      },
    });
    const hijaUser = await prisma.user.create({
      data: {
        username: hijaUsername,
        passwordHash,
        fullName: 'QA Operador Hija',
        role: 'OPERATOR',
        stationId: hijaStationId,
        active: true,
      },
    });

    superUserId = superUser.id;
    adminUserId = adminUser.id;
    madreUserId = madreUser.id;
    hijaUserId = hijaUser.id;
    createdUserIds.push(superUserId, adminUserId, madreUserId, hijaUserId);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('parsea correctamente el User-Agent en etiquetas legibles de dispositivo', () => {
    expect(parseDeviceLabel('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36')).toBe(
      'Chrome en Windows'
    );
    expect(parseDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1')).toBe(
      'Safari en iPhone'
    );
  });

  it('emite access token + cookie HttpOnly gnv_refresh, registra UserSession y actualiza lastLoginAt', async () => {
    const res = await loginAs(superUsername);
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('SUPER_ADMIN');
    expect(res.body.session.idleTimeoutMinutes).toBe(30);
    expect(res.body.session.absoluteTimeoutHours).toBe(8);
    expect(res.setCookieHeader.toLowerCase()).toContain('httponly');
    expect(res.cookie).toContain(`${REFRESH_COOKIE_NAME}=`);

    const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: superUserId } });
    expect(dbUser.lastLoginAt).not.toBeNull();

    const dbSession = await prisma.userSession.findUniqueOrThrow({
      where: { id: res.body.session.id },
    });
    expect(dbSession.deviceLabel).toBe('Chrome en Windows');
    expect(dbSession.revokedAt).toBeNull();
  }, 60000);

  it('rota el refresh token en /auth/refresh y revoca toda la familia ante reutilización (TOKEN_REUSE)', async () => {
    const login = await loginAs(madreUsername);
    expect(login.status).toBe(200);
    const firstCookie = login.cookie;

    // 1. Primer refresh exitoso -> rota la cookie
    const refresh1 = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: firstCookie },
    });
    expect(refresh1.status).toBe(200);
    const secondCookie = extractRefreshCookie(refresh1);
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    // 2. Reutilización del primer refresh token -> 401 TOKEN_REUSE + revocación total
    const replay = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: firstCookie },
    });
    expect(replay.status).toBe(401);
    const replayBody = (await replay.json()) as { code?: string };
    expect(replayBody.code).toBe('TOKEN_REUSE');

    // 3. El segundo token recién emitido también queda invalidado por seguridad
    const afterReuse = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: secondCookie },
    });
    expect(afterReuse.status).toBe(401);
  }, 60000);

  it('invalida inmediatamente el access token en /auth/logout', async () => {
    const login = await loginAs(hijaUsername);
    expect(login.status).toBe(200);

    const meBefore = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${login.body.token}` },
    });
    expect(meBefore.status).toBe(200);

    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${login.body.token}`,
        Cookie: login.cookie,
      },
    });
    expect(logoutRes.status).toBe(200);

    const meAfter = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${login.body.token}` },
    });
    expect(meAfter.status).toBe(401);
  }, 60000);

  it('expira automáticamente sesiones inactivas > 30 min (IDLE_TIMEOUT) y turnos > 8 h (ABSOLUTE_TIMEOUT)', async () => {
    const idleLogin = await loginAs(hijaUsername);
    await prisma.userSession.update({
      where: { id: idleLogin.body.session.id },
      data: { lastActivityAt: new Date(Date.now() - IDLE_TIMEOUT_MS - 60_000) },
    });

    const idleRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${idleLogin.body.token}` },
    });
    expect(idleRes.status).toBe(401);
    const idleBody = (await idleRes.json()) as { code?: string };
    expect(idleBody.code).toBe('IDLE_TIMEOUT');

    const absLogin = await loginAs(hijaUsername);
    await prisma.userSession.update({
      where: { id: absLogin.body.session.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const absRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${absLogin.body.token}` },
    });
    expect(absRes.status).toBe(401);
    const absBody = (await absRes.json()) as { code?: string };
    expect(absBody.code).toBe('ABSOLUTE_TIMEOUT');
  }, 60000);

  it('permite cambiar contraseña propia en /auth/change-password y revoca las demás sesiones del usuario', async () => {
    const tempUsername = `qa_pwd_${suffix}`;
    const hash = await bcrypt.hash('OldPass123!', 10);
    const tempUser = await prisma.user.create({
      data: {
        username: tempUsername,
        passwordHash: hash,
        fullName: 'QA Password Change',
        role: 'OPERATOR',
        stationId: hijaStationId,
        active: true,
      },
    });
    createdUserIds.push(tempUser.id);

    const sessionA = await loginAs(tempUsername, 'OldPass123!');
    const sessionB = await loginAs(tempUsername, 'OldPass123!');

    const changeRes = await fetch(`${baseUrl}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionA.body.token}`,
      },
      body: JSON.stringify({ currentPassword: 'OldPass123!', newPassword: 'NewPass456!' }),
    });
    expect(changeRes.status).toBe(200);

    // Sesión A sigue viva; Sesión B fue revocada automáticamente
    const checkA = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${sessionA.body.token}` },
    });
    expect(checkA.status).toBe(200);

    const checkB = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${sessionB.body.token}` },
    });
    expect(checkB.status).toBe(401);

    // Login con la nueva contraseña funciona
    const relogin = await loginAs(tempUsername, 'NewPass456!');
    expect(relogin.status).toBe(200);
  }, 60000);

  it('aplica estrictamente la matriz RBAC de ADMIN (solo consulta operativa + gestión exclusiva de OPERATOR)', async () => {
    const adminLogin = await loginAs(adminUsername);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminLogin.body.token}`,
    };

    // Permitido (200): consultas de red
    expect((await fetch(`${baseUrl}/api/v1/trips`, { headers })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/stations`, { headers })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/trailers`, { headers })).status).toBe(200);

    // Permitido (200): cálculo de aforo en vivo sin guardar corte
    const calcOnlyRes = await fetch(`${baseUrl}/api/v1/thermodynamics/aforo-instant`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        stationId: madreStationId,
        temperatureC: 30,
        saveSnapshot: false,
        banks: [{ label: 'B1', pressureBar: 200, totalCapacityLiters: 2700 }],
      }),
    });
    expect(calcOnlyRes.status).toBe(200);

    // Bloqueado (403): guardar corte de aforo, crear viaje, acceder a gas-profiles/storage-modules, crear estaciones/tráileres
    const saveSnapRes = await fetch(`${baseUrl}/api/v1/thermodynamics/aforo-instant`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        stationId: madreStationId,
        temperatureC: 30,
        saveSnapshot: true,
        banks: [{ label: 'B1', pressureBar: 200, totalCapacityLiters: 2700 }],
      }),
    });
    expect(saveSnapRes.status).toBe(403);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/trips`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            remisionNumber: 'ADMIN-BLOCKED',
            originStationId: madreStationId,
            trailerId: 'any',
          }),
        })
      ).status
    ).toBe(403);

    expect((await fetch(`${baseUrl}/api/v1/gas-profiles`, { headers })).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/v1/storage-modules`, { headers })).status).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/stations`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'NoPermitida', city: 'Montería' }),
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/trailers`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ plate: 'NO-001' }),
        })
      ).status
    ).toBe(403);

    // Jerarquía de Usuarios: ADMIN solo ve OPERATOR en GET /users y no puede crear ni tocar ADMIN/SUPER_ADMIN
    const usersRes = await fetch(`${baseUrl}/api/v1/users`, { headers });
    expect(usersRes.status).toBe(200);
    const usersBody = (await usersRes.json()) as { success: boolean; data: Array<{ role: string }> };
    expect(usersBody.success).toBe(true);
    expect(usersBody.data.length).toBeGreaterThan(0);
    expect(usersBody.data.every((u) => u.role === 'OPERATOR')).toBe(true);

    const createAdminByAdmin = await fetch(`${baseUrl}/api/v1/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        username: `qa_escalate_${suffix}`,
        fullName: 'Intento Escalación',
        password: 'Password123!',
        role: 'ADMIN',
      }),
    });
    expect(createAdminByAdmin.status).toBe(403);

    const revokeSuperByAdmin = await fetch(`${baseUrl}/api/v1/users/${superUserId}/revoke-sessions`, {
      method: 'POST',
      headers,
    });
    expect(revokeSuperByAdmin.status).toBe(403);
  }, 90000);

  it('permite a SUPER_ADMIN auditar sesiones, revocar individual/globalmente y cortar acceso al desactivar usuario', async () => {
    const superLogin = await loginAs(superUsername);
    const superHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${superLogin.body.token}`,
    };

    const opLogin1 = await loginAs(madreUsername);
    const opLogin2 = await loginAs(madreUsername);

    // 1. Consultar historial de sesiones del operador
    const sessionsRes = await fetch(`${baseUrl}/api/v1/users/${madreUserId}/sessions`, {
      headers: superHeaders,
    });
    expect(sessionsRes.status).toBe(200);
    const sessionsBody = (await sessionsRes.json()) as {
      success: boolean;
      data: Array<{ id: string; isActive: boolean }>;
    };
    expect(sessionsBody.success).toBe(true);
    const activeIds = sessionsBody.data.filter((s) => s.isActive).map((s) => s.id);
    expect(activeIds).toContain(opLogin1.body.session.id);
    expect(activeIds).toContain(opLogin2.body.session.id);

    // 2. Revocar individualmente solo la sesión 1
    const revokeOne = await fetch(
      `${baseUrl}/api/v1/users/${madreUserId}/sessions/${opLogin1.body.session.id}`,
      { method: 'DELETE', headers: superHeaders }
    );
    expect(revokeOne.status).toBe(200);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${opLogin1.body.token}` },
        })
      ).status
    ).toBe(401);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${opLogin2.body.token}` },
        })
      ).status
    ).toBe(200);

    // 3. Desactivar al operador revoca inmediatamente la sesión 2 restante
    const disableRes = await fetch(`${baseUrl}/api/v1/users/${madreUserId}`, {
      method: 'PUT',
      headers: superHeaders,
      body: JSON.stringify({
        fullName: 'QA Operador Madre',
        role: 'OPERATOR',
        stationId: madreStationId,
        active: false,
      }),
    });
    expect(disableRes.status).toBe(200);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${opLogin2.body.token}` },
        })
      ).status
    ).toBe(401);
  }, 60000);

  it('restringe el historial de viajes (GET /trips) estrictamente según el rango y estación del usuario', async () => {
    const trailer = await prisma.trailerUnit.findFirst();
    if (!trailer) return;

    const tempTrip = await prisma.uatTrip.create({
      data: {
        remisionNumber: `QA-SCOPE-${suffix}`,
        originStationId: madreStationId,
        trailerId: trailer.id,
        status: 'ABIERTO',
      },
    });

    try {
      const hijaLogin = await loginAs(hijaUsername);
      const hijaHeaders = { Authorization: `Bearer ${hijaLogin.body.token}` };

      // 1. En Historial normal, OPERATOR HIJA NO ve viajes abiertos donde su estación no ha descargado
      const historyRes = await fetch(`${baseUrl}/api/v1/trips`, { headers: hijaHeaders });
      expect(historyRes.status).toBe(200);
      const historyBody = (await historyRes.json()) as {
        success: boolean;
        data: Array<{ id: string; unloadingStops: Array<{ stationId: string }> }>;
      };
      expect(historyBody.data.some((t) => t.id === tempTrip.id)).toBe(false);
      expect(
        historyBody.data.every((t) => t.unloadingStops.some((s) => s.stationId === hijaStationId))
      ).toBe(true);

      // 2. En selector de Descargue (?forUnloading=true), sí ve el viaje activo para poder registrar su parada
      const unloadingRes = await fetch(`${baseUrl}/api/v1/trips?forUnloading=true`, {
        headers: hijaHeaders,
      });
      expect(unloadingRes.status).toBe(200);
      const unloadingBody = (await unloadingRes.json()) as {
        success: boolean;
        data: Array<{ id: string }>;
      };
      expect(unloadingBody.data.some((t) => t.id === tempTrip.id)).toBe(true);
    } finally {
      await prisma.uatTrip.deleteMany({ where: { id: tempTrip.id } });
    }
  }, 60000);
});
