"""
Fitur, kalender, dan logika rekomendasi ShelfReady.

Modul ini dipakai bersama oleh train.py (pelatihan) dan app.py (inferensi)
agar definisi fitur, rumus rekomendasi, tingkat keyakinan, dan alasan
rekomendasi selalu identik antara proses training dan serving.
"""

from __future__ import annotations

from datetime import date, timedelta
from functools import lru_cache
from typing import Any, Iterable

import numpy as np

# ─────────────────────────────────────────────────────────────────────────────
# Konstanta
# ─────────────────────────────────────────────────────────────────────────────
RETAILER_TYPES = ["warung", "minimarket", "restoran"]
CATEGORIES = ["cola", "sprite", "fanta", "water"]

FEATURES = [
    "lag_1",
    "lag_7",
    "lag_14",
    "ma_7",
    "ma_28",
    "trend_ratio",
    "stock_ratio",
    "promo_last7",
    "promo_today",
    "dow_target",
    "is_weekend_target",
    "month_target",
    "is_month_end_target",
    "holiday_count_next7",
    "max_holiday_weight_next7",
    "is_lebaran_next7",
    "month_end_days_next7",
    "payday_uplift_next7",
    "units_per_case",
    "type_warung",
    "type_minimarket",
    "type_restoran",
    "cat_cola",
    "cat_sprite",
    "cat_fanta",
    "cat_water",
]

SAFETY_STOCK_RATE = 0.15
TARGET_IMPROVEMENT_PCT = 20.0
CONFIDENCE_HIGH = 0.85
CONFIDENCE_MEDIUM = 0.70

# ─────────────────────────────────────────────────────────────────────────────
# Kalender (cerminan dari prisma/seed-config.ts)
# ─────────────────────────────────────────────────────────────────────────────
_GENERIC_HOLIDAYS: dict[str, float] = {
    "2025-12-24": 1.15, "2025-12-25": 1.28, "2025-12-26": 1.12, "2025-12-31": 1.20,
    "2026-01-01": 1.32, "2026-01-16": 1.08, "2026-02-17": 1.22, "2026-03-19": 1.05,
    "2026-04-03": 1.20, "2026-05-01": 1.12, "2026-05-14": 1.18, "2026-06-01": 1.12,
    "2026-06-16": 1.08, "2026-08-17": 1.42, "2026-08-25": 1.10, "2026-12-24": 1.16,
    "2026-12-25": 1.30, "2026-12-26": 1.14, "2026-12-31": 1.20,
    "2027-01-01": 1.32, "2027-02-06": 1.20, "2027-03-26": 1.20, "2027-05-01": 1.12,
    "2027-06-01": 1.12, "2027-08-17": 1.42, "2027-12-25": 1.30,
}

_LEBARAN_WINDOWS = [
    ("2026-03-14", "2026-03-20", "2026-03-21", "2026-03-29"),
    ("2026-05-23", "2026-05-27", "2026-05-27", "2026-06-03"),
    ("2027-03-04", "2027-03-10", "2027-03-11", "2027-03-19"),
    ("2027-05-13", "2027-05-17", "2027-05-17", "2027-05-24"),
]


def _build_calendar() -> tuple[dict[str, float], set[str]]:
    weights = dict(_GENERIC_HOLIDAYS)
    lebaran_days: set[str] = set()
    for start, peak_start, peak_end, end in _LEBARAN_WINDOWS:
        cur = date.fromisoformat(start)
        end_d = date.fromisoformat(end)
        ps = date.fromisoformat(peak_start)
        pe = date.fromisoformat(peak_end)
        while cur <= end_d:
            lebaran_days.add(cur.isoformat())
            if ps <= cur <= pe:
                w = 1.42
            elif cur < ps:
                w = 1.22
            else:
                w = 1.18
            weights[cur.isoformat()] = max(w, weights.get(cur.isoformat(), 0.0))
            cur += timedelta(days=1)
    return weights, lebaran_days


HOLIDAY_WEIGHT, LEBARAN_DAYS = _build_calendar()


def add_days(date_str: str, n: int) -> str:
    return (date.fromisoformat(date_str) + timedelta(days=n)).isoformat()


def payday_weight_base(day: int) -> float:
    """
    Bobot dasar siklus gajian / akhir bulan (tanpa tipe retailer).
    Generator membedakan dampak per tipe (warung/minimarket lebih kuat); model mempelajari
    interaksi dengan fitur one-hot tipe retailer.
    """
    if day >= 25:
        return 1.26
    if day in (14, 15):
        return 1.06
    if day <= 2:
        return 1.04
    return 1.0


@lru_cache(maxsize=4096)
def calendar_features(feature_date: str) -> dict[str, float]:
    """
    Fitur kalender yang diketahui sebelum periode target.
    Periode target = 7 hari setelah feature_date (feature_date+1 .. feature_date+7).
    """
    d0 = date.fromisoformat(feature_date)
    target = d0 + timedelta(days=1)
    dow = target.weekday()  # 0=Senin .. 6=Minggu
    holiday_count = 0
    max_weight = 1.0
    is_lebaran = 0.0
    month_end_days = 0
    payday_sum = 0.0
    for k in range(7):
        day_k = target + timedelta(days=k)
        dk = day_k.isoformat()
        w = HOLIDAY_WEIGHT.get(dk)
        if w is not None:
            holiday_count += 1
            if w > max_weight:
                max_weight = w
        if dk in LEBARAN_DAYS:
            is_lebaran = 1.0
        if day_k.day >= 25:
            month_end_days += 1
        payday_sum += payday_weight_base(day_k.day)
    return {
        "dow_target": float(dow),
        "is_weekend_target": 1.0 if dow >= 5 else 0.0,
        "month_target": float(target.month),
        "is_month_end_target": 1.0 if target.day >= 25 else 0.0,
        "holiday_count_next7": float(holiday_count),
        "max_holiday_weight_next7": float(max_weight),
        "is_lebaran_next7": is_lebaran,
        "month_end_days_next7": float(month_end_days),
        "payday_uplift_next7": float(payday_sum / 7.0),
    }


def _one_hot(prefix: str, options: list[str], value: str) -> dict[str, float]:
    return {f"{prefix}_{opt}": (1.0 if value == opt else 0.0) for opt in options}


def context_features(units_per_case: int, retailer_type: str, category: str, feature_date: str) -> dict[str, float]:
    out: dict[str, float] = {"units_per_case": float(units_per_case)}
    out.update(_one_hot("type", RETAILER_TYPES, retailer_type))
    out.update(_one_hot("cat", CATEGORIES, category))
    out.update(calendar_features(feature_date))
    return out


def feature_vector_from_history(
    history: Iterable[dict[str, Any]],
    *,
    as_of_date: str,
    current_stock: int,
    units_per_case: int,
    retailer_type: str,
    category: str,
) -> tuple[dict[str, float], dict[str, float]]:
    """
    Membangun vektor fitur dari histori penjualan harian (urut naik berdasarkan tanggal).

    Setiap elemen history: {"date": "YYYY-MM-DD", "qty_sold": int, "promo_flag": bool}
    Semua fitur hanya memakai data sampai `as_of_date` (inklusif).
    Mengembalikan (features, diagnostics).
    """
    items = sorted(
        (h for h in history if str(h.get("date", "")) <= as_of_date),
        key=lambda h: str(h["date"]),
    )
    qty_by_date = {str(h["date"]): float(h.get("qty_sold", 0) or 0) for h in items}
    promo_by_date = {str(h["date"]): bool(h.get("promo_flag", False)) for h in items}

    dates = [str(h["date"]) for h in items]
    if not dates:
        # Tidak ada histori sama sekali: pakai 60 hari nol agar model tetap menghasilkan angka.
        start = add_days(as_of_date, -59)
        dates = [add_days(start, k) for k in range(60)]
        qty_by_date = {d: 0.0 for d in dates}
        promo_by_date = {d: False for d in dates}
    else:
        # Lengkapi tanggal yang hilang di antara tanggal pertama dan as_of_date
        first = dates[0]
        full: list[str] = []
        cur = first
        guard = 0
        while cur <= as_of_date and guard < 400:
            full.append(cur)
            cur = add_days(cur, 1)
            guard += 1
        dates = full

    history_days = sum(1 for d in dates if d in qty_by_date)
    qty = np.array([qty_by_date.get(d, 0.0) for d in dates], dtype=float)
    promo = np.array([1.0 if promo_by_date.get(d, False) else 0.0 for d in dates], dtype=float)

    # Minimal 28 hari (padding nol di depan bila perlu)
    if len(qty) < 28:
        pad = 28 - len(qty)
        qty = np.concatenate([np.zeros(pad), qty])
        promo = np.concatenate([np.zeros(pad), promo])
    recent = qty[-min(len(qty), 90):]

    lag_1 = float(qty[-1])
    lag_7 = float(qty[-7])
    lag_14 = float(qty[-14])
    ma_7 = float(qty[-7:].mean())
    ma_28 = float(qty[-28:].mean())
    trend_ratio = (ma_7 + 0.5) / (ma_28 + 0.5)
    promo_last7 = float(promo[-7:].sum())
    promo_today = float(promo[-1])

    feats: dict[str, float] = {
        "lag_1": lag_1,
        "lag_7": lag_7,
        "lag_14": lag_14,
        "ma_7": ma_7,
        "ma_28": ma_28,
        "trend_ratio": trend_ratio,
        "stock_ratio": float(np.clip(current_stock / max(ma_7, 1.0), 0.0, 5.0)),
        "promo_last7": promo_last7,
        "promo_today": promo_today,
    }
    feats.update(context_features(units_per_case, retailer_type, category, as_of_date))

    std_28 = float(qty[-28:].std())
    cv_28 = std_28 / ma_28 if ma_28 > 0 else 0.0
    diagnostics = {
        "history_days": float(history_days),
        "ma_7": ma_7,
        "ma_28": ma_28,
        "cv_28": cv_28,
        "promo_last7": promo_last7,
        "current_stock": float(current_stock),
        "last_week_avg": float(recent[-7:].mean()) if len(recent) else 0.0,
    }
    return feats, diagnostics


# ─────────────────────────────────────────────────────────────────────────────
# Rumus rekomendasi, keyakinan, dan alasan
# ─────────────────────────────────────────────────────────────────────────────
def round_up_to_case(qty: float, units_per_case: int) -> int:
    if qty <= 0:
        return 0
    units = max(1, int(units_per_case))
    return int(np.ceil(qty / units) * units)


def recommend_order(predicted_demand: float, current_stock: float, units_per_case: int) -> dict[str, float]:
    """
    Order = max(0, ceil(prediksi + stok pengaman - stok saat ini)),
    stok pengaman = 15% x prediksi, lalu dibulatkan ke kelipatan isi kemasan.
    """
    predicted = max(0.0, float(predicted_demand))
    stock = max(0.0, float(current_stock))
    safety = SAFETY_STOCK_RATE * predicted
    raw = max(0.0, np.ceil(predicted + safety - stock))
    recommended = round_up_to_case(raw, units_per_case)
    return {
        "predicted_demand_7d": round(predicted, 2),
        "safety_stock": round(safety, 2),
        "net_requirement": round(predicted + safety - stock, 2),
        "raw_order": int(raw),
        "recommended_qty": int(recommended),
        "cases": int(recommended // max(1, int(units_per_case))),
    }


def confidence_from_wape(
    wape: float,
    *,
    history_days: float,
    cv_28: float,
    source: str = "model",
) -> tuple[float, str]:
    """
    Tingkat keyakinan 0-1 yang dapat dijelaskan.
    Parameter `wape` dalam poin persen (mis. 5.81 berarti 5,81%):
      base = 1 - WAPE/100
      +0.03 bila histori >= 180 hari, -0.12 bila < 60 hari
      -0.08 bila koefisien variasi 28 hari > 0.6, +0.03 bila < 0.25
    Label: Tinggi (>=0.85), Sedang (>=0.70), Rendah (<0.70), Estimasi Sederhana (fallback).
    """
    if source == "fallback":
        value = float(np.clip(0.50 - max(0.0, wape / 100.0 - 0.2), 0.35, 0.55))
        return round(value, 2), "Estimasi Sederhana"
    conf = 1.0 - float(wape) / 100.0
    if history_days >= 180:
        conf += 0.03
    elif history_days < 60:
        conf -= 0.12
    if cv_28 > 0.6:
        conf -= 0.08
    elif cv_28 < 0.25:
        conf += 0.03
    value = float(np.clip(conf, 0.35, 0.95))
    if value >= CONFIDENCE_HIGH:
        label = "Tinggi"
    elif value >= CONFIDENCE_MEDIUM:
        label = "Sedang"
    else:
        label = "Rendah"
    return round(value, 2), label


def _fmt_int_id(value: float) -> str:
    return f"{int(round(value)):,}".replace(",", ".")


def build_reason(
    *,
    prediction: dict[str, float],
    diagnostics: dict[str, float],
    units_per_case: int,
    as_of_date: str,
    product_name: str | None = None,
) -> str:
    """Alasan rekomendasi yang dibangkitkan dari fitur nyata (bukan template statis)."""
    ma_7 = diagnostics["ma_7"]
    ma_28 = diagnostics["ma_28"]
    stock = diagnostics["current_stock"]
    cal = calendar_features(as_of_date)
    qty = int(prediction["recommended_qty"])
    cases = int(prediction["cases"])
    name = product_name or "produk ini"

    # 1. Tren penjualan
    if ma_28 > 0.5:
        trend_pct = (ma_7 / ma_28 - 1.0) * 100.0
    else:
        trend_pct = 0.0
    if trend_pct > 8:
        trend_txt = (
            f"penjualan 7 hari terakhir naik {trend_pct:.0f}% dibanding rata-rata 4 minggu "
            f"(rata-rata {ma_7:.1f} unit/hari)"
        )
    elif trend_pct < -8:
        trend_txt = (
            f"penjualan 7 hari terakhir turun {abs(trend_pct):.0f}% dibanding rata-rata 4 minggu "
            f"(rata-rata {ma_7:.1f} unit/hari)"
        )
    elif ma_28 > 0.5:
        trend_txt = f"penjualan relatif stabil di sekitar {ma_7:.1f} unit/hari"
    else:
        trend_txt = "belum ada penjualan tercatat dalam 4 minggu terakhir"

    # 2. Kalender
    cal_parts: list[str] = []
    if cal["is_lebaran_next7"] > 0:
        cal_parts.append("menjelang periode Lebaran")
    elif cal["holiday_count_next7"] > 0:
        n = int(cal["holiday_count_next7"])
        cal_parts.append(f"bertepatan dengan {n} hari libur dalam 7 hari ke depan")
    if cal["is_weekend_target"] > 0:
        cal_parts.append("menjelang akhir pekan")
    cal_txt = (" dan " + ", ".join(cal_parts)) if cal_parts else ""

    # 3. Promo
    promo_txt = ""
    if diagnostics["promo_last7"] >= 3:
        promo_txt = ", didorong periode promosi beberapa hari terakhir"

    # 4. Stok
    cover = stock / ma_7 if ma_7 > 0.2 else float("inf")
    if stock <= 0:
        stock_txt = "stok saat ini habis"
    elif cover < 2.5:
        stock_txt = f"stok saat ini tinggal {_fmt_int_id(stock)} unit (sekitar {cover:.1f} hari penjualan)"
    elif cover < 5:
        stock_txt = f"stok saat ini {_fmt_int_id(stock)} unit, di bawah perkiraan kebutuhan 7 hari"
    else:
        stock_txt = f"stok saat ini {_fmt_int_id(stock)} unit masih mencukupi sebagian besar kebutuhan"

    pred_txt = _fmt_int_id(prediction["predicted_demand_7d"])

    if qty <= 0:
        return (
            f"Belum perlu memesan {name}: prediksi kebutuhan 7 hari ke depan sekitar {pred_txt} unit, "
            f"{trend_txt}{cal_txt}{promo_txt}, dan {stock_txt}. "
            f"Stok pengaman 15% sudah tercakup."
        )

    case_txt = f" ({cases} krat × {units_per_case} unit)" if units_per_case > 0 else ""
    return (
        f"AI merekomendasikan pemesanan {qty} unit{case_txt} {name} karena {trend_txt}{cal_txt}{promo_txt}, "
        f"sedangkan {stock_txt}. Prediksi kebutuhan 7 hari ke depan {pred_txt} unit; "
        f"ditambah stok pengaman 15% ({_fmt_int_id(prediction['safety_stock'])} unit) lalu dibulatkan ke kelipatan isi kemasan."
    )


def baseline_ma4(qty_daily: Iterable[float]) -> float:
    """Baseline Moving Average 4 minggu: rata-rata 28 hari terakhir x 7."""
    arr = np.asarray(list(qty_daily), dtype=float)
    if arr.size == 0:
        return 0.0
    last = arr[-28:]
    return float(last.mean() * 7.0)


def mape(y_true: np.ndarray, y_pred: np.ndarray, eps: float = 1.0) -> float:
    denom = np.maximum(np.abs(y_true), eps)
    return float(np.mean(np.abs(y_true - y_pred) / denom) * 100.0)


def wape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    total = float(np.sum(np.abs(y_true)))
    if total <= 0:
        return 0.0
    return float(np.sum(np.abs(y_true - y_pred)) / total * 100.0)


def mae(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.mean(np.abs(y_true - y_pred)))
