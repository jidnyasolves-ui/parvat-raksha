# ParvatRaksha — Python FastAPI + PostGIS + ML Backend

This package implements the requested **Python / FastAPI / SQLAlchemy 2 / Pydantic v2 / Alembic / JWT** backend sharing the exact PostgreSQL + PostGIS schema populated by the live ParvatRaksha web app.

> **Runtime Note**: The hosted AI Studio container runs Node.js (`tsx server.ts`) on port 3000 with no Python `pip`, `fastapi`, `sklearn`, or `xgboost` preinstalled. Use this folder when deploying the Python FastAPI service locally, in Docker, or on Cloud Run alongside the same PostgreSQL/PostGIS database.

## 1. Install & Run Locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

export SQL_HOST="127.0.0.1"
export SQL_PORT="5432"
export SQL_DB_NAME="parvatraksha"
export SQL_USER="postgres"
export SQL_PASSWORD="<your-password>"
export JWT_SECRET_KEY="$(openssl rand -hex 32)"

# Start FastAPI
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

## 2. Run Real-Data ML Training (Scikit-learn & XGBoost)

```bash
python3 ml/train_models.py
```

## 3. Obtaining External API Credentials & Manual Datasets

- **IMD API (`IMD_API_KEY`)**: Register at https://api.imd.gov.in/public/api_reference.html or download gridded `.grd`/`.nc` rainfall files from https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html and parse with `imdlib`.
- **data.gov.in (`DATA_GOV_IN_API_KEY`)**: Generate a free API key at https://data.gov.in/catalog/rainfall.
- **NASA GPM IMERG & ASF Sentinel-1 SAR (`EARTHDATA_TOKEN`)**: Create a free NASA Earthdata account at https://urs.earthdata.nasa.gov/ and issue a bearer token for https://gpm.nasa.gov/data/imerg and https://asf.alaska.edu/.
- **CHIRPS 3**: Download GeoTIFF tiles manually from https://www.chc.ucsb.edu/data/chirps3.
- **GSI Bhusanket / Bhuvan**: Download CSV/Excel/Shapefile records from https://bhusanket.gsi.gov.in/ or https://bhuvan-app1.nrsc.gov.in/disaster/usrtasks/landslide/landslide.php, then upload them directly via **Historical Database → Admin CSV/Excel Import** in the ParvatRaksha UI (automatic duplicate detection enabled).
- **SoilGrids 2.0**: Query https://soilgrids.org/ or WCS GeoTIFF downloads when `rest.isric.org` is reachable from your network.
