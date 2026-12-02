FROM python:3.12-slim
WORKDIR /app

# Pass --build-arg SOURCE_COMMIT_SHA="$(git rev-parse HEAD)" in local/CI builds.
# Render's RENDER_GIT_COMMIT remains the authoritative runtime value when present.
ARG SOURCE_COMMIT_SHA=""
ENV GIT_COMMIT_SHA=${SOURCE_COMMIT_SHA}

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY main.py .
EXPOSE 10000
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000}"]
