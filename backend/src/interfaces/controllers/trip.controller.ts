import type { Response } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isAdminOrSuperRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { accessPolicyService } from '../../application/services/AccessPolicyService';
import { tripService } from '../../application/services/TripService';
import {
  getParamId,
  handleControllerError,
  parseBoundedLimit,
  prisma,
} from './helpers';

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

const tripSummaryInclude = {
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
  unloadingStops: {
    orderBy: { stopOrder: 'asc' as const },
    select: {
      id: true,
      stopOrder: true,
      stationId: true,
      isFinalStop: true,
      uatTempC: true,
      totalUatVolumeSm3: true,
      totalBankVolumeSm3: true,
      station: { select: { id: true, name: true, city: true } },
    },
  },
} as const;

const tripDetailInclude = {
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
  loadingEvents: { orderBy: { eventDate: 'asc' as const } },
  unloadingStops: {
    orderBy: { stopOrder: 'asc' as const },
    include: {
      station: { select: { id: true, name: true, city: true } },
      cylinderReadings: { orderBy: { cylinderNumber: 'asc' as const } },
      bankReadings: true,
    },
  },
} as const;

export const tripController = {
  async getTrips(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, trailerId, originStationId, forUnloading } = req.query;
      const where = accessPolicyService.resolveTripListFilter(req.user, {
        status: typeof status === 'string' && status.length > 0 ? status : undefined,
        trailerId: typeof trailerId === 'string' && trailerId.length > 0 ? trailerId : undefined,
        originStationId:
          typeof originStationId === 'string' && originStationId.length > 0
            ? originStationId
            : undefined,
        forUnloading: forUnloading === 'true',
      });

      if (!where) {
        res.status(200).json({ success: true, data: [] });
        return;
      }

      const take = parseBoundedLimit(req.query.limit, 100, 300);

      // Listado ligero: omite `loadingEvents` y lecturas de cilindros/bancos (se hidratan en GET /trips/:id)
      const trips = await prisma.uatTrip.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        take,
        include: tripSummaryInclude,
      });

      res.status(200).json({ success: true, data: trips });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando viajes UAT');
    }
  },

  async getTripById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      // Verificación RBAC ligera antes de traer cylinderReadings y bankReadings
      if (!isAdminOrSuperRole(req.user?.role)) {
        const meta = await prisma.uatTrip.findUnique({
          where: { id },
          select: {
            originStationId: true,
            status: true,
            unloadingStops: { select: { stationId: true } },
          },
        });
        if (!meta) throw new AppHttpError('Viaje no encontrado', 404);
        if (!accessPolicyService.canAccessTrip(req.user, meta)) {
          throw new AppHttpError('No tienes acceso a este viaje.', 403);
        }
      }

      const trip = await prisma.uatTrip.findUnique({
        where: { id },
        include: tripDetailInclude,
      });
      if (!trip) throw new AppHttpError('Viaje no encontrado', 404);

      const balance = tripService.computeTripBalance(trip);

      res.status(200).json({
        success: true,
        data: { ...trip, balance },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando detalle del viaje');
    }
  },

  async createTrip(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parsed = createTripSchema.parse(req.body);
      const effectiveOriginId = accessPolicyService.assertCanOperateLoading(
        req.user,
        parsed.originStationId
      );

      const [originStation, trailer] = await Promise.all([
        prisma.station.findUnique({
          where: { id: effectiveOriginId },
          select: {
            id: true,
            active: true,
            atmosphericPressureBar: true,
            defaultGasProfileId: true,
          },
        }),
        prisma.trailerUnit.findUnique({
          where: { id: parsed.trailerId },
          select: { id: true, active: true, totalCapacityLiters: true },
        }),
      ]);

      if (!originStation || !originStation.active) {
        throw new AppHttpError('Estación madre no encontrada o inactiva', 404);
      }
      if (!trailer || !trailer.active) {
        throw new AppHttpError('Tráiler UAT no encontrado o inactivo', 404);
      }

      const gasProfileId = parsed.gasProfileId ?? originStation.defaultGasProfileId ?? null;

      // Cálculo termodinámico O(1) fuera de BD (evita retener conexiones/locks durante CPU)
      const initialLoad = parsed.initialLoading
        ? await tripService.buildLoadingEventRecord(
            parsed.initialLoading,
            trailer.totalCapacityLiters,
            originStation.atmosphericPressureBar,
            gasProfileId
          )
        : null;

      const created = await prisma.uatTrip.create({
        data: {
          remisionNumber: parsed.remisionNumber,
          originStationId: effectiveOriginId,
          trailerId: parsed.trailerId,
          tractorPlate: parsed.tractorPlate ?? null,
          driverName: parsed.driverName ?? null,
          gasProfileId,
          status: 'ABIERTO',
          totalMeteredVolumeSm3: initialLoad?.meteredSm3 ?? 0,
          totalCalculatedLoadedSm3: initialLoad?.calculatedVolumeSm3 ?? 0,
          notes: parsed.notes ?? null,
          startedAt: parsed.startedAt,
          ...(initialLoad ? { loadingEvents: { create: initialLoad.recordData } } : {}),
        },
        include: {
          ...tripSummaryInclude,
          loadingEvents: { orderBy: { eventDate: 'asc' } },
        },
      });

      res.status(201).json({ success: true, data: created });
    } catch (error) {
      handleControllerError(res, error, 'Error creando viaje UAT');
    }
  },

  async addLoadingEvent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) throw new AppHttpError('ID de viaje inválido', 400);

      const ev = loadingEventInputSchema.parse({
        ...req.body,
        eventType: req.body?.eventType || 'REQUINTE',
      });

      const trip = await prisma.uatTrip.findUnique({
        where: { id: tripId },
        select: {
          id: true,
          status: true,
          originStationId: true,
          gasProfileId: true,
          originStation: { select: { atmosphericPressureBar: true, defaultGasProfileId: true } },
          trailer: { select: { totalCapacityLiters: true } },
        },
      });
      if (!trip) throw new AppHttpError('Viaje no encontrado', 404);

      accessPolicyService.assertCanAddLoadingToTrip(req.user, trip.originStationId);

      if (trip.status === 'CERRADO') {
        throw new AppHttpError('No se pueden agregar cargues a un viaje cerrado.', 400);
      }

      const gasProfileId = trip.gasProfileId ?? trip.originStation.defaultGasProfileId ?? null;
      const computed = await tripService.buildLoadingEventRecord(
        ev,
        trip.trailer.totalCapacityLiters,
        trip.originStation.atmosphericPressureBar,
        gasProfileId
      );

      // Incrementos atómicos dentro de transacción para prevenir lost-update concurrente
      const updatedTrip = await prisma.$transaction(async (tx) => {
        await tx.uatLoadingEvent.create({
          data: {
            tripId,
            ...computed.recordData,
          },
        });

        return tx.uatTrip.update({
          where: { id: tripId },
          data: {
            totalMeteredVolumeSm3: { increment: computed.meteredSm3 },
            totalCalculatedLoadedSm3: { increment: computed.calculatedVolumeSm3 },
          },
          include: {
            ...tripSummaryInclude,
            loadingEvents: { orderBy: { eventDate: 'asc' } },
          },
        });
      });

      res.status(201).json({ success: true, data: updatedTrip });
    } catch (error) {
      handleControllerError(res, error, 'Error agregando evento de cargue/requinte');
    }
  },

  async previewUnloadingStop(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) throw new AppHttpError('ID de viaje inválido', 400);

      const payload = unloadingStopSchema.parse(req.body);
      const calc = await tripService.computeUnloadingCalculations(tripId, payload, req.user);

      res.status(200).json({
        success: true,
        data: {
          totalUatVolumeSm3: calc.uatBatch.totalVolumeSm3,
          totalUatMassKg: calc.uatBatch.totalMassKg,
          totalBankVolumeSm3: calc.totalBankVolumeSm3,
          totalBankMassKg: calc.totalBankMassKg,
          massMeterSm3: calc.massMeterSm3,
          cylinders: calc.uatBatch.items,
          banks: calc.bankResults,
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error previsualizando descargue');
    }
  },

  async addUnloadingStop(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const tripId = getParamId(req);
      if (!tripId) throw new AppHttpError('ID de viaje inválido', 400);

      const payload = unloadingStopSchema.parse(req.body);
      const calc = await tripService.computeUnloadingCalculations(tripId, payload, req.user);

      // Transacción atómica: calcula stopOrder dentro de tx y usa `{ increment }` para evitar race conditions
      const updatedTrip = await prisma.$transaction(async (tx) => {
        const existingStopsCount = await tx.uatUnloadingStop.count({ where: { tripId } });
        const nextStopOrder = existingStopsCount + 1;

        await tx.uatUnloadingStop.create({
          data: {
            tripId,
            stationId: calc.effectiveStationId,
            stopOrder: nextStopOrder,
            isFinalStop: payload.isFinalStop,
            arrivalTime: payload.arrivalTime,
            departureTime: payload.departureTime,
            uatTempC: payload.uatTempC,
            ambientTempC: payload.ambientTempC ?? null,
            totalUatVolumeSm3: calc.uatBatch.totalVolumeSm3,
            totalUatMassKg: calc.uatBatch.totalMassKg,
            totalBankVolumeSm3: calc.totalBankVolumeSm3,
            totalBankMassKg: calc.totalBankMassKg,
            massMeterKg: payload.massMeterKg ?? null,
            massMeterSm3: calc.massMeterSm3,
            administratorName: payload.administratorName ?? null,
            observations: payload.observations ?? null,
            cylinderReadings: {
              create: calc.uatBatch.items.map((item) => ({
                cylinderNumber: item.cylinderNumber,
                initialPressureBar: item.initialPressureBar,
                finalPressureBar: item.finalPressureBar,
                calculatedVolumeSm3: item.volumeSm3,
                calculatedMassKg: item.massKg,
              })),
            },
            bankReadings: {
              create: calc.bankResults.map((b) => ({
                bankId: b.bankId,
                bankLabel: b.bankLabel,
                initialPressureBar: b.initialPressureBar,
                finalPressureBar: b.finalPressureBar,
                calculatedVolumeSm3: b.calculatedVolumeSm3,
                calculatedMassKg: b.calculatedMassKg,
              })),
            },
          },
        });

        return tx.uatTrip.update({
          where: { id: tripId },
          data: {
            totalUnloadedUatSm3: { increment: calc.uatBatch.totalVolumeSm3 },
            totalUnloadedBanksSm3: { increment: calc.totalBankVolumeSm3 },
            ...(payload.isFinalStop ? { residualHeelSm3: calc.residualHeelSm3 } : {}),
            status: payload.isFinalStop ? 'CERRADO' : 'DESPACHADO',
            ...(payload.isFinalStop ? { closedAt: new Date() } : {}),
          },
          include: tripDetailInclude,
        });
      });

      const balance = tripService.computeTripBalance(updatedTrip);

      res.status(201).json({
        success: true,
        data: { ...updatedTrip, balance },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error registrando parada de descargue');
    }
  },

  async deleteTrip(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.uatTrip.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Viaje no encontrado', 404);

      await prisma.uatTrip.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando viaje');
    }
  },
};
