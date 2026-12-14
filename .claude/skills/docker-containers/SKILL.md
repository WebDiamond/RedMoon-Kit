---
name: docker-containers
description: >
  Use this skill whenever the user wants to build, run, configure, or deploy
  applications using Docker or Docker Compose. Triggers include: "Docker",
  "Dockerfile", "docker build", "docker run", "docker-compose", "Docker
  Compose", "container", "containerize", "docker image", "docker volume",
  "docker network", "docker push", "Docker Hub", "GitHub Container Registry",
  "GHCR", "multi-stage build", "docker exec", "docker logs", "healthcheck",
  ".dockerignore", "docker swarm", "docker stack", "Docker + Node.js",
  "Docker + React", "Docker + NGINX", "Docker + MongoDB", "Docker + Redis",
  "Docker + PostgreSQL", "Docker production", "Docker CI/CD". Also triggers
  for: writing Dockerfiles for any language/framework, setting up local dev
  environments with Compose, building multi-container architectures, pushing
  images to registries, or deploying containers to EC2/VPS/cloud.
  Always use this skill for anything Docker-related — even simple questions
  like "how do I run my app in Docker" benefit from this skill's patterns.
---

# Docker Containers Skill

> **Nel kit redmoon** (regole del progetto, prevalgono sul resto della skill):
> - segui anche `git-workflow` (perimetro, branch, commit);
> - in caso di conflitto valgono, in ordine: `docs/requisiti.md` del progetto,
>   il profilo di stack (`stacks/<profilo>.md`), le skill di dominio
>   (`saas-gestionale`, `custom-app`, `phaser-game`…), poi questa skill;
> - nel kit Docker serve soprattutto per **Supabase in locale** (`npx supabase start`)
>   e, se l'utente lo chiede, per pubblicare il backend Express su un server
>   proprio (vedi anche `aws-ec2-deploy`); con lo stack Firebase non serve.

Guida completa per **containerizzare**, **orchestrare** e **deployare**
applicazioni con Docker e Docker Compose, con pattern per Node.js, React,
NGINX, database e CI/CD.

---

## 1. Concetti fondamentali

| Termine | Descrizione |
|---|---|
| **Image** | Blueprint immutabile dell'ambiente (risultato del `docker build`) |
| **Container** | Istanza in esecuzione di un'image |
| **Layer** | Ogni istruzione Dockerfile crea un layer; vengono cachati |
| **Volume** | Storage persistente montato nel container |
| **Network** | Rete virtuale per la comunicazione tra container |
| **Registry** | Repository di immagini (Docker Hub, GHCR, ECR…) |

---

## 2. Dockerfile — pattern per Node.js (multi-stage)

Il multi-stage build produce immagini finali più piccole escludendo
dipendenze di sviluppo e file di build.

```dockerfile
# ---- Stage 1: Build ----
FROM node:20-alpine AS builder

WORKDIR /app

# Copia solo package files per sfruttare il layer cache
COPY package*.json ./
RUN npm ci

# Copia sorgente e compila TypeScript
COPY . .
RUN npm run build

# ---- Stage 2: Production ----
FROM node:20-alpine AS production

# Crea utente non-root per sicurezza
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copia solo le dipendenze di produzione
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copia build dall'stage precedente
COPY --from=builder /app/dist ./dist

# Imposta utente non-root
USER appuser

EXPOSE 3000

# Usa exec form (segnali Unix corretti per graceful shutdown)
CMD ["node", "dist/index.js"]
```

---

## 3. Dockerfile — React / Vite (SPA statica con NGINX)

```dockerfile
# ---- Stage 1: Build ----
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

# Variabili d'ambiente build-time
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# ---- Stage 2: Serve con NGINX ----
FROM nginx:1.25-alpine AS production

# Copia configurazione NGINX personalizzata
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copia la build React
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

```nginx
# nginx.conf — SPA con fallback a index.html
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    location ~* \.(js|css|png|jpg|svg|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 4. `.dockerignore`

Essenziale per evitare di copiare file inutili nel contesto di build
(rallenta il build e gonfia l'immagine).

```
node_modules
dist
build
.env*
.git
.gitignore
*.log
*.md
coverage
.nyc_output
.DS_Store
Thumbs.db
```

---

## 5. Comandi Docker essenziali

```bash
# Build
docker build -t my-app:latest .
docker build -t my-app:v1.2.0 --build-arg VITE_API_URL=https://api.com .

# Run
docker run -d \
  --name my-api \
  -p 3000:3000 \
  -e NODE_ENV=production \
  --restart unless-stopped \
  my-app:latest

# Variabili da file .env
docker run --env-file .env.production -p 3000:3000 my-app:latest

# Shell interattiva (debug)
docker exec -it my-api sh

# Log
docker logs my-api
docker logs -f my-api      # follow (live)
docker logs --tail 50 my-api

# Stop / Remove
docker stop my-api
docker rm my-api
docker rmi my-app:latest

# Pulizia sistema (rimuove container/image/volume non usati)
docker system prune -af --volumes
```

---

## 6. Docker Compose — stack completo

```yaml
# docker-compose.yml
version: "3.9"

services:
  # Backend Node.js / Express
  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
      target: production
    container_name: my-api
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
    env_file:
      - ./backend/.env.production
    depends_on:
      mongo:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - app-network
    volumes:
      - uploads:/app/uploads

  # Frontend React (servito da NGINX)
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
      args:
        VITE_API_URL: https://api.myapp.com
    container_name: my-frontend
    restart: unless-stopped
    ports:
      - "80:80"
    networks:
      - app-network

  # MongoDB
  mongo:
    image: mongo:7
    container_name: my-mongo
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_USER}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_PASSWORD}
      MONGO_INITDB_DATABASE: mydb
    volumes:
      - mongo-data:/data/db
      - ./mongo-init.js:/docker-entrypoint-initdb.d/init.js:ro
    networks:
      - app-network
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Redis
  redis:
    image: redis:7-alpine
    container_name: my-redis
    restart: unless-stopped
    command: redis-server --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis-data:/data
    networks:
      - app-network
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

  # NGINX reverse proxy (produzione con SSL)
  nginx:
    image: nginx:1.25-alpine
    container_name: my-nginx
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - certbot-certs:/etc/letsencrypt:ro
      - certbot-www:/var/www/certbot:ro
    depends_on:
      - api
      - frontend
    networks:
      - app-network

networks:
  app-network:
    driver: bridge

volumes:
  mongo-data:
  redis-data:
  uploads:
  certbot-certs:
  certbot-www:
```

### Comandi Compose essenziali
```bash
# Avvia tutti i servizi (in background)
docker compose up -d

# Build + avvia (forza rebuild)
docker compose up -d --build

# Solo alcuni servizi
docker compose up -d api mongo

# Logs
docker compose logs -f api

# Stop (mantiene i container)
docker compose stop

# Down (rimuove i container, mantiene i volumi)
docker compose down

# Down + rimuovi volumi (DISTRUGGE I DATI)
docker compose down -v

# Scala istanze
docker compose up -d --scale api=3

# Esegui comando in un servizio
docker compose exec api sh
docker compose exec mongo mongosh -u admin -p
```

---

## 7. Override per ambiente (dev vs prod)

```yaml
# docker-compose.override.yml  (sviluppo locale — applicato automaticamente)
version: "3.9"

services:
  api:
    build:
      target: builder        # usa stage di sviluppo
    volumes:
      - ./backend/src:/app/src  # hot reload sorgente
    environment:
      - NODE_ENV=development
    command: npm run dev

  mongo:
    ports:
      - "27017:27017"        # esponi in locale per debug

  redis:
    ports:
      - "6379:6379"
```

```bash
# Sviluppo (usa docker-compose.yml + docker-compose.override.yml)
docker compose up -d

# Produzione (solo docker-compose.yml + prod override)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

---

## 8. Gestione immagini e registry

### Docker Hub
```bash
docker login

# Tag e push
docker tag my-app:latest miouser/my-app:latest
docker tag my-app:latest miouser/my-app:v1.2.0
docker push miouser/my-app:latest
docker push miouser/my-app:v1.2.0

# Pull
docker pull miouser/my-app:latest
```

### GitHub Container Registry (GHCR)
```bash
# Login con Personal Access Token (scope: write:packages)
echo $GITHUB_TOKEN | docker login ghcr.io -u USERNAME --password-stdin

# Tag e push
docker tag my-app:latest ghcr.io/miouser/my-app:latest
docker push ghcr.io/miouser/my-app:latest
```

### AWS ECR
```bash
# Login
aws ecr get-login-password --region eu-west-1 | \
  docker login --username AWS --password-stdin 123456789.dkr.ecr.eu-west-1.amazonaws.com

# Crea repository
aws ecr create-repository --repository-name my-app --region eu-west-1

# Tag e push
docker tag my-app:latest 123456789.dkr.ecr.eu-west-1.amazonaws.com/my-app:latest
docker push 123456789.dkr.ecr.eu-west-1.amazonaws.com/my-app:latest
```

---

## 9. Healthcheck

```dockerfile
# Nel Dockerfile
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1
```

```yaml
# In docker-compose.yml (override il Dockerfile)
healthcheck:
  test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
  interval: 30s
  timeout: 10s
  start_period: 10s
  retries: 3
```

---

## 10. CI/CD con GitHub Actions

```yaml
# .github/workflows/docker-deploy.yml
name: Build & Deploy Docker

on:
  push:
    branches: [main]

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - uses: actions/checkout@v4

      - name: Login to GHCR
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Docker meta (tag)
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=sha,prefix=sha-
            type=raw,value=latest

      - name: Build & Push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    needs: build-push
    runs-on: ubuntu-latest
    steps:
      - name: Deploy su server via SSH
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.SERVER_HOST }}
          username: ubuntu
          key: ${{ secrets.SERVER_SSH_KEY }}
          script: |
            cd /opt/my-app
            echo ${{ secrets.GITHUB_TOKEN }} | docker login ghcr.io -u ${{ github.actor }} --password-stdin
            docker compose pull
            docker compose up -d --remove-orphans
            docker image prune -f
```

---

## 11. Sicurezza

```dockerfile
# ✅ Usa sempre immagini base specifiche (no :latest in produzione)
FROM node:20.11-alpine3.19

# ✅ Utente non-root
RUN addgroup -S app && adduser -S appuser -G app
USER appuser

# ✅ COPY selettivo — non copiare mai .env o segreti
COPY --chown=appuser:app package*.json ./

# ✅ Scan vulnerabilità
# docker scout cves my-app:latest
# trivy image my-app:latest
```

```yaml
# docker-compose.yml — hardening
services:
  api:
    security_opt:
      - no-new-privileges:true
    read_only: true               # filesystem read-only
    tmpfs:
      - /tmp                      # area scrivibile solo in memoria
    cap_drop:
      - ALL
    cap_add:
      - NET_BIND_SERVICE           # solo se porta < 1024
```

---

## 12. Troubleshooting comune

| Problema | Soluzione |
|---|---|
| `Cannot connect to Docker daemon` | `sudo systemctl start docker` o aggiungi utente al gruppo: `sudo usermod -aG docker $USER` |
| Build lenta / cache non usata | Assicurati che `COPY package*.json ./` sia prima di `COPY . .` |
| `permission denied` su file nel container | Controlla `USER` e `COPY --chown` nel Dockerfile |
| Container esce subito (`Exited 0/1`) | `docker logs container-name` per vedere l'errore |
| Porte non raggiungibili | Verifica `-p host:container` e che l'app ascolti su `0.0.0.0`, non `127.0.0.1` |
| Volume non si aggiorna | Named volume: dati persistono — usa `docker compose down -v` per reset (⚠️ distrugge dati) |
| `depends_on` non basta | Usa `healthcheck` + `condition: service_healthy` per aspettare che il DB sia pronto |
| Immagine troppo grande | Multi-stage build, `.dockerignore`, usa `-alpine`, `npm ci --omit=dev` |

---

## Riferimenti
- Docker docs: https://docs.docker.com
- Docker Compose spec: https://docs.docker.com/compose/compose-file
- Best practice Dockerfile: https://docs.docker.com/develop/develop-images/dockerfile_best-practices
- Docker Scout (security scan): https://docs.docker.com/scout
- GitHub Actions docker/build-push-action: https://github.com/docker/build-push-action
