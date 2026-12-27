import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const STORAGE_MODULE_SEEDS = [
  // 1. Cascadas Estacionarias (Hebei Baigong CNG20-(125-167)-356A · ISO 9809-1:1999)
  {
    legacyName: 'Cascada Estacionaria 10x125L',
    name: 'CNG20-356A · 10x125L (Ø356×1650 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 10,
    cylinderCapacityLiters: 125.0,
    totalCapacityLiters: 1250.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 2150.0,
    maxPayloadKg: 281.0,
    grossWeightKg: 2431.0,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1650.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    legacyName: 'Cascada Estacionaria 10x150L',
    name: 'CNG20-356A · 10x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 10,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 1500.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 2450.0,
    maxPayloadKg: 337.5,
    grossWeightKg: 2787.5,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    legacyName: 'Cascada Estacionaria 12x150L',
    name: 'CNG20-356A · 12x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 12,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 1800.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 2940.0,
    maxPayloadKg: 405.0,
    grossWeightKg: 3345.0,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    name: 'CNG20-356A · 14x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 14,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 2100.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 3430.0,
    maxPayloadKg: 472.5,
    grossWeightKg: 3902.5,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    name: 'CNG20-356A · 15x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 15,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 2250.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 3675.0,
    maxPayloadKg: 506.25,
    grossWeightKg: 4181.25,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    legacyName: 'Cascada Estacionaria 16x125L',
    name: 'CNG20-356A · 16x125L (Ø356×1650 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 16,
    cylinderCapacityLiters: 125.0,
    totalCapacityLiters: 2000.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 3440.0,
    maxPayloadKg: 450.0,
    grossWeightKg: 3890.0,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1650.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    legacyName: 'Cascada Estacionaria 16x150L',
    name: 'CNG20-356A · 16x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 16,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 2400.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 3920.0,
    maxPayloadKg: 540.0,
    grossWeightKg: 4460.0,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    name: 'CNG20-356A · 18x150L (Ø356×1890 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 18,
    cylinderCapacityLiters: 150.0,
    totalCapacityLiters: 2700.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 4410.0,
    maxPayloadKg: 607.5,
    grossWeightKg: 5017.5,
    chassisType: 'Batería Estacionaria Vertical',
    tubeMaterial: '34CrMo4',
    tubeOuterDiameterMm: 356.0,
    tubeLengthMm: 1890.0,
    plugConfiguration: 'SINGLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 9809-1:1999',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },

  // 2. Cascadas Estacionarias Jumbo (LUXI · ISO 11120)
  {
    name: 'LUXI Cascade · 11x1227L (Ø559×6240 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 11,
    cylinderCapacityLiters: 1227.0,
    totalCapacityLiters: 13497.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 19113.0,
    maxPayloadKg: 3036.0,
    grossWeightKg: 22149.0,
    chassisType: 'Cascada Estacionaria (6940×2160×2650 mm)',
    tubeMaterial: '4130X',
    tubeOuterDiameterMm: 559.0,
    tubeLengthMm: 6240.0,
    plugConfiguration: 'DOUBLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 11120:2015',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },
  {
    name: 'LUXI LZ-12 · 12x1227L (Ø559×6240 mm)',
    type: 'ESTACIONARIA',
    cylinderCount: 12,
    cylinderCapacityLiters: 1227.0,
    totalCapacityLiters: 14724.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 273.0,
    minOperatingTempC: -40.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 20800.0,
    maxPayloadKg: 3312.0,
    grossWeightKg: 24112.0,
    chassisType: 'Cascada Estacionaria Jumbo (12 tubos)',
    tubeMaterial: '4130X',
    tubeOuterDiameterMm: 559.0,
    tubeLengthMm: 6240.0,
    plugConfiguration: 'DOUBLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 11120:2015',
    certificationAgency: 'Bureau Veritas (BV)',
    designLifeYears: 15,
  },

  // 3. Módulos de Transporte (Skids UAT 40 ft · LUXI ISO 11120)
  {
    legacyName: 'Tráiler Transporte 11 Tubos (25.52 m³)',
    name: 'GSJ11-2320-CNG-25 · 11x2320L (Ø559×10950 mm)',
    type: 'TRANSPORTE',
    cylinderCount: 11,
    cylinderCapacityLiters: 2320.0,
    totalCapacityLiters: 25520.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 375.0,
    minOperatingTempC: -50.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 28784.0,
    maxPayloadKg: 5742.0,
    grossWeightKg: 34526.0,
    chassisType: 'Skid 40 ft Triple Eje (12192×2438×1890 mm)',
    tubeMaterial: '4130X',
    tubeOuterDiameterMm: 559.0,
    tubeLengthMm: 10950.0,
    plugConfiguration: 'DOUBLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 11120:2015',
    certificationAgency: 'Bureau Veritas (BV), ISO',
    designLifeYears: 15,
  },
  {
    legacyName: 'Tráiler Transporte 11 Tubos (26.95 m³)',
    name: 'GSJ11-2450-CNG-25 · 11x2450L (Ø559×11580 mm)',
    type: 'TRANSPORTE',
    cylinderCount: 11,
    cylinderCapacityLiters: 2450.0,
    totalCapacityLiters: 26950.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 375.0,
    minOperatingTempC: -50.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 32200.0,
    maxPayloadKg: 6063.0,
    grossWeightKg: 38263.0,
    chassisType: 'Skid 40 ft Triple Eje (12192×2438×1890 mm)',
    tubeMaterial: '4130X',
    tubeOuterDiameterMm: 559.0,
    tubeLengthMm: 11580.0,
    plugConfiguration: 'DOUBLE_PLUG',
    valveManufacturer: 'DK-Lok',
    manufacturingStandard: 'ISO 11120:2015',
    certificationAgency: 'Bureau Veritas (BV), ISO',
    designLifeYears: 15,
  },
  {
    legacyName: 'Tráiler Transporte 12 Tubos (27.84 m³)',
    name: 'GSJ12-2320-CNG-25 · 12x2320L (Ø559×10975 mm)',
    type: 'TRANSPORTE',
    cylinderCount: 12,
    cylinderCapacityLiters: 2320.0,
    totalCapacityLiters: 27840.0,
    workingPressureBar: 250.0,
    testPressureBar: 375.0,
    safetyReliefPressureBar: 375.0,
    minOperatingTempC: -50.0,
    maxOperatingTempC: 60.0,
    tareWeightKg: 33020.0,
    maxPayloadKg: 6264.0,
    grossWeightKg: 39284.0,
    chassisType: 'Skid 40 ft Ultra-light Triple Eje (12192×2438×2000 mm)',
    tubeMaterial: '4130X',
    tubeOuterDiameterMm: 559.0,
    tubeLengthMm: 10975.0,
    plugConfiguration: 'DOUBLE_PLUG',
    valveManufacturer: 'Parker of USA',
    manufacturingStandard: 'ISO 11120:2015',
    certificationAgency: 'Bureau Veritas (BV), ISO, CE',
    designLifeYears: 15,
  },
];

async function main() {
  for (const item of STORAGE_MODULE_SEEDS) {
    const { legacyName, ...mod } = item;
    if (legacyName) {
      const legacy = await prisma.storageModule.findUnique({ where: { name: legacyName } });
      if (legacy) {
        await prisma.storageModule.update({ where: { id: legacy.id }, data: mod });
        continue;
      }
    }
    await prisma.storageModule.upsert({
      where: { name: mod.name },
      update: mod,
      create: mod,
    });
  }

  // Vincular tráileres existentes a su ficha técnica correspondiente por configuración (cilindros + capacidad)
  const transportMods = await prisma.storageModule.findMany({ where: { type: 'TRANSPORTE' } });
  const trailers = await prisma.trailerUnit.findMany();
  for (const t of trailers) {
    const match = transportMods.find(
      (m) =>
        m.cylinderCount === t.cylinderCount &&
        Math.abs(m.cylinderCapacityLiters - t.cylinderCapacityLiters) < 1
    );
    if (match && t.storageModuleId !== match.id) {
      await prisma.trailerUnit.update({
        where: { id: t.id },
        data: { storageModuleId: match.id },
      });
    }
  }

  // Vincular bancos estacionarios existentes por coincidencia exacta de cilindros y capacidad
  const stationaryMods = await prisma.storageModule.findMany({ where: { type: 'ESTACIONARIA' } });
  const banks = await prisma.stationStorageBank.findMany();
  for (const b of banks) {
    const match = stationaryMods.find(
      (m) =>
        m.cylinderCount === b.cylinderCount &&
        Math.abs(m.cylinderCapacityLiters - b.cylinderCapacityLiters) < 1
    );
    if (match && b.storageModuleId !== match.id) {
      await prisma.stationStorageBank.update({
        where: { id: b.id },
        data: { storageModuleId: match.id },
      });
    }
  }

  console.log('Módulos de almacenamiento actualizados y equipos vinculados a su ficha técnica.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
