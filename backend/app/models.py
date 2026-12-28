from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from geoalchemy2 import Geometry
from .database import Base


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    uid = Column(String, unique=True, nullable=False)
    email = Column(String, nullable=False)
    display_name = Column(String)
    role = Column(String, default="citizen", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class StateDistrict(Base):
    __tablename__ = "states_districts"
    id = Column(Integer, primary_key=True)
    state = Column(String, nullable=False)
    state_code = Column(String, nullable=False)
    district = Column(String, nullable=False)
    is_pilot_region = Column(Boolean, default=False)
    nrsc_rank = Column(Integer)
    gsi_slide_count = Column(Integer, default=0)
    data_source = Column(String, nullable=False)


class HistoricalLandslide(Base):
    __tablename__ = "historical_landslides"
    id = Column(String, primary_key=True)
    slide_no = Column(String)
    location = Column(String, nullable=False)
    state = Column(String, nullable=False)
    district = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    geom = Column(Geometry("POINT", srid=4326))
    event_date = Column(String)
    year = Column(Integer)
    landslide_type = Column(String, nullable=False)
    material = Column(String, nullable=False)
    movement_type = Column(String, nullable=False)
    geology = Column(Text)
    triggering = Column(Text)
    data_source = Column(String, nullable=False)
    data_kind = Column(String, default="real_historical")


class RainfallObservation(Base):
    __tablename__ = "rainfall_observations"
    id = Column(Integer, primary_key=True)
    location_id = Column(String, nullable=False)
    obs_date = Column(String, nullable=False)
    source = Column(String, nullable=False)
    data_kind = Column(String, nullable=False)
    precip_mm = Column(Float)
    rain_1d_mm = Column(Float)
    rain_3d_mm = Column(Float)
    rain_7d_mm = Column(Float)
    intensity_mm_hr = Column(Float)
    soil_moisture_pct = Column(Float)
    temp_c = Column(Float)
    humidity_pct = Column(Float)


class TerrainProfile(Base):
    __tablename__ = "terrain_profiles"
    location_id = Column(String, primary_key=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    elevation_copernicus_m = Column(Float)
    elevation_srtm_m = Column(Float)
    slope_deg = Column(Float, nullable=False)
    aspect_deg = Column(Float, nullable=False)
    aspect_cardinal = Column(String, nullable=False)
    roughness_m = Column(Float, nullable=False)
    source = Column(String, nullable=False)


class SoilGeologyProfile(Base):
    __tablename__ = "soil_geology_profiles"
    id = Column(Integer, primary_key=True)
    state = Column(String, nullable=False)
    district = Column(String, nullable=False)
    sample_count = Column(Integer, default=0)
    dominant_geology = Column(Text)
    dominant_structure = Column(Text)
    dominant_geomorphology = Column(Text)
    dominant_hydrology = Column(Text)
    dominant_land_cover = Column(Text)
    dominant_trigger = Column(Text)
    soilgrids_status = Column(String)
    data_source = Column(String, nullable=False)


class InfrastructureAsset(Base):
    __tablename__ = "infrastructure_assets"
    id = Column(String, primary_key=True)
    osm_id = Column(String)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    state = Column(String, nullable=False)
    district = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    geom = Column(Geometry("POINT", srid=4326))
    nearest_landslide_km = Column(Float)
    nearby_landslides_10km = Column(Integer, default=0)
    exposure_class = Column(String)
    data_source = Column(String, nullable=False)


class SatelliteObservation(Base):
    __tablename__ = "satellite_observations"
    id = Column(String, primary_key=True)
    provider = Column(String, nullable=False)
    collection = Column(String, nullable=False)
    platform = Column(String)
    acquired_at = Column(String, nullable=False)
    cloud_cover_pct = Column(Float)
    mgrs_tile = Column(String)
    processing_level = Column(String)
    quality_note = Column(Text)


class MlModelRun(Base):
    __tablename__ = "ml_model_runs"
    id = Column(Integer, primary_key=True)
    model_name = Column(String, nullable=False)
    algorithm = Column(String, nullable=False)
    accuracy = Column(Float, nullable=False)
    precision_score = Column(Float, nullable=False)
    recall_score = Column(Float, nullable=False)
    f1_score = Column(Float, nullable=False)
    roc_auc = Column(Float, nullable=False)
    feature_importances = Column(JSONB)
    dataset_provenance = Column(Text)


class GpmImergGranule(Base):
    __tablename__ = "gpm_imerg_granules"
    id = Column(String, primary_key=True)
    dataset_id = Column(String, nullable=False)
    obs_date = Column(String, nullable=False)
    time_start = Column(String, nullable=False)
    updated_at_remote = Column(String)
    spatial_resolution = Column(String, nullable=False)
    run_type = Column(String, nullable=False)
    latency_note = Column(Text)
    access_url = Column(Text)
    requires_auth = Column(Boolean, default=True)
    data_source = Column(String, nullable=False)


class SatelliteAnalysisRecord(Base):
    __tablename__ = "satellite_analysis_records"
    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    state = Column(String, nullable=False)
    district = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    geom = Column(Geometry("POINT", srid=4326))
    radius_km = Column(Float, default=15.0)
    start_date = Column(String, nullable=False)
    end_date = Column(String, nullable=False)
    before_scene_id = Column(String)
    after_scene_id = Column(String)
    sar_scene_id = Column(String)
    gpm_granule_id = Column(String)
    rain_7d_mm = Column(Float)
    rain_30d_mm = Column(Float)
    slope_deg = Column(Float)
    elevation_m = Column(Float)
    nearby_gsi_count = Column(Integer, default=0)
    processing_status = Column(String, default="candidate_compiled")
    verification_status = Column(String, default="Unverified Candidate")
    analyst_notes = Column(Text)
    reviewer_notes = Column(Text)
    verified_by = Column(String)
    verified_at = Column(String)

