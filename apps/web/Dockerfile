FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm ci

COPY . .

WORKDIR /app/apps/web
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
