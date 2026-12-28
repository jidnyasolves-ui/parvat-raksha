from typing import Optional
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from .auth import require_admin
from .database import get_db
from .satellite import router as satellite_router
from .models import (
    HistoricalLandslide,
    InfrastructureAsset,
    MlModelRun,
    RainfallObservation,
    SatelliteObservation,
    SoilGeologyProfile,
    StateDistrict,
    TerrainProfile,
)

app = FastAPI(
    title="ParvatRaksha API",
    description="Real-data Landslide Early Warning & Risk Monitoring API (PostgreSQL + PostGIS)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(satellite_router)


class HealthOut(BaseModel):
    status: str
    service: str


@app.get("/api/health", response_model=HealthOut)
def health():
    return {"status": "ok", "service": "ParvatRaksha FastAPI"}


@app.get("/api/landslides")
def list_landslides(
    state: Optional[str] = None,
    year: Optional[int] = None,
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(HistoricalLandslide)
    if state and state != "ALL":
        q = q.filter(HistoricalLandslide.state == state)
    if year:
        q = q.filter(HistoricalLandslide.year == year)
    total = q.count()
    rows = q.offset(offset).limit(limit).all()
    return {
        "total": total,
        "rows": [
            {
                "id": r.id,
                "slide_no": r.slide_no,
                "location": r.location,
                "state": r.state,
                "district": r.district,
                "lat": r.lat,
                "lng": r.lng,
                "event_date": r.event_date,
                "year": r.year,
                "landslide_type": r.landslide_type,
                "material": r.material,
                "geology": r.geology,
                "data_source": r.data_source,
            }
            for r in rows
        ],
    }


@app.get("/api/landslides/nearby")
def nearby_landslides(
    lat: float,
    lng: float,
    radius_km: float = Query(default=25.0, ge=1.0, le=150.0),
    db: Session = Depends(get_db),
):
    sql = text(
        """
        SELECT id, slide_no, location, state, district, lat, lng, year, landslide_type,
               ROUND((ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km
        FROM historical_landslides
        WHERE geom IS NOT NULL
          AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius_m)
        ORDER BY distance_km ASC
        LIMIT 100
        """
    )
    rows = db.execute(sql, {"lat": lat, "lng": lng, "radius_m": radius_km * 1000.0}).mappings().all()
    return {"engine": "PostGIS ST_DWithin", "radius_km": radius_km, "rows": [dict(r) for r in rows]}


@app.get("/api/states-districts")
def list_states_districts(state: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(StateDistrict)
    if state and state != "ALL":
        q = q.filter(StateDistrict.state == state)
    return {"districts": [r.__dict__ for r in q.all() if r.__dict__.pop("_sa_instance_state", None) is not None or True]}


@app.get("/api/soil-geology")
def list_soil_geology(state: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(SoilGeologyProfile)
    if state and state != "ALL":
        q = q.filter(SoilGeologyProfile.state == state)
    rows = q.order_by(SoilGeologyProfile.sample_count.desc()).all()
    out = []
    for r in rows:
        d = {k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"}
        out.append(d)
    return {"profiles": out}


@app.get("/api/infrastructure")
def list_infrastructure(state: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(InfrastructureAsset)
    if state and state != "ALL":
        q = q.filter(InfrastructureAsset.state == state)
    rows = q.order_by(InfrastructureAsset.nearest_landslide_km.asc()).all()
    return {
        "assets": [{k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"} for r in rows],
        "exposure_note": "Potential exposure only — not confirmed damage.",
    }


@app.get("/api/satellite-observations")
def list_satellite(db: Session = Depends(get_db)):
    rows = db.query(SatelliteObservation).order_by(SatelliteObservation.acquired_at.desc()).all()
    return {"observations": [{k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"} for r in rows]}


@app.get("/api/terrain")
def list_terrain(db: Session = Depends(get_db)):
    rows = db.query(TerrainProfile).order_by(TerrainProfile.slope_deg.desc()).all()
    return {"profiles": [{k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"} for r in rows]}


@app.get("/api/rainfall")
def list_rainfall(location_id: Optional[str] = None, limit: int = Query(default=200, le=2000), db: Session = Depends(get_db)):
    q = db.query(RainfallObservation)
    if location_id:
        q = q.filter(RainfallObservation.location_id == location_id)
    rows = q.order_by(RainfallObservation.obs_date.desc()).limit(limit).all()
    return {"observations": [{k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"} for r in rows]}


@app.get("/api/ml-metrics")
def get_ml_metrics(db: Session = Depends(get_db)):
    rows = db.query(MlModelRun).order_by(MlModelRun.id.desc()).limit(10).all()
    return {"runs": [{k: v for k, v in r.__dict__.items() if k != "_sa_instance_state"} for r in rows]}


@app.post("/api/admin/check")
def admin_check(admin_user: dict = Depends(require_admin)):
    return {"ok": True, "admin": admin_user.get("sub")}
