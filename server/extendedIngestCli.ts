import 'dotenv/config';
import {
  syncGeologyProfilesFromGsi,
  syncOfficialSourceRegistry,
  syncOsmInfrastructure,
  syncSentinel2Catalog,
  syncStatesDistricts,
} from './extendedDataPipeline.ts';
import { pool } from '../src/db/index.ts';

async function main() {
  console.log('1) Syncing states & districts...');
  console.log(await syncStatesDistricts());

  console.log('2) Aggregating real GSI geology, geomorphology & LULC profiles...');
  console.log(await syncGeologyProfilesFromGsi());

  console.log('3) Querying real Sentinel-2 L2A satellite catalog (Earth-Search STAC)...');
  console.log(await syncSentinel2Catalog());

  console.log('4) Querying real OpenStreetMap Sikkim infrastructure (rate-limited 1 req/s)...');
  console.log(await syncOsmInfrastructure());

  console.log('5) Registering official portal/credential sources...');
  await syncOfficialSourceRegistry();

  console.log('Extended ingestion complete!');
  await pool.end();
}

main().catch((err) => {
  console.error('Extended ingestion failed:', err);
  process.exit(1);
});
