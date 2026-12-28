import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'];
const sqlDbName = process.env['SQL_DB_NAME'];
const user = process.env['SQL_ADMIN_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'];

if (!sqlHost) throw new Error('SQL_HOST must be set in environment variables.');
if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
if (!user) throw new Error('SQL_ADMIN_USER must be set in environment variables.');
if (!password) throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  tablesFilter: [
    'users',
    'auth_sessions',
    'monitored_locations',
    'historical_landslides',
    'nrsc_district_exposure',
    'rainfall_observations',
    'terrain_profiles',
    'ml_model_runs',
    'data_sync_logs',
    'alerts',
    'community_reports',
    'prediction_history',
    'activity_log',
    'states_districts',
    'soil_geology_profiles',
    'infrastructure_assets',
    'satellite_observations',
    'gpm_imerg_granules',
    'satellite_analysis_records',
  ],
  dbCredentials: {
    host: sqlHost,
    user,
    password,
    database: sqlDbName,
    ssl: false,
  },
  verbose: true,
});
