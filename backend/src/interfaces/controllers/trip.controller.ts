import type { Response } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isAdminOrSuperRole,
  isAdminRole,
  isSuperAdminRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import { CalculateThermodynamicTransferUseCase } from '../../application/use-cases/CalculateThermodynamicTransfer';
import { CylinderTransferInput, STANDARD_PRESSURE_BAR } from '../../domain/entities/Thermodynamics';
import { getParamId, handleControllerError, prisma, resolveGasComposition } from './helpers';

const thermo = new CalculateThermodynamicTransferUseCase();

const loadingEventInputSchema = z.object({
  eventType: z.enum(['CARGUE_INICIAL', 'REQUINTE']).default('CARGUE_INICIAL'),
  eventDate: z.string().optional().nullable().transform((s) => (s ? new Date(s) : new Date())),
  initialPressureBar: z.number().nonnegative().max(260),
  finalPressureBar: z.number().nonnegative().max(260),
  initialTempC: z.number().min(-20).max(80),
  finalTempC: z.number().min(-20).max(80),
  towerMeterInitial: z.number().nonnegative().optional().nullable(),
  towerMeterFinal: z.number().nonnegative().optional().nullable(),
  towerMeterVolumeSm3: z.number().nonnegative().optional().nullable(),
  cvMeterInitial: z.number().nonnegative().optional().nullable(),
  cvMeterFinal: z.number().nonnegative().optional().nullable(),
  cvMeterVolumeSm3: z.number().nonnegative().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const createTripSchema = z.object({
  remisionNumber: z.string().trim().min(1),
  originStationId: z.string().min(1),
  trailerId: z.string().min(1),
  tractorPlate: z.string().trim().optional().nullable(),
  driverName: z.string().trim().optional().nullable(),
  gasProfileId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  startedAt: z.string().optional().nullable().transform((s) => (s ? new Date(s) : new Date())),
  initialLoading: loadingEventInputSchema.optional(),
});

const unloadingStopSchema = z.object({
  stationId: z.string().min(1),
  isFinalStop: z.boolean().default(false),
  arrivalTime: z.string().optional().nullable().transform((s) => (s ? new Date(s) : new Date())),
  departureTime: z.string().optional().nullable().transform((s) => (s ? new Date(s) : null)),
  uatTempC: z.number().min(-20).max(80),
  ambientTempC: z.number().min(-20).max(80).optional().nullable(),
  massMeterKg: z.number().nonnegative().optional().nullable(),
  administratorName: z.string().trim().optional().nullable(),
  observations: z.string().optional().nullable(),
  cylinders: z
    .array(
      z.object({
        cylinderNumber: z.number().int().positive(),
        initialPressureBar: z.number().nonnegative().max(260),
        finalPressureBar: z.number().nonnegative().max(260),
      })
    )
    .min(1),
  banks: z
    .array(
      z.object({
        bankId: z.string().optional().nullable(),
        bankLabel: z.string().trim().min(1),
        totalCapacityLiters: z.number().positive(),
        initialPressureBar: z.number().nonnegative().max(260),
        finalPressureBar: z.number().nonnegative().max(260),
      })
    )
    .default([]),
});

function resolveMeteredVolume(ev: z.infer<typeof loadingEventInputSchema>): number {
  if (typeof ev.towerMeterVolumeSm3 === 'number' && ev.towerMeterVolumeSm3 > 0) {
    return ev.towerMeterVolumeSm3;
  }
  if (
    typeof ev.towerMeterFinal === 'number' &&
    typeof ev.towerMeterInitial === 'number' &&
    ev.towerMeterFinal >= ev.towerMeterInitial
  ) {
    return Number((ev.towerMeterFinal - ev.towerMeterInitial).toFixed(2));
  }
  if (typeof ev.cvMeterVolumeSm3 === 'number' && ev.cvMeterVolumeSm3 > 0) {
    return ev.cvMeterVolumeSm3;
  }
  if (
    typeof ev.cvMeterFinal === 'number' &&
    typeof ev.cvMeterInitial === 'number' &&
    ev.cvMeterFinal >= ev.cvMeterInitial
  ) {
    return Number((ev.cvMeterFinal - ev.cvMeterInitial).toFixed(2));
  }
  return 0;
}

async function computeUnloadingCalculations(
  tripId: string,
  payload: z.infer<typeof unloadingStopSchema>,
  req: AuthenticatedRequest
) {
  if (isAdminRole(req.user?.role)) {
    throw Object.assign(
      new Error('Los administradores operan en modo solo consulta y no pueden registrar descargues.'),
      { statusCode: 403 }
    );
  }
  const superAdmin = isSuperAdminRole(req.user?.role);
  if (!superAdmin) {
    if (!req.user?.stationId || req.user.stationType === 'MADRE') {
      throw Object.assign(
        new Error('Solo operadores de estación receptora pueden registrar descargues.'),
        { statusCode: 403 }
      );
    }
    payload.stationId = req.user.stationId;
  }

  const [trip, station] = await Promise.all([
    prisma.uatTrip.findUnique({
      where: { id: tripId },
      include: {
        originStation: true,
        trailer: true,
        loadingEvents: { orderBy: { eventDate: 'asc' } },
        unloadingStops: { orderBy: { stopOrder: 'asc' } },
      },
    }),
    prisma.station.findUnique({
      where: { id: payload.stationId },
      include: { motherStation: { select: { defaultGasProfileId: true } } },
    }),
  ]);

  if (!trip) {
    throw Object.assign(new Error('Viaje no encontrado'), { statusCode: 404 });
  }
  if (!station) {
    throw Object.assign(new Error('Estación destino no encontrada'), { statusCode: 404 });
  }

  const gasComposition = await resolveGasComposition(
    trip.gasProfileId ??
      station.motherStation?.defaultGasProfileId ??
      station.defaultGasProfileId ??
      trip.originStation.defaultGasProfileId
  );

  // Cálculo cilindro por cilindro (llave por llave) para la UAT
  const uatBatch = thermo.calculateCylinderBatchTransfer(
    payload.cylinders.map((c) => ({
      cylinderNumber: c.cylinderNumber,
      initialPressureBarg: c.initialPressureBar,
      finalPressureBarg: c.finalPressureBar,
      volumeLiters: trip.trailer.cylinderCapacityLiters,
    })),
    payload.uatTempC,
    payload.uatTempC,
    'DESCARGUE',
    station.atmosphericPressureBar ?? STANDARD_PRESSURE_BAR,
    gasComposition
  );

  // Cálculo por almacenaje local en EDS (CARGUE = Pf - Pi)
  const bankTempC = payload.ambientTempC ?? payload.uatTempC;
  const bankResults = payload.banks.map((b, idx) => {
    const resBank = thermo.calculateCylinderBatchTransfer(
      [
        {
          cylinderNumber: idx + 1,
          initialPressureBarg: b.initialPressureBar,
          finalPressureBarg: b.finalPressureBar,
          volumeLiters: b.totalCapacityLiters,
        },
      ],
      bankTempC,
      bankTempC,
      'CARGUE',
      station.atmosphericPressureBar ?? STANDARD_PRESSURE_BAR,
      gasComposition
    );
    return {
      bankId: b.bankId ?? null,
      bankLabel: b.bankLabel,
      initialPressureBar: b.initialPressureBar,
      finalPressureBar: b.finalPressureBar,
      calculatedVolumeSm3: resBank.totalVolumeSm3,
      calculatedMassKg: resBank.totalMassKg,
    };
  });

  const totalBankVolumeSm3 = Number(
    bankResults.reduce((acc, b) => acc + b.calculatedVolumeSm3, 0).toFixed(2)
  );
  const totalBankMassKg = Number(
    bankResults.reduce((acc, b) => acc + b.calculatedMassKg, 0).toFixed(2)
  );

  return {
    trip,
    station,
    gasComposition,
    uatBatch,
    bankResults,
    totalBankVolumeSm3,
    totalBankMassKg,
  };
}

export const tripController = {
  async getTrips(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, trailerId, originStationId, forUnloading } = req.query;
      const canViewAll = isAdminOrSuperRole(req.user?.role);
      const userStationId = req.user?.stationId ?? null;
      const userStationType = req.user?.stationType ?? null;
      const isUnloadingMode = forUnloading === 'true';

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const where: Record<string, any> = {};
      if (typeof status === 'string' && status.length > 0) where.status = status;
      if (typeof trailerId === 'string' && trailerId.length > 0) where.trailerId = trailerId;
      if (typeof originStationId === 'string' && originStationId.length > 0) {
        where.originStationId = originStationId;
      }

      if (!canViewAll) {
        if (!userStationId) {
          res.status(200).json({ success: true, data: [] });
          return;
        }
        if (userStationType === 'MADRE') {
          where.originStationId = userStationId;
        } else if (isUnloadingMode) {
          // Selector de Descargue: viajes activos disponibles para recibir parada en EDS Hija
          where.status = { in: ['ABIERTO', 'DESPACHADO'] };
        } else {
          // Historial de Estación Hija: únicamente viajes en los que su estación participó
          where.unloadingStops = { some: { stationId: userStationId } };
        }
      }

      const rawLimit = Number(req.query.limit);
      const take =
        Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 300) : 100;

      const trips = await prisma.uatTrip.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        take,
        include: {
          originStation: {
            select: {
              id: true,
              name: true,
              city: true,
              stationType: true,
              tolerancePercent: true,
            },
          },
          trailer: {
            select: {
              id: true,
              plate: true,
              code: true,
              cylinderCount: true,
              cylinderCapacityLiters: true,
              totalCapacityLiters: true,
            },
          },
          loadingEvents: {
            orderBy: { eventDate: 'asc' },
            select: {
              id: true,
              eventType: true,
              eventDate: true,
              initialPressureBar: true,
              finalPressureBar: true,
              initialTempC: true,
              finalTempC: true,
              calculatedVolumeSm3: true,
              calculatedMassKg: true,
            },
          },
          unloadingStops: {
            orderBy: { stopOrder: 'asc' },
            select: {
              id: true,
              stopOrder: true,
              stationId: true,
              isFinalStop: true,
              uatTempC: true,
              totalUatVolumeSm3: true,
              totalBankVolumeSm3: true,
              station: {
                select: { id: true, name: true, city: true },
              },
            },
          },
        },
      });

      res.status(200).json({ success: true, data: trips });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando viajes UAT');
    }
  },

  async getTripById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }

      const trip = await prisma.uatTrip.findUnique({
        where: { id },
        include: {
          originStation: true,
          trailer: true,
          loadingEvents: { orderBy: { eventDate: 'asc' } },
          unloadingStops: {
            orderBy: { stopOrder: 'asc' },
            include: {
              station: true,
              cylinderReadings: { orderBy: { cylinderNumber: 'asc' } },
              bankReadings: true,
            },
          },
        },
      });

      if (!trip) {
        res.status(404).json({ success: false, error: 'Viaje no encontrado' });
        return;
      }

      if (!isAdminOrSuperRole(req.user?.role)) {
        const userStationId = req.user?.stationId;
        const allowed =
          trip.originStationId === userStationId ||
          trip.status === 'ABIERTO' ||
          trip.status === 'DESPACHADO' ||
          trip.unloadingStops.some((s) => s.stationId === userStationId);
        if (!allowed) {
          res.status(403).json({ success: false, error: 'No tienes acceso a este viaje.' });
          return;
        }
      }

      const baseExpectedSm3 =
        trip.totalMeteredVolumeSm3 > 0
          ? trip.totalMeteredVolumeSm3
          : trip.totalCalculatedLoadedSm3;

      const variation = thermo.evaluateVariation(
        baseExpectedSm3,
        trip.totalUnloadedUatSm3,
        trip.originStation.tolerancePercent,
        3.0
      );

      res.status(200).json({
        success: true,
        data: {
          ...trip,
          balance: {
            meteredLoadedSm3: trip.totalMeteredVolumeSm3,
            calculatedLoadedSm3: trip.totalCalculatedLoadedSm3,
            totalUnloadedUatSm3: trip.totalUnloadedUatSm3,
            totalUnloadedBanksSm3: trip.totalUnloadedBanksSm3,
            residualHeelSm3: trip.residualHeelSm3,
            variation,
          },
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando detalle del viaje');
    }
  },

  async createTrip(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (isAdminRole(req.user?.role)) {
        res.status(403).json({
          success: false,
          error: 'Los administradores operan en modo solo consulta y no pueden crear viajes.',
        });
        return;
      }

      const parsed = createTripSchema.parse(req.body);
      const superAdmin = isSuperAdminRole(req.user?.role);

      if (!superAdmin) {
        if (!req.user?.stationId || req.user.stationType !== 'MADRE') {
          res.status(403).json({
            success: false,
            error: 'Solo operadores de Estación Madre pueden crear viajes.',
          });
          return;
        }
        parsed.originStationId = req.user.stationId;
      }

      const [originStation, trailer] = await Promise.all([
        prisma.station.findUnique({ where: { id: parsed.originStationId } }),
        prisma.trailerUnit.findUnique({ where: { id: parsed.trailerId } }),
      ]);

      if (!originStation) {
        res.status(404).json({ success: false, error: 'Estación madre no encontrada' });
        return;
      }
      if (!trailer) {
        res.status(404).json({ success: false, error: 'Tráiler UAT no encontrado' });
        return;
      }

      const gasProfileId = parsed.gasProfileId ?? originStation.defaultGasProfileId ?? null;
      const gasComposition = await resolveGasComposition(gasProfileId);

      const created = await prisma.$transaction(async (tx) => {
        let meteredLoadedSm3 = 0;
        let calculatedLoadedSm3 = 0;
        let calculatedMassKg = 0;
        let loadingData: {
          eventType: string;
          eventDate: Date;
          initialPressureBar: number;
          finalPressureBar: number;
          initialTempC: number;
          finalTempC: number;
          towerMeterInitial?: number | null;
          towerMeterFinal?: number | null;
          towerMeterVolumeSm3?: number | null;
          cvMeterInitial?: number | null;
          cvMeterFinal?: number | null;
          cvMeterVolumeSm3?: number | null;
          calculatedVolumeSm3: number;
          calculatedMassKg: number;
          notes?: string | null;
        } | null = null;

        if (parsed.initialLoading) {
          const ev = parsed.initialLoading;
          const cylinders: CylinderTransferInput[] = Array.from(
            { length: trailer.cylinderCount },
            (_, idx) => ({
              cylinderNumber: idx + 1,
              initialPressureBarg: ev.initialPressureBar,
              finalPressureBarg: ev.finalPressureBar,
              volumeLiters: trailer.cylinderCapacityLiters,
            })
          );

          const batchResult = thermo.calculateCylinderBatchTransfer(
            cylinders,
            ev.initialTempC,
            ev.finalTempC,
            'CARGUE',
            originStation.atmosphericPressureBar,
            gasComposition
          );

          const meteredVol = resolveMeteredVolume(ev);
          meteredLoadedSm3 = meteredVol;
          calculatedLoadedSm3 = batchResult.totalVolumeSm3;
          calculatedMassKg = batchResult.totalMassKg;

          loadingData = {
            eventType: ev.eventType,
            eventDate: ev.eventDate,
            initialPressureBar: ev.initialPressureBar,
            finalPressureBar: ev.finalPressureBar,
            initialTempC: ev.initialTempC,
            finalTempC: ev.finalTempC,
            towerMeterInitial: ev.towerMeterInitial ?? null,
            towerMeterFinal: ev.towerMeterFinal ?? null,
            towerMeterVolumeSm3:
              ev.towerMeterVolumeSm3 ??
              (ev.towerMeterFinal != null && ev.towerMeterInitial != null
                ? Number((ev.towerMeterFinal - ev.towerMeterInitial).toFixed(2))
                : null),
            cvMeterInitial: ev.cvMeterInitial ?? null,
            cvMeterFinal: ev.cvMeterFinal ?? null,
            cvMeterVolumeSm3:
              ev.cvMeterVolumeSm3 ??
              (ev.cvMeterFinal != null && ev.cvMeterInitial != null
                ? Number((ev.cvMeterFinal - ev.cvMeterInitial).toFixed(2))
                : null),
            calculatedVolumeSm3: calculatedLoadedSm3,
            calculatedMassKg,
            notes: ev.notes ?? null,
          };
        }

        return tx.uatTrip.create({
          data: {
            remisionNumber: parsed.remisionNumber,
            originStationId: parsed.originStationId,
            trailerId: parsed.trailerId,
            tractorPlate: parsed.tractorPlate ?? null,
            driverName: parsed.driverName ?? null,
            gasProfileId,
            notes: parsed.notes ?? null,
            startedAt: parsed.startedAt,
            status: 'ABIERTO',
            totalMeteredVolumeSm3: meteredLoadedSm3,
            totalCalculatedLoadedSm3: calculatedLoadedSm3,
            loadingEvents: loadingData ? { create: [loadingData] } : undefined,
          },
          include: {
            originStation: true,
            trailer: true,
            loadingEvents: true,
            unloadingStops: true,
          },
        });
      });

      res.status(201).json({ success: true, data: created });
    } catch (error) {
      handleControllerError(res, error, 'Error creando viaje UAT');
    }
  },

  async addLoadingEvent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) {
        res.status(400).json({ success: false, error: 'ID de viaje inválido' });
        return;
      }

      if (isAdminRole(req.user?.role)) {
        res.status(403).json({
          success: false,
          error: 'Los administradores operan en modo solo consulta y no pueden registrar requintes.',
        });
        return;
      }

      const superAdmin = isSuperAdminRole(req.user?.role);
      if (!superAdmin && req.user?.stationType !== 'MADRE') {
        res.status(403).json({
          success: false,
          error: 'Solo operadores de Estación Madre pueden registrar cargues o requintes.',
        });
        return;
      }

      const ev = loadingEventInputSchema.parse(req.body);
      const trip = await prisma.uatTrip.findUnique({
        where: { id: tripId },
        include: { originStation: true, trailer: true, loadingEvents: true },
      });

      if (!trip) {
        res.status(404).json({ success: false, error: 'Viaje no encontrado' });
        return;
      }
      if (trip.status === 'DESPACHADO' || trip.status === 'CERRADO') {
        res.status(400).json({
          success: false,
          error: 'Este viaje ya inició descargue o está cerrado y no admite más requintes.',
        });
        return;
      }
      if (!superAdmin && trip.originStationId !== req.user?.stationId) {
        res.status(403).json({
          success: false,
          error: 'Solo puedes registrar requintes en viajes de tu propia Estación Madre.',
        });
        return;
      }

      const gasComposition = await resolveGasComposition(
        trip.gasProfileId ?? trip.originStation.defaultGasProfileId
      );

      const cylinders: CylinderTransferInput[] = Array.from(
        { length: trip.trailer.cylinderCount },
        (_, idx) => ({
          cylinderNumber: idx + 1,
          initialPressureBarg: ev.initialPressureBar,
          finalPressureBarg: ev.finalPressureBar,
          volumeLiters: trip.trailer.cylinderCapacityLiters,
        })
      );

      const batchResult = thermo.calculateCylinderBatchTransfer(
        cylinders,
        ev.initialTempC,
        ev.finalTempC,
        'CARGUE',
        trip.originStation.atmosphericPressureBar,
        gasComposition
      );

      const meteredVol = resolveMeteredVolume(ev);
      const newTotalMetered = Number((trip.totalMeteredVolumeSm3 + meteredVol).toFixed(2));
      const newTotalCalculated = Number(
        (trip.totalCalculatedLoadedSm3 + batchResult.totalVolumeSm3).toFixed(2)
      );

      const updatedTrip = await prisma.$transaction(async (tx) => {
        await tx.uatLoadingEvent.create({
          data: {
            tripId,
            eventType: ev.eventType,
            eventDate: ev.eventDate,
            initialPressureBar: ev.initialPressureBar,
            finalPressureBar: ev.finalPressureBar,
            initialTempC: ev.initialTempC,
            finalTempC: ev.finalTempC,
            towerMeterInitial: ev.towerMeterInitial ?? null,
            towerMeterFinal: ev.towerMeterFinal ?? null,
            towerMeterVolumeSm3:
              ev.towerMeterVolumeSm3 ??
              (ev.towerMeterFinal != null && ev.towerMeterInitial != null
                ? Number((ev.towerMeterFinal - ev.towerMeterInitial).toFixed(2))
                : null),
            cvMeterInitial: ev.cvMeterInitial ?? null,
            cvMeterFinal: ev.cvMeterFinal ?? null,
            cvMeterVolumeSm3:
              ev.cvMeterVolumeSm3 ??
              (ev.cvMeterFinal != null && ev.cvMeterInitial != null
                ? Number((ev.cvMeterFinal - ev.cvMeterInitial).toFixed(2))
                : null),
            calculatedVolumeSm3: batchResult.totalVolumeSm3,
            calculatedMassKg: batchResult.totalMassKg,
            notes: ev.notes ?? null,
          },
        });

        return tx.uatTrip.update({
          where: { id: tripId },
          data: {
            totalMeteredVolumeSm3: newTotalMetered,
            totalCalculatedLoadedSm3: newTotalCalculated,
            status: 'ABIERTO',
          },
          include: {
            originStation: true,
            trailer: true,
            loadingEvents: { orderBy: { eventDate: 'asc' } },
            unloadingStops: {
              orderBy: { stopOrder: 'asc' },
              include: { station: true, cylinderReadings: true, bankReadings: true },
            },
          },
        });
      });

      res.status(201).json({ success: true, data: updatedTrip });
    } catch (error) {
      handleControllerError(res, error, 'Error registrando cargue/requinte en viaje');
    }
  },

  async previewUnloadingStop(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) {
        res.status(400).json({ success: false, error: 'ID de viaje inválido' });
        return;
      }

      const payload = unloadingStopSchema.parse(req.body);
      const { uatBatch, bankResults, totalBankVolumeSm3, totalBankMassKg } =
        await computeUnloadingCalculations(tripId, payload, req);

      res.json({
        success: true,
        data: {
          totalUatVolumeSm3: uatBatch.totalVolumeSm3,
          totalUatMassKg: uatBatch.totalMassKg,
          totalBankVolumeSm3,
          totalBankMassKg,
          cylinders: uatBatch.items.map((item) => ({
            cylinderNumber: item.cylinderNumber,
            volumeSm3: item.volumeSm3,
            massKg: item.massKg,
          })),
          banks: bankResults.map((b) => ({
            bankId: b.bankId,
            bankLabel: b.bankLabel,
            calculatedVolumeSm3: b.calculatedVolumeSm3,
            calculatedMassKg: b.calculatedMassKg,
          })),
        },
      });
    } catch (error) {
      const customErr = error as { statusCode?: number; message?: string };
      if (customErr.statusCode) {
        res.status(customErr.statusCode).json({ success: false, error: customErr.message });
        return;
      }
      handleControllerError(res, error, 'Error calculando vista previa de descargue');
    }
  },

  async addUnloadingStop(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) {
        res.status(400).json({ success: false, error: 'ID de viaje inválido' });
        return;
      }

      const payload = unloadingStopSchema.parse(req.body);
      const {
        trip,
        station,
        gasComposition,
        uatBatch,
        bankResults,
        totalBankVolumeSm3,
        totalBankMassKg,
      } = await computeUnloadingCalculations(tripId, payload, req);

      const massMeterSm3 =
        typeof payload.massMeterKg === 'number' && payload.massMeterKg > 0
          ? thermo.convertMassToStandardVolume(payload.massMeterKg, gasComposition).volumeSm3
          : null;

      // Si es último traslado, estimar el colchón residual remanente con las presiones finales de UAT
      let residualHeelSm3 = trip.residualHeelSm3;
      if (payload.isFinalStop) {
        residualHeelSm3 = Number(
          payload.cylinders
            .reduce((acc, c) => {
              const inv = thermo.calculateInstantInventory(
                c.finalPressureBar,
                payload.uatTempC,
                trip.trailer.cylinderCapacityLiters,
                station.atmosphericPressureBar ?? STANDARD_PRESSURE_BAR,
                gasComposition
              );
              return acc + inv.volumeSm3;
            }, 0)
            .toFixed(2)
        );
      }

      const stopOrder = trip.unloadingStops.length + 1;
      const newTotalUnloadedUat = Number(
        (trip.totalUnloadedUatSm3 + uatBatch.totalVolumeSm3).toFixed(2)
      );
      const newTotalUnloadedBanks = Number(
        (trip.totalUnloadedBanksSm3 + totalBankVolumeSm3).toFixed(2)
      );

      const updatedTrip = await prisma.$transaction(async (tx) => {
        await tx.uatUnloadingStop.create({
          data: {
            tripId,
            stationId: payload.stationId,
            stopOrder,
            isFinalStop: payload.isFinalStop,
            arrivalTime: payload.arrivalTime,
            departureTime: payload.departureTime,
            uatTempC: payload.uatTempC,
            ambientTempC: payload.ambientTempC ?? null,
            totalUatVolumeSm3: uatBatch.totalVolumeSm3,
            totalUatMassKg: uatBatch.totalMassKg,
            totalBankVolumeSm3,
            totalBankMassKg,
            massMeterKg: payload.massMeterKg ?? null,
            massMeterSm3,
            administratorName: payload.administratorName ?? null,
            observations: payload.observations ?? null,
            cylinderReadings: {
              create: uatBatch.items.map((item) => ({
                cylinderNumber: item.cylinderNumber,
                initialPressureBar: item.initialPressureBar,
                finalPressureBar: item.finalPressureBar,
                calculatedVolumeSm3: item.volumeSm3,
                calculatedMassKg: item.massKg,
              })),
            },
            bankReadings: {
              create: bankResults,
            },
          },
        });

        return tx.uatTrip.update({
          where: { id: tripId },
          data: {
            totalUnloadedUatSm3: newTotalUnloadedUat,
            totalUnloadedBanksSm3: newTotalUnloadedBanks,
            residualHeelSm3,
            status: payload.isFinalStop ? 'CERRADO' : 'DESPACHADO',
            closedAt: payload.isFinalStop ? new Date() : null,
          },
          include: {
            originStation: true,
            trailer: true,
            loadingEvents: { orderBy: { eventDate: 'asc' } },
            unloadingStops: {
              orderBy: { stopOrder: 'asc' },
              include: {
                station: true,
                cylinderReadings: { orderBy: { cylinderNumber: 'asc' } },
                bankReadings: true,
              },
            },
          },
        });
      });

      res.status(201).json({ success: true, data: updatedTrip });
    } catch (error) {
      handleControllerError(res, error, 'Error registrando descargue en estación');
    }
  },

  async deleteTrip(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const existing = await prisma.uatTrip.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Viaje no encontrado' });
        return;
      }
      await prisma.uatTrip.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando viaje UAT');
    }
  },
};
