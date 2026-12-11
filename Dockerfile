FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim AS production
WORKDIR /app
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
    && npx playwright install --with-deps chromium \
    && chmod -R a+rX /ms-playwright \
    && rm -rf /var/lib/apt/lists/* \
    && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server.ts ./server.ts
COPY server ./server
COPY src/data/mockData.ts ./src/data/mockData.ts
USER node
EXPOSE 3000
CMD ["npm", "start"]
