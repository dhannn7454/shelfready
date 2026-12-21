"""
ShelfReady AI Service — FastAPI.

Menjalankan (dari root proyek):
    npm run ai:dev
atau:
    python -m uvicorn app:app --app-dir ai-service --host 127.0.0.1 --port 8000

Endpoint:
    GET  /health       — status layanan & model
    GET  /model-info   — metrik model terlatih
    POST /predict      — prediksi permintaan 7 hari + rekomendasi jumlah order (batch)
"""

from __future__ import annotations

import json
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from features import (
    FEATURES,
    add_days,
    build_reason,
    confidence_from_wape,
    feature_vector_from_history,
    recommend_order,
)

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "model.joblib"
METRICS_PATH = BASE_DIR / "artifacts" / "metrics.json"

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Muat model saat startup agar permintaan /predict pertama tidak menanggung cold-start."""
    try:
        artifact = load_artifact()
        if artifact is not None:
            print(f"[startup] Model dimuat: {artifact.get('model_version')} ({artifact.get('model_type')})")
        else:
            print("[startup] Model belum tersedia. Jalankan `npm run ai:train`.")
    except Exception as exc:  # noqa: BLE001
        print(f"[startup] Gagal memuat model: {exc}")
    yield


app = FastAPI(
    title="ShelfReady AI Service",
    description="Layanan prediksi permintaan 7 hari & rekomendasi jumlah order untuk retailer Coca-Cola (data simulasi, proyek akademik).",
    version="1.0.0",
    lifespan=lifespan,
)

_origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────────────────────────────────────
# Skema request / response
# ─────────────────────────────────────────────────────────────────────────────
class HistoryPoint(BaseModel):
    date: str = Field(..., description="Tanggal penjualan (YYYY-MM-DD)")
    qty_sold: float = Field(..., ge=0, description="Unit terjual pada tanggal tersebut")
    promo_flag: bool = Field(False, description="Apakah tanggal tersebut periode promosi")


class PredictItem(BaseModel):
    retailer_id: str
    product_id: str
    retailer_type: Literal["warung", "minimarket", "restoran"]
    category: Literal["cola", "sprite", "fanta", "water"]
    units_per_case: int = Field(..., gt=0, le=240)
    current_stock: float = Field(..., ge=0)
    as_of_date: Optional[str] = Field(None, description="Tanggal dasar prediksi (YYYY-MM-DD). Default: tanggal terakhir histori.")
    product_name: Optional[str] = None
    history: list[HistoryPoint] = Field(default_factory=list, description="Histori penjualan harian (minimal 28 hari disarankan)")


class PredictRequest(BaseModel):
    items: list[PredictItem] = Field(..., min_length=1, max_length=50)


class PredictItemResponse(BaseModel):
    retailer_id: str
    product_id: str
    as_of_date: str
    predicted_demand_7d: float
    safety_stock: float
    recommended_qty: int
    cases: int
    units_per_case: int
    confidence: float
    confidence_label: str
    reason: str
    source: str = "model"
    model_version: str


class PredictResponse(BaseModel):
    model_version: str
    source: str = "model"
    generated_at: str
    latency_ms: float
    items: list[PredictItemResponse]


# ─────────────────────────────────────────────────────────────────────────────
# Pemuatan model (auto-reload bila file model berubah)
# ─────────────────────────────────────────────────────────────────────────────
_cache: dict[str, object] = {"artifact": None, "mtime": None}


def load_artifact():
    if not MODEL_PATH.exists():
        return None
    mtime = MODEL_PATH.stat().st_mtime
    if _cache["artifact"] is None or _cache["mtime"] != mtime:
        _cache["artifact"] = joblib.load(MODEL_PATH)
        _cache["mtime"] = mtime
    return _cache["artifact"]


def read_metrics() -> Optional[dict]:
    if not METRICS_PATH.exists():
        return None
    try:
        return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


# ─────────────────────────────────────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────────────────────────────────────
@app.get("/")
def root() -> dict:
    return {
        "service": "ShelfReady AI Service",
        "docs": "/docs",
        "endpoints": ["/health", "/model-info", "/predict"],
    }


@app.get("/health")
def health() -> dict:
    artifact = load_artifact()
    if artifact is None:
        return {
            "status": "degraded",
            "model_loaded": False,
            "message": "Model belum dilatih. Jalankan `npm run ai:train`.",
        }
    metrics = read_metrics() or {}
    return {
        "status": "ok",
        "model_loaded": True,
        "model_version": artifact.get("model_version"),
        "model_type": artifact.get("model_type"),
        "trained_at": artifact.get("trained_at"),
        "mape": artifact.get("mape"),
        "baseline_mape": artifact.get("baseline_mape"),
        "target_achieved": artifact.get("target_achieved"),
        "target_improvement_pct": metrics.get("metrics", {}).get("target_improvement_pct", 20.0),
    }


@app.get("/model-info")
def model_info() -> dict:
    artifact = load_artifact()
    if artifact is None:
        raise HTTPException(status_code=503, detail="Model belum dilatih. Jalankan `npm run ai:train`.")
    metrics = read_metrics() or {}
    return {
        "model_version": artifact.get("model_version"),
        "model_type": artifact.get("model_type"),
        "trained_at": artifact.get("trained_at"),
        "wape": artifact.get("wape"),
        "mape": artifact.get("mape"),
        "baseline_mape": artifact.get("baseline_mape"),
        "target_achieved": artifact.get("target_achieved"),
        "metrics": metrics,
    }


def _safe_as_of(item: PredictItem) -> str:
    if item.as_of_date:
        return item.as_of_date
    if item.history:
        return max(h.date for h in item.history)
    return datetime.now(timezone.utc).date().isoformat()


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest) -> PredictResponse:
    started = time.perf_counter()
    artifact = load_artifact()
    if artifact is None:
        raise HTTPException(
            status_code=503,
            detail="Model belum tersedia. Jalankan pelatihan `npm run ai:train` terlebih dahulu.",
        )

    model = artifact["model"]
    feature_names: list[str] = artifact.get("feature_names", FEATURES)
    model_version: str = str(artifact.get("model_version", "unknown"))
    test_wape: float = float(artifact.get("wape", 0.2))

    vectors: list[list[float]] = []
    contexts: list[dict] = []
    for item in payload.items:
        as_of = _safe_as_of(item)
        # Pastikan format tanggal valid
        try:
            add_days(as_of, 0)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=422, detail=f"as_of_date tidak valid untuk {item.retailer_id}/{item.product_id}: {as_of}") from exc

        hist = [{"date": h.date, "qty_sold": h.qty_sold, "promo_flag": h.promo_flag} for h in item.history]
        feats, diags = feature_vector_from_history(
            hist,
            as_of_date=as_of,
            current_stock=float(item.current_stock),
            units_per_case=int(item.units_per_case),
            retailer_type=item.retailer_type,
            category=item.category,
        )
        vectors.append([feats[name] for name in feature_names])
        contexts.append(
            {
                "item": item,
                "as_of": as_of,
                "diags": diags,
                "has_history": len(item.history) > 0,
            }
        )

    X = np.asarray(vectors, dtype=float)
    try:
        preds = np.clip(model.predict(X), 0.0, None)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Gagal menjalankan prediksi model: {exc}") from exc

    results: list[PredictItemResponse] = []
    for i, ctx in enumerate(contexts):
        item: PredictItem = ctx["item"]
        diags = ctx["diags"]
        as_of = ctx["as_of"]
        if not ctx.get("has_history", True):
            # Toko/produk baru tanpa histori: jangan memaksa model menebak dari data kosong.
            prediction = recommend_order(0.0, float(item.current_stock), int(item.units_per_case))
            results.append(
                PredictItemResponse(
                    retailer_id=item.retailer_id,
                    product_id=item.product_id,
                    as_of_date=as_of,
                    predicted_demand_7d=0.0,
                    safety_stock=0.0,
                    recommended_qty=prediction["recommended_qty"],
                    cases=prediction["cases"],
                    units_per_case=int(item.units_per_case),
                    confidence=0.35,
                    confidence_label="Rendah",
                    reason=(
                        f"Belum ada histori penjualan untuk {item.product_name or 'produk ini'}. "
                        "Catat penjualan dan stok harian terlebih dahulu agar AI dapat menghitung rekomendasi."
                    ),
                    source="model",
                    model_version=model_version,
                )
            )
            continue
        prediction = recommend_order(float(preds[i]), float(item.current_stock), int(item.units_per_case))
        confidence, label = confidence_from_wape(
            test_wape,
            history_days=float(diags["history_days"]),
            cv_28=float(diags["cv_28"]),
            source="model",
        )
        reason = build_reason(
            prediction=prediction,
            diagnostics=diags,
            units_per_case=int(item.units_per_case),
            as_of_date=as_of,
            product_name=item.product_name,
        )
        results.append(
            PredictItemResponse(
                retailer_id=item.retailer_id,
                product_id=item.product_id,
                as_of_date=as_of,
                predicted_demand_7d=prediction["predicted_demand_7d"],
                safety_stock=prediction["safety_stock"],
                recommended_qty=prediction["recommended_qty"],
                cases=prediction["cases"],
                units_per_case=int(item.units_per_case),
                confidence=confidence,
                confidence_label=label,
                reason=reason,
                source="model",
                model_version=model_version,
            )
        )

    latency_ms = round((time.perf_counter() - started) * 1000, 2)
    return PredictResponse(
        model_version=model_version,
        source="model",
        generated_at=datetime.now(timezone.utc).isoformat(),
        latency_ms=latency_ms,
        items=results,
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="127.0.0.1", port=int(os.environ.get("PORT", "8000")), reload=False)
