FROM node:22-bookworm-slim AS web
WORKDIR /checkout/platform
COPY platform/package*.json ./
RUN npm ci --no-audit --no-fund
COPY platform/app ./app
COPY platform/public ./public
COPY platform/jsconfig.json platform/next.config.mjs ./
RUN NEXT_TELEMETRY_DISABLED=1 GREEN_GUIDE_STATIC_EXPORT=1 npm run build && rm -rf .next
COPY platform/server ./server
RUN npm uninstall --no-save --ignore-scripts next react react-dom lucide-react @fontsource-variable/fraunces @fontsource-variable/manrope

FROM python:3.12-slim-bookworm
WORKDIR /checkout
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 tesseract-ocr && rm -rf /var/lib/apt/lists/*
COPY pilot/requirements.txt platform/worker_requirements.txt /tmp/
RUN pip install --no-cache-dir -r /tmp/requirements.txt -r /tmp/worker_requirements.txt
COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY --from=web /checkout/platform /checkout/platform
COPY pilot pilot
COPY platform/worker.py platform/recommender.py platform/
COPY platform/deploy/run-hosted.py /checkout/run-hosted.py
ENV PORT=10000 API_HOST=0.0.0.0 GREEN_GUIDE_HOSTED_DEMO=1 GREEN_GUIDE_SECURE_COOKIE=1 \
    GREEN_GUIDE_STATIC_DIR=/checkout/platform/out OBJECT_STORE=mongo OTEL_TRACES_EXPORTER=none \
    OTEL_METRICS_EXPORTER=none NODE_OPTIONS=--max-old-space-size=160 OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1 PYTHONUNBUFFERED=1
RUN mkdir -p /home/green-guide && chown 10001:10001 /home/green-guide
ENV HOME=/home/green-guide
USER 10001:10001
EXPOSE 10000
CMD ["python", "run-hosted.py"]
