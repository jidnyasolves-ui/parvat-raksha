import 'dotenv/config';
import {
  registerPendingExternalConnectors,
  seedMonitoredLocationsIfNeeded,
  seedOperationalTablesIfNeeded,
  syncGsiLandslides,
  syncNasaPowerHistorical,
  syncNrscDistrictExposure,
  syncRealtimeRainfall,
  syncTerrainData,
} from './dataPipeline.ts';
import { trainAndEvaluateRealModels } from './mlEngine.ts';
import { pool } from '../src/db/index.ts';

async function main() {
  console.log('=== ParvatRaksha Real-World Data Ingestion Started ===');

  console.log('1. Seeding monitored stations & operational tables...');
  await seedMonitoredLocationsIfNeeded();
  await seedOperationalTablesIfNeeded();
  await registerPendingExternalConnectors();

  console.log('2. Importing REAL GSI Landslide Inventory (Sikkim full + NE states)...');
  const gsi = await syncGsiLandslides(200);
  console.log('   GSI Result:', gsi);

  console.log('3. Importing REAL NRSC/ISRO Landslide Atlas of India (2023, Table 3)...');
  const nrsc = await syncNrscDistrictExposure();
  console.log('   NRSC Result:', nrsc);

  console.log('4. Fetching REAL Copernicus DEM + NASA SRTM terrain (elevation, slope, aspect)...');
  const terrain = await syncTerrainData();
  console.log('   Terrain Result:', terrain);

  console.log('5. Fetching REAL-TIME rainfall (Open-Meteo Operational API)...');
  const rtRain = await syncRealtimeRainfall();
  console.log('   Real-Time Rainfall Result:', rtRain);

  console.log('6. Fetching REAL historical rainfall (NASA POWER 365-day daily archive)...');
  const nasaRain = await syncNasaPowerHistorical();
  console.log('   NASA POWER Result:', nasaRain);

  console.log('7. Training & evaluating ML models on REAL PostGIS datasets...');
  const ml = await trainAndEvaluateRealModels();
  console.log('   ML Evaluation Result:', ml);

  console.log('=== Ingestion Complete ===');
  await pool.end();
}

main().catch((err) => {
  console.error('Fatal ingestion error:', err);
  process.exit(1);
});
