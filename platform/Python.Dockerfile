FROM python:3.12-slim
WORKDIR /checkout
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr && rm -rf /var/lib/apt/lists/*
COPY pilot/requirements.txt pilot/requirements.txt
COPY platform/worker_requirements.txt platform/worker_requirements.txt
RUN python -m pip install --no-cache-dir -r pilot/requirements.txt -r platform/worker_requirements.txt
COPY pilot pilot
COPY platform/worker.py platform/recommender.py platform/
