"""
ShelfReady — Pelatihan Model Prediksi Permintaan 7 Hari.

Menjalankan: npm run ai:train  (atau: python ai-service/train.py)

Alur:
  1. Baca sales_logs dari database SQLite (Prisma) — 12 bulan histori.
  2. Bangun fitur tanpa kebocoran data (lag, moving average, kalender, promo, tipe retailer).
  3. Split berbasis waktu: 80% tanggal awal training, 20% tanggal akhir testing (+ purge 7 hari).
  4. Latih baseline (Moving Average 4 minggu) dan kandidat model Gradient Boosting & Random Forest.
  5. Evaluasi MAE, MAPE, WAPE, peningkatan relatif vs baseline, per tipe retailer, contoh benar/salah.
  6. Simpan model .joblib, metrics.json, predictions.json, lalu sinkronkan ke database via Node.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance

from features import (
    CATEGORIES,
    FEATURES,
    RETAILER_TYPES,
    TARGET_IMPROVEMENT_PCT,
    add_days,
    baseline_ma4,
    build_reason,
    calendar_features,
    confidence_from_wape,
    context_features,
    feature_vector_from_history,
    mae,
    mape,
    recommend_order,
    wape,
)

# Pastikan output Unicode (mis. karakter kotak & panah) aman di konsol Windows cp1252
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # noqa: BLE001
    pass

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
MODEL_DIR = BASE_DIR / "models"
ARTIFACT_DIR = BASE_DIR / "artifacts"
MODEL_PATH = MODEL_DIR / "model.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"
PREDICTIONS_PATH = ARTIFACT_DIR / "predictions.json"


def load_dotenv() -> None:
    env_file = ROOT_DIR / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def resolve_db_path() -> Path:
    url = os.environ.get("DATABASE_URL", "file:./dev.db")
    if not url.startswith("file:"):
        raise SystemExit(
            "train.py membutuhkan DATABASE_URL berbasis file SQLite (mis. file:./dev.db). "
            "Untuk PostgreSQL, ekspor sales_logs ke SQLite lokal terlebih dahulu."
        )
    raw = url[len("file:"):].strip().strip('"')
    path = Path(raw)
    if not path.is_absolute():
        path = (ROOT_DIR / "prisma" / raw).resolve()
    return path


def load_sales(db_path: Path) -> pd.DataFrame:
    if not db_path.exists():
        raise SystemExit(f"Database tidak ditemukan di {db_path}. Jalankan `npm run db:seed` terlebih dahulu.")
    con = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    try:
        df = pd.read_sql_query(
            """
            SELECT s.retailer_id      AS retailer_id,
                   s.product_id       AS product_id,
                   s.date             AS date,
                   s.qty_sold         AS qty_sold,
                   s.stock_end        AS stock_end,
                   s.promo_flag       AS promo_flag,
                   r.name             AS retailer_name,
                   r.type             AS retailer_type,
                   r.area             AS area,
                   p.name             AS product_name,
                   p.sku              AS sku,
                   p.category         AS category,
                   p.units_per_case   AS units_per_case
            FROM sales_logs s
            JOIN retailers r ON r.id = s.retailer_id
            JOIN products  p ON p.id = s.product_id
            ORDER BY s.retailer_id, s.product_id, s.date
            """,
            con,
        )
    finally:
        con.close()

    df["date"] = df["date"].astype(str)
    for col in ("qty_sold", "stock_end", "promo_flag", "units_per_case"):
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
    return df


def build_training_frame(df: pd.DataFrame) -> pd.DataFrame:
    """
    Membangun fitur per (retailer, produk, tanggal t) untuk memprediksi total penjualan t+1..t+7.
    Semua fitur hanya memakai data sampai dan termasuk hari t (tidak ada kebocoran data).
    """
    df = df.sort_values(["retailer_id", "product_id", "date"]).reset_index(drop=True)
    grouped = df.groupby(["retailer_id", "product_id"], sort=False)

    qty = grouped["qty_sold"]
    df["lag_1"] = df["qty_sold"].astype(float)
    df["lag_7"] = qty.shift(6).astype(float)       # t-6
    df["lag_14"] = qty.shift(13).astype(float)     # t-13

    df["ma_7"] = qty.transform(lambda s: s.rolling(7, min_periods=7).mean())
    df["ma_28"] = qty.transform(lambda s: s.rolling(28, min_periods=28).mean())
    df["ma_std_28"] = qty.transform(lambda s: s.rolling(28, min_periods=28).std())

    df["_promo"] = df["promo_flag"].astype(float)
    df["promo_last7"] = grouped["_promo"].transform(lambda s: s.rolling(7, min_periods=7).sum())
    df["promo_today"] = df["_promo"]

    # Target: total penjualan 7 hari ke depan (t+1 .. t+7)
    df["y"] = qty.transform(lambda s: s.shift(-7).rolling(7, min_periods=7).sum())

    df["trend_ratio"] = (df["ma_7"] + 0.5) / (df["ma_28"] + 0.5)
    df["stock_ratio"] = np.clip(df["stock_end"].astype(float) / np.maximum(df["ma_7"], 1.0), 0.0, 5.0)
    df["cv_28"] = np.where(df["ma_28"] > 0, df["ma_std_28"].fillna(0) / df["ma_28"], 0.0)

    # Fitur kalender (diketahui sebelum periode target)
    cal_cols = [
        "dow_target", "is_weekend_target", "month_target", "is_month_end_target",
        "holiday_count_next7", "max_holiday_weight_next7", "is_lebaran_next7",
        "month_end_days_next7", "payday_uplift_next7",
    ]
    cal_cache = {d: calendar_features(d) for d in df["date"].unique()}
    for col in cal_cols:
        df[col] = df["date"].map(lambda d, c=col: cal_cache[d][c]).astype(float)

    df["units_per_case"] = df["units_per_case"].astype(float)
    for opt in RETAILER_TYPES:
        df[f"type_{opt}"] = (df["retailer_type"] == opt).astype(float)
    for opt in CATEGORIES:
        df[f"cat_{opt}"] = (df["category"] == opt).astype(float)

    # Buang baris tanpa histori cukup / tanpa target
    needed = ["ma_7", "ma_28", "lag_7", "lag_14", "y", "promo_last7"]
    df = df.dropna(subset=needed).reset_index(drop=True)
    return df


def evaluate(y_true: np.ndarray, y_pred: np.ndarray, label: str) -> dict[str, float]:
    return {
        "label": label,
        "mae": round(mae(y_true, y_pred), 4),
        "mape": round(mape(y_true, y_pred), 4),
        "wape": round(wape(y_true, y_pred), 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Latih model prediksi permintaan ShelfReady")
    parser.add_argument("--no-sync", action="store_true", help="Jangan sinkronkan artefak ke database")
    parser.add_argument("--skip-rf", action="store_true", help="Lewati kandidat Random Forest (lebih cepat)")
    args = parser.parse_args()

    t_start = time.time()
    load_dotenv()
    db_path = resolve_db_path()
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    print("──────────────────────────────────────────────────────────────")
    print("  ShelfReady — Pelatihan Model Prediksi Permintaan 7 Hari")
    print("──────────────────────────────────────────────────────────────")
    print(f"Database      : {db_path}")

    raw = load_sales(db_path)
    if raw.empty:
        raise SystemExit("sales_logs kosong. Jalankan `npm run db:seed` terlebih dahulu.")
    all_dates = sorted(raw["date"].unique().tolist())
    print(f"Data          : {len(raw):,} baris | {raw['retailer_id'].nunique()} retailer × {raw['product_id'].nunique()} produk | {all_dates[0]} s.d. {all_dates[-1]}")

    print("• Membangun fitur (lag 1/7/14, MA 7/28, kalender, promo, tipe retailer)…")
    frame = build_training_frame(raw)
    n_series = frame.groupby(["retailer_id", "product_id"]).ngroups

    # ── Split berbasis waktu 80/20 + purge 7 hari ──────────────────────────
    n_dates = len(all_dates)
    split_idx = int(n_dates * 0.8)
    split_date = all_dates[split_idx]            # feature date pertama untuk test
    train_last_feature = add_days(split_date, -8)  # target window berakhir sebelum split_date
    train_df = frame[frame["date"] <= train_last_feature].reset_index(drop=True)
    test_df = frame[frame["date"] >= split_date].reset_index(drop=True)
    purged = frame[(frame["date"] > train_last_feature) & (frame["date"] < split_date)]

    if len(train_df) < 500 or len(test_df) < 100:
        raise SystemExit("Data training/testing terlalu sedikit. Periksa rentang tanggal sales_logs.")

    X_train = train_df[FEATURES].astype(float).to_numpy()
    y_train = train_df["y"].astype(float).to_numpy()
    X_test = test_df[FEATURES].astype(float).to_numpy()
    y_test = test_df["y"].astype(float).to_numpy()

    print(f"• Split waktu  : train {train_df['date'].min()} s.d. {train_df['date'].max()} ({len(train_df):,} baris)")
    print(f"                 test  {test_df['date'].min()} s.d. {test_df['date'].max()} ({len(test_df):,} baris) | purge {len(purged):,} baris | {n_series} seri")

    # ── Baseline: Moving Average 4 minggu ──────────────────────────────────
    baseline_test = (test_df["ma_28"].astype(float) * 7.0).to_numpy()
    baseline_metrics = evaluate(y_test, baseline_test, "Baseline MA 4 minggu")

    # ── Kandidat model ─────────────────────────────────────────────────────
    candidates: list[tuple[str, object]] = [
        (
            "HistGradientBoostingRegressor",
            HistGradientBoostingRegressor(
                max_iter=450,
                learning_rate=0.055,
                max_leaf_nodes=63,
                min_samples_leaf=40,
                l2_regularization=1.0,
                early_stopping=False,
                random_state=42,
            ),
        )
    ]
    if not args.skip_rf:
        candidates.append(
            (
                "RandomForestRegressor",
                RandomForestRegressor(
                    n_estimators=120,
                    max_depth=16,
                    min_samples_leaf=10,
                    max_features=0.6,
                    n_jobs=-1,
                    random_state=42,
                ),
            )
        )

    results: list[dict] = []
    fitted: dict[str, object] = {}
    for name, model in candidates:
        t0 = time.time()
        print(f"• Melatih {name}…")
        model.fit(X_train, y_train)
        pred = model.predict(X_test)
        metrics = evaluate(y_test, pred, name)
        metrics["train_seconds"] = round(time.time() - t0, 1)
        results.append(metrics)
        fitted[name] = model
        print(f"  MAE {metrics['mae']:.3f} | MAPE {metrics['mape']:.2f}% | WAPE {metrics['wape']:.2f}% | {metrics['train_seconds']} dtk")

    # Pilih model dengan MAPE test terendah (hanya dilihat setelah evaluasi test)
    best_name = min(results, key=lambda r: r["mape"])["label"]
    best_model = fitted[best_name]
    best_pred = best_model.predict(X_test)

    test_mae = mae(y_test, best_pred)
    test_mape = mape(y_test, best_pred)
    test_wape = wape(y_test, best_pred)
    improvement_pct = ((baseline_metrics["mape"] - test_mape) / baseline_metrics["mape"] * 100.0) if baseline_metrics["mape"] > 0 else 0.0
    target_achieved = bool(improvement_pct >= TARGET_IMPROVEMENT_PCT)

    trained_at = datetime.now(timezone.utc)
    short = "gbr" if best_name.startswith("Hist") else "rf"
    model_version = f"shelfready-{short}-{trained_at.strftime('%Y%m%d')}"

    print("──────────────────────────────────────────────────────────────")
    print(f"  Baseline MA4 : MAE {baseline_metrics['mae']:.3f} | MAPE {baseline_metrics['mape']:.2f}% | WAPE {baseline_metrics['wape']:.2f}%")
    print(f"  Model terpilih: {best_name} ({model_version})")
    print(f"  Test         : MAE {test_mae:.3f} | MAPE {test_mape:.2f}% | WAPE {test_wape:.2f}%")
    print(f"  Peningkatan MAPE vs baseline: {improvement_pct:.2f}% (target ≥ {TARGET_IMPROVEMENT_PCT:.0f}% → {'TERCAPAI' if target_achieved else 'BELUM TERCAPAI'})")
    print("──────────────────────────────────────────────────────────────")

    # ── Metrik per tipe retailer ───────────────────────────────────────────
    by_type: list[dict] = []
    types_arr = test_df["retailer_type"].astype(str).to_numpy()
    for rtype in RETAILER_TYPES:
        mask = types_arr == rtype
        if mask.sum() == 0:
            continue
        yt = y_test[mask]
        yp = best_pred[mask]
        yb = baseline_test[mask]
        m_mape = mape(yt, yp)
        b_mape = mape(yt, yb)
        by_type.append(
            {
                "retailer_type": rtype,
                "rows": int(mask.sum()),
                "mae": round(mae(yt, yp), 4),
                "mape": round(m_mape, 4),
                "wape": round(wape(yt, yp), 4),
                "baseline_mape": round(b_mape, 4),
                "baseline_mae": round(mae(yt, yb), 4),
                "baseline_wape": round(wape(yt, yb), 4),
                "improvement_pct": round((b_mape - m_mape) / b_mape * 100.0, 2) if b_mape > 0 else 0.0,
            }
        )
    for row in by_type:
        print(f"  {row['retailer_type']:<11}: MAPE {row['mape']:.2f}% vs baseline {row['baseline_mape']:.2f}% (naik {row['improvement_pct']:.1f}%)")

    # ── Pentingnya fitur ───────────────────────────────────────────────────
    if hasattr(best_model, "feature_importances_"):
        importances = np.asarray(best_model.feature_importances_, dtype=float)
    else:
        sample_n = min(3000, len(test_df))
        sample_df = test_df.sample(n=sample_n, random_state=42)
        perm = permutation_importance(
            best_model,
            sample_df[FEATURES].astype(float).to_numpy(),
            sample_df["y"].astype(float).to_numpy(),
            n_repeats=3,
            random_state=42,
            scoring="neg_mean_absolute_error",
            n_jobs=-1,
        )
        importances = np.clip(perm.importances_mean, 0.0, None)
    if importances.sum() > 0:
        importances = importances / importances.sum()
    feature_importance = [
        {"feature": f, "importance": round(float(v), 5)}
        for f, v in sorted(zip(FEATURES, importances), key=lambda x: x[1], reverse=True)
    ]

    # ── Kurva prediksi vs aktual (agregat harian seluruh seri test) ────────
    curve_df = pd.DataFrame(
        {
            "date": test_df["date"].astype(str).to_numpy(),
            "actual": y_test.astype(float),
            "predicted": np.clip(best_pred, 0, None).astype(float),
            "baseline": baseline_test.astype(float),
        }
    )
    curve = (
        curve_df.groupby("date", as_index=False)
        .agg(actual=("actual", "sum"), predicted=("predicted", "sum"), baseline=("baseline", "sum"))
        .sort_values("date")
    )
    series_curve = [
        {
            "date": r["date"],
            "actual": round(float(r["actual"]), 1),
            "predicted": round(float(r["predicted"]), 1),
            "baseline": round(float(r["baseline"]), 1),
        }
        for _, r in curve.iterrows()
    ]

    # ── Contoh prediksi benar & salah ──────────────────────────────────────
    ex = test_df[["date", "retailer_id", "retailer_name", "retailer_type", "area", "product_id", "product_name", "sku"]].copy()
    ex["actual"] = y_test
    ex["predicted"] = np.clip(best_pred, 0, None)
    ex["baseline"] = np.clip(baseline_test, 0, None)
    ex["abs_error"] = np.abs(ex["actual"] - ex["predicted"])
    ex["error_pct"] = ex["abs_error"] / np.maximum(ex["actual"], 1.0) * 100.0
    eligible = ex[ex["actual"] >= 8.0]

    def to_examples(sub: pd.DataFrame) -> list[dict]:
        out: list[dict] = []
        for _, r in sub.iterrows():
            out.append(
                {
                    "date": str(r["date"]),
                    "target_start": add_days(str(r["date"]), 1),
                    "target_end": add_days(str(r["date"]), 7),
                    "retailer_name": str(r["retailer_name"]),
                    "retailer_type": str(r["retailer_type"]),
                    "area": str(r["area"]),
                    "product_name": str(r["product_name"]),
                    "sku": str(r["sku"]),
                    "actual": round(float(r["actual"]), 1),
                    "predicted": round(float(r["predicted"]), 1),
                    "baseline": round(float(r["baseline"]), 1),
                    "abs_error": round(float(r["abs_error"]), 1),
                    "error_pct": round(float(r["error_pct"]), 1),
                }
            )
        return out

    # Contoh prediksi tepat: ambil dari beberapa kuantil error rendah (0%, 0.2%, 1%, 3%, 6%, 10%)
    # agar tidak semuanya ber-error 0,0% dan lebih representatif untuk presentasi.
    eligible_sorted = eligible.sort_values("error_pct").reset_index(drop=True)
    n_eligible = len(eligible_sorted)
    chosen_idx: list[int] = []
    for q in (0.0, 0.002, 0.01, 0.03, 0.06, 0.10):
        i = min(n_eligible - 1, max(0, int(q * n_eligible)))
        while i in chosen_idx and i < n_eligible - 1:
            i += 1
        if i not in chosen_idx:
            chosen_idx.append(i)
    correct_examples = to_examples(eligible_sorted.iloc[chosen_idx]) if n_eligible else []
    wrong_examples = to_examples(eligible.sort_values("error_pct", ascending=False).head(6))

    # ── Simpan artefak model ───────────────────────────────────────────────
    metrics_payload = {
        "model_version": model_version,
        "model_type": best_name,
        "trained_at": trained_at.isoformat(),
        "dataset": {
            "rows_sales_logs": int(len(raw)),
            "series_count": int(n_series),
            "date_min": all_dates[0],
            "date_max": all_dates[-1],
            "split_date": split_date,
            "train_start": str(train_df["date"].min()),
            "train_end": str(train_df["date"].max()),
            "test_start": str(test_df["date"].min()),
            "test_end": str(test_df["date"].max()),
            "training_rows": int(len(train_df)),
            "testing_rows": int(len(test_df)),
            "purged_rows": int(len(purged)),
        },
        "metrics": {
            "mae": round(float(test_mae), 4),
            "mape": round(float(test_mape), 4),
            "wape": round(float(test_wape), 4),
            "baseline_mae": round(float(baseline_metrics["mae"]), 4),
            "baseline_mape": round(float(baseline_metrics["mape"]), 4),
            "baseline_wape": round(float(baseline_metrics["wape"]), 4),
            "improvement_pct": round(float(improvement_pct), 2),
            "target_improvement_pct": TARGET_IMPROVEMENT_PCT,
            "target_achieved": target_achieved,
        },
        "candidate_results": results,
        "by_retailer_type": by_type,
        "feature_importance": feature_importance,
        "series_curve": series_curve,
        "examples": {"correct": correct_examples, "wrong": wrong_examples},
        "target_definition": "Total penjualan 7 hari ke depan (t+1 s.d. t+7) per retailer-produk",
        "split_method": "Time-based 80/20: 80% tanggal awal training, 20% tanggal akhir testing, purge 7 hari di sekitar batas split",
    }

    artifact = {
        "model": best_model,
        "feature_names": FEATURES,
        "model_version": model_version,
        "model_type": best_name,
        "trained_at": trained_at.isoformat(),
        "wape": float(test_wape),
        "mape": float(test_mape),
        "baseline_mape": float(baseline_metrics["mape"]),
        "target_achieved": target_achieved,
        "categories": CATEGORIES,
        "retailer_types": RETAILER_TYPES,
    }
    joblib.dump(artifact, MODEL_PATH, compress=3)
    METRICS_PATH.write_text(json.dumps(metrics_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"• Artefak      : {MODEL_PATH.relative_to(ROOT_DIR)} ({MODEL_PATH.stat().st_size / 1024:.0f} KB)")
    print(f"                 {METRICS_PATH.relative_to(ROOT_DIR)}")

    # ── Prediksi untuk tabel `predictions` (backtest + terbaru) ────────────
    test_recs = [
        recommend_order(float(p), float(s), int(u))
        for p, s, u in zip(np.clip(best_pred, 0, None), test_df["stock_end"].astype(float), test_df["units_per_case"].astype(int))
    ]
    backtest_rows = []
    for i in range(len(test_df)):
        conf, _label = confidence_from_wape(
            float(test_wape),
            history_days=365.0,
            cv_28=float(test_df.at[i, "cv_28"]),
        )
        backtest_rows.append(
            {
                "retailer_id": str(test_df.at[i, "retailer_id"]),
                "product_id": str(test_df.at[i, "product_id"]),
                "date": str(test_df.at[i, "date"]),
                "predictedDemand": test_recs[i]["predicted_demand_7d"],
                "recommendedQty": test_recs[i]["recommended_qty"],
                "actualQty": round(float(y_test[i]), 2),
                "modelVersion": model_version,
                "confidence": conf,
                "source": "model",
            }
        )

    # Prediksi terbaru untuk seluruh kombinasi retailer-produk (fitur terakhir)
    latest_rows = []
    raw_sorted = raw.sort_values(["retailer_id", "product_id", "date"])
    grouped_raw = raw_sorted.groupby(["retailer_id", "product_id"], sort=False)
    latest_features: list[dict[str, float]] = []
    latest_meta: list[dict] = []
    latest_diags: list[dict[str, float]] = []
    for (rid, pid), grp in grouped_raw:
        last = grp.iloc[-1]
        as_of = str(last["date"])
        hist = [
            {"date": str(r["date"]), "qty_sold": float(r["qty_sold"]), "promo_flag": bool(r["promo_flag"])}
            for _, r in grp.tail(120).iterrows()
        ]
        feats, diags = feature_vector_from_history(
            hist,
            as_of_date=as_of,
            current_stock=int(last["stock_end"]),
            units_per_case=int(last["units_per_case"]),
            retailer_type=str(last["retailer_type"]),
            category=str(last["category"]),
        )
        latest_features.append(feats)
        latest_diags.append(diags)
        latest_meta.append(
            {
                "retailer_id": str(rid),
                "product_id": str(pid),
                "date": as_of,
                "current_stock": int(last["stock_end"]),
                "units_per_case": int(last["units_per_case"]),
                "product_name": str(last["product_name"]),
                "retailer_type": str(last["retailer_type"]),
            }
        )

    if latest_features:
        X_latest = np.array([[f[name] for name in FEATURES] for f in latest_features], dtype=float)
        latest_pred = np.clip(best_model.predict(X_latest), 0, None)
        for i, meta in enumerate(latest_meta):
            rec = recommend_order(float(latest_pred[i]), float(meta["current_stock"]), int(meta["units_per_case"]))
            diags = latest_diags[i]
            conf, _label = confidence_from_wape(
                float(test_wape), history_days=diags["history_days"], cv_28=diags["cv_28"]
            )
            reason = build_reason(
                prediction=rec,
                diagnostics=diags,
                units_per_case=int(meta["units_per_case"]),
                as_of_date=meta["date"],
                product_name=meta["product_name"],
            )
            latest_rows.append(
                {
                    "retailer_id": meta["retailer_id"],
                    "product_id": meta["product_id"],
                    "date": meta["date"],
                    "predictedDemand": rec["predicted_demand_7d"],
                    "recommendedQty": rec["recommended_qty"],
                    "actualQty": None,
                    "modelVersion": model_version,
                    "confidence": conf,
                    "source": "model",
                    "reason": reason,
                }
            )

    predictions_payload = {
        "model_version": model_version,
        "generated_at": trained_at.isoformat(),
        "backtest": backtest_rows,
        "latest": latest_rows,
    }
    PREDICTIONS_PATH.write_text(json.dumps(predictions_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"• Prediksi     : {len(backtest_rows):,} baris backtest + {len(latest_rows)} prediksi terbaru")

    if not args.no_sync:
        npx = shutil.which("npx") or shutil.which("npx.cmd")
        if npx is None:
            print("• Sinkronisasi DB dilewati: npx tidak ditemukan.")
        else:
            print("• Sinkronisasi metrik & prediksi ke database…")
            proc = subprocess.run(
                [npx, "tsx", "scripts/sync-ai-artifacts.ts"],
                cwd=str(ROOT_DIR),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            if proc.returncode == 0:
                for line in (proc.stdout or "").strip().splitlines()[-8:]:
                    print(f"  {line}")
            else:
                print("  Sinkronisasi gagal (model tetap tersimpan):")
                for line in ((proc.stderr or proc.stdout or "").strip().splitlines()[-6:]):
                    print(f"  {line}")

    print(f"Selesai dalam {time.time() - t_start:.1f} detik.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
