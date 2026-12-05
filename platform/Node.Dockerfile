FROM node:22-bookworm-slim AS api
WORKDIR /checkout/platform
COPY platform/package*.json ./
RUN npm ci --no-audit --no-fund
COPY platform .
COPY pilot/data /checkout/pilot/data
COPY pilot/reports /checkout/pilot/reports

FROM api AS web
ENV NEXT_TELEMETRY_DISABLED=1 GREEN_GUIDE_API_URL=http://api:5100
RUN npm run build
CMD ["npm","run","start"]
