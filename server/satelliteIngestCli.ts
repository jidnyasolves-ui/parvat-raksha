import 'dotenv/config';
import { pool } from '../src/db/index.ts';
import { syncAllSatelliteCatalogs } from './satelliteService.ts';

async function main() {
  console.log('Syncing real Sentinel-1 GRD, Sentinel-2 L2A, and NASA GPM IMERG V07C catalogs for Sikkim...');
  const res = await syncAllSatelliteCatalogs('Sikkim');
  console.log(JSON.stringify(res, null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error('Satellite ingestion failed:', err);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
