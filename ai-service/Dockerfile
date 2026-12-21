# ShelfReady AI Service — image siap deploy (Railway / Render / Cloud Run)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Model & metrik sudah tersedia di folder models/ dan artifacts/ (di-commit).
# Jika ingin melatih ulang saat build, tambahkan: RUN python train.py --no-sync (butuh database).
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
