import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const stations = [
    {
      name: 'EDS Sabanas',
      ceco: 'MADRE',
      city: 'Sincelejo / Sabanas',
      stationType: 'MADRE',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Cascada 1 (18 cil)', displayOrder: 1, cylinderCount: 18, cylinderCapacityLiters: 150, totalCapacityLiters: 2700 },
        { label: 'Cascada 2 (10 cil)', displayOrder: 2, cylinderCount: 10, cylinderCapacityLiters: 150, totalCapacityLiters: 1500 },
      ],
    },
    {
      name: 'EDS La Mota',
      ceco: '1423',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Módulo 1 (19 baterías)', displayOrder: 1, cylinderCount: 19, cylinderCapacityLiters: 710, totalCapacityLiters: 13490 },
        { label: 'Módulo 2 (20 baterías)', displayOrder: 2, cylinderCount: 20, cylinderCapacityLiters: 736, totalCapacityLiters: 14720 },
        { label: 'Batería Compresor', displayOrder: 3, cylinderCount: 1, cylinderCapacityLiters: 1500, totalCapacityLiters: 1500 },
      ],
    },
    {
      name: 'EDS La Circunvalar',
      ceco: '1415',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Cascada LUXI', displayOrder: 1, cylinderCount: 9, cylinderCapacityLiters: 1500, totalCapacityLiters: 13500 },
        { label: 'Baterías Almacenamiento', displayOrder: 2, cylinderCount: 14, cylinderCapacityLiters: 150, totalCapacityLiters: 2100 },
      ],
    },
    {
      name: 'EDS Río Sinú',
      ceco: '1421',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Almacenaje 1', displayOrder: 1, cylinderCount: 10, cylinderCapacityLiters: 1450, totalCapacityLiters: 14500 },
        { label: 'Almacenaje 2', displayOrder: 2, cylinderCount: 10, cylinderCapacityLiters: 1450, totalCapacityLiters: 14500 },
      ],
    },
    {
      name: 'EDS Nuestro Montería',
      ceco: '1421',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Almacenaje 1', displayOrder: 1, cylinderCount: 10, cylinderCapacityLiters: 1450, totalCapacityLiters: 14500 },
      ],
    },
    {
      name: 'EDS Universidad',
      ceco: '1421',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Almacenaje 1', displayOrder: 1, cylinderCount: 10, cylinderCapacityLiters: 1450, totalCapacityLiters: 14500 },
      ],
    },
    {
      name: 'EDS Santa Cruz',
      ceco: '1423',
      city: 'Montería',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Almacenamiento GNC', displayOrder: 1, cylinderCount: 15, cylinderCapacityLiters: 150, totalCapacityLiters: 2250 },
      ],
    },
    {
      name: 'EDS San Rafael',
      ceco: '1423',
      city: 'Sahagún',
      stationType: 'HIJA',
      atmosphericPressureBar: 1.01325,
      defaultTempC: 30.0,
      dispenserDensity: 0.703,
      tolerancePercent: 2.0,
      banks: [
        { label: 'Almacenamiento GNC', displayOrder: 1, cylinderCount: 14, cylinderCapacityLiters: 150, totalCapacityLiters: 2100 },
      ],
    },
  ];

  for (const s of stations) {
    const { banks, ...stationData } = s;
    const saved = await prisma.station.upsert({
      where: { name: s.name },
      update: stationData,
      create: stationData,
    });

    const existingBanks = await prisma.stationStorageBank.findMany({
      where: { stationId: saved.id },
    });

    if (existingBanks.length === 0) {
      await prisma.stationStorageBank.createMany({
        data: banks.map((b) => ({
          ...b,
          stationId: saved.id,
        })),
      });
    }
  }

  const trailers = [
    { plate: 'S-04981', code: 'UAT-04981', cylinderCount: 12, cylinderCapacityLiters: 2320, totalCapacityLiters: 27840, defaultValveGroups: 4 },
    { plate: 'S52036', code: 'UAT-52036', cylinderCount: 12, cylinderCapacityLiters: 2320, totalCapacityLiters: 27840, defaultValveGroups: 4 },
    { plate: 'S52035', code: 'UAT-52035', cylinderCount: 12, cylinderCapacityLiters: 2320, totalCapacityLiters: 27840, defaultValveGroups: 4 },
    { plate: 'S02975', code: 'UAT-02975', cylinderCount: 11, cylinderCapacityLiters: 2450, totalCapacityLiters: 26950, defaultValveGroups: 4 },
    { plate: 'S48732', code: 'UAT-48732', cylinderCount: 11, cylinderCapacityLiters: 2450, totalCapacityLiters: 26950, defaultValveGroups: 4 },
    { plate: 'S80896', code: 'UAT-80896', cylinderCount: 11, cylinderCapacityLiters: 2320, totalCapacityLiters: 25520, defaultValveGroups: 4 },
    { plate: 'S80897', code: 'UAT-80897', cylinderCount: 11, cylinderCapacityLiters: 2320, totalCapacityLiters: 25520, defaultValveGroups: 4 },
    { plate: 'S80898', code: 'UAT-80898', cylinderCount: 11, cylinderCapacityLiters: 2320, totalCapacityLiters: 25520, defaultValveGroups: 4 },
  ];

  for (const t of trailers) {
    await prisma.trailerUnit.upsert({
      where: { plate: t.plate },
      update: t,
      create: t,
    });
  }

  console.log('Seed del piloto Montería (estaciones, bancos ordenados y flota UAT) completado en BD dev.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
