import { describe, it, expect, vi, afterEach } from 'vitest';
import { TtlCache } from '../src/infrastructure/cache/TtlCache';
import { accessPolicyService } from '../src/application/services/AccessPolicyService';
import { AppHttpError } from '../src/domain/exceptions/AppHttpError';
import { CalculateThermodynamicTransferUseCase } from '../src/application/use-cases/CalculateThermodynamicTransfer';

describe('TtlCache (Caché TTL acotada LRU para escalabilidad horizontal)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('almacena, recupera y expira entradas según TTL configurado', () => {
    vi.useFakeTimers();
    const cache = new TtlCache<string, number>({ ttlMs: 5_000, maxEntries: 10, bypassInTest: false });

    cache.set('k1', 42);
    expect(cache.get('k1')).toBe(42);

    vi.advanceTimersByTime(4_999);
    expect(cache.get('k1')).toBe(42);

    vi.advanceTimersByTime(2);
    expect(cache.get('k1')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('acota el crecimiento en RAM expulsando la entrada más antigua al superar maxEntries', () => {
    const cache = new TtlCache<string, string>({ ttlMs: 60_000, maxEntries: 3, bypassInTest: false });
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');
    expect(cache.size).toBe(3);

    cache.set('d', '4');
    expect(cache.size).toBe(3);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('2');
    expect(cache.get('d')).toBe('4');

    cache.deleteMany(['b', 'd']);
    expect(cache.size).toBe(1);
    expect(cache.get('c')).toBe('3');
  });

  it('invoca onEvict al vencer TTL, expulsar por maxEntries o eliminar claves (sincronía de índices secundarios)', () => {
    vi.useFakeTimers();
    const evicted: Array<[string, string]> = [];
    const cache = new TtlCache<string, string>({
      ttlMs: 2_000,
      maxEntries: 2,
      bypassInTest: false,
      onEvict: (k, v) => evicted.push([k, v]),
    });

    cache.set('s1', 'u1');
    cache.set('s2', 'u2');
    cache.set('s3', 'u3'); // expulsa s1
    expect(evicted).toEqual([['s1', 'u1']]);

    vi.advanceTimersByTime(2_100);
    expect(cache.get('s2')).toBeUndefined(); // expira s2
    expect(evicted).toEqual([
      ['s1', 'u1'],
      ['s2', 'u2'],
    ]);

    cache.clear(); // limpia s3
    expect(evicted).toEqual([
      ['s1', 'u1'],
      ['s2', 'u2'],
      ['s3', 'u3'],
    ]);
  });

  it('desactiva el cacheo automáticamente en entorno VITEST cuando bypassInTest es true', () => {
    const cache = new TtlCache<string, string>({ ttlMs: 60_000, bypassInTest: true });
    cache.set('k', 'v');
    expect(cache.get('k')).toBeUndefined();
    expect(cache.size).toBe(0);
  });
});

describe('AccessPolicyService (Políticas RBAC y aislamiento por estación)', () => {
  it('impide fuga de estaciones cuando un OPERATOR no tiene stationId asignado', () => {
    const unassignedOperator = {
      id: 'op-no-station',
      role: 'OPERATOR',
      stationId: null,
      stationType: null,
    };

    expect(accessPolicyService.resolveStationListFilter(unassignedOperator)).toBeNull();
    expect(() =>
      accessPolicyService.assertCanReadStation(unassignedOperator, 'station-1')
    ).toThrow(AppHttpError);
    expect(() =>
      accessPolicyService.resolveAforoStationId(unassignedOperator, 'station-1', false)
    ).toThrow(AppHttpError);
    expect(
      accessPolicyService.canAccessTrip(unassignedOperator, {
        originStationId: 'station-1',
        status: 'ABIERTO',
        unloadingStops: [],
      })
    ).toBe(false);
  });

  it('restringe a un OPERATOR asignado únicamente a su propia estación y rol MADRE vs HIJA', () => {
    const motherOp = {
      id: 'op-madre',
      role: 'OPERATOR',
      stationId: 'st-madre',
      stationType: 'MADRE',
    };
    const daughterOp = {
      id: 'op-hija',
      role: 'OPERATOR',
      stationId: 'st-hija',
      stationType: 'HIJA',
    };

    expect(accessPolicyService.resolveStationListFilter(motherOp)).toEqual({ id: 'st-madre' });
    expect(() => accessPolicyService.assertCanReadStation(motherOp, 'st-madre')).not.toThrow();
    expect(() => accessPolicyService.assertCanReadStation(motherOp, 'st-hija')).toThrow(AppHttpError);

    expect(accessPolicyService.assertCanOperateLoading(motherOp, 'other-id')).toBe('st-madre');
    expect(() => accessPolicyService.assertCanOperateLoading(daughterOp, 'st-madre')).toThrow(
      AppHttpError
    );

    expect(accessPolicyService.assertCanOperateUnloading(daughterOp, 'other-id')).toBe('st-hija');
    expect(() => accessPolicyService.assertCanOperateUnloading(motherOp, 'st-hija')).toThrow(
      AppHttpError
    );
  });

  it('mantiene modo solo consulta para ADMIN y acceso total para SUPER_ADMIN', () => {
    const admin = { id: 'adm-1', role: 'ADMIN', stationId: null, stationType: null };
    const superAdmin = { id: 'sa-1', role: 'SUPER_ADMIN', stationId: null, stationType: null };

    expect(accessPolicyService.resolveStationListFilter(admin)).toEqual({});
    expect(accessPolicyService.resolveStationListFilter(superAdmin)).toEqual({});
    expect(accessPolicyService.resolveAforoStationId(admin, 'st-1', false)).toBe('st-1');
    expect(() => accessPolicyService.resolveAforoStationId(admin, 'st-1', true)).toThrow(
      AppHttpError
    );
    expect(accessPolicyService.resolveAforoStationId(superAdmin, 'st-1', true)).toBe('st-1');
    expect(() => accessPolicyService.assertCanOperateLoading(admin, 'st-1')).toThrow(AppHttpError);
    expect(() => accessPolicyService.assertCanOperateUnloading(admin, 'st-1')).toThrow(AppHttpError);
    expect(accessPolicyService.canManageTargetUser('ADMIN', 'OPERATOR')).toBe(true);
    expect(accessPolicyService.canManageTargetUser('ADMIN', 'ADMIN')).toBe(false);
    expect(accessPolicyService.canManageTargetUser('SUPER_ADMIN', 'ADMIN')).toBe(true);
  });
});

describe('CalculateThermodynamicTransferUseCase (Optimizaciones O(1) con equivalencia física exacta)', () => {
  const thermo = new CalculateThermodynamicTransferUseCase();

  it('calculateVolumeFactorSm3PerLiter escala linealmente y coincide con calculateInstantInventory', () => {
    const totalLiters = 13490;
    const factor = thermo.calculateVolumeFactorSm3PerLiter(250, 30, 1.01325);
    const scaledSm3 = Number((factor * totalLiters).toFixed(2));
    const direct = thermo.calculateInstantInventory(250, 30, totalLiters, 1.01325);

    expect(Math.abs(scaledSm3 - direct.volumeSm3)).toBeLessThanOrEqual(0.02);
  });

  it('calculateUniformTransfer (2 Z-solves) coincide con calculateCylinderBatchTransfer de 12 cilindros', () => {
    const cylCount = 12;
    const cylLiters = 2320;
    const uniform = thermo.calculateUniformTransfer(
      35,
      242,
      30,
      34,
      cylCount * cylLiters,
      'CARGUE',
      1.01325
    );
    const batch = thermo.calculateCylinderBatchTransfer(
      Array.from({ length: cylCount }, (_, idx) => ({
        cylinderNumber: idx + 1,
        initialPressureBarg: 35,
        finalPressureBarg: 242,
        volumeLiters: cylLiters,
      })),
      30,
      34,
      'CARGUE',
      1.01325
    );

    expect(Math.abs(uniform.volumeSm3 - batch.totalVolumeSm3)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(uniform.massKg - batch.totalMassKg)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(uniform.finalVolumeSm3 - batch.totalFinalVolumeSm3)).toBeLessThanOrEqual(0.05);
  });

  it('calculateCylinderBatchTransfer expone totalFinalVolumeSm3 exacto para colchón residual sin recálculo', () => {
    const finalPressures = [90, 90, 90, 120, 120, 120, 130, 130, 130, 150, 150, 150];
    const batch = thermo.calculateCylinderBatchTransfer(
      finalPressures.map((pf, idx) => ({
        cylinderNumber: idx + 1,
        initialPressureBarg: 220,
        finalPressureBarg: pf,
        volumeLiters: 2320,
      })),
      30,
      30,
      'DESCARGUE',
      1.01325
    );

    const independentHeel = finalPressures.reduce(
      (sum, pf) => sum + thermo.calculateInstantInventory(pf, 30, 2320, 1.01325).volumeSm3,
      0
    );

    expect(Math.abs(batch.totalFinalVolumeSm3 - independentHeel)).toBeLessThanOrEqual(0.1);
  });
});
