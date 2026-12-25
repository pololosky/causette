FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
# Index CPU de PyTorch : évite la version CUDA (plusieurs Go) sur les machines x86
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
# Modèle spaCy anglais utilisé par Kokoro : installé dans l'image, sinon il est
# retéléchargé à chaque recréation du conteneur
RUN python -m spacy download en_core_web_sm
COPY . .

# Les modèles Whisper et Kokoro sont mis en cache dans un volume
ENV HF_HOME=/models
# Logs Python affichés immédiatement dans `docker compose logs`
ENV PYTHONUNBUFFERED=1

EXPOSE 8000
# --proxy-headers : récupère la vraie IP client transmise par Caddy (utile pour limiter les requêtes)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
