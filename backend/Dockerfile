FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

# Les modèles Whisper et Kokoro sont mis en cache dans un volume
ENV HF_HOME=/models

EXPOSE 8000
# --proxy-headers : récupère la vraie IP client transmise par Caddy (utile pour limiter les requêtes)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
