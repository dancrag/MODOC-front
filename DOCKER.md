# MODOC Frontend - Docker & Cloud Run

Este repositorio (MODOC-front) construye su propia imagen (Angular + Nginx): el contexto de build es la raíz del repositorio.

## 🐳 Ejecución Local con Docker

### Requisitos
- Docker 20.10+
- Docker Compose 2.0+
- El backend ([MODOC-back](https://github.com/dancrag/MODOC-back)) corriendo y publicado en `http://localhost:8080`

### Construir y ejecutar

```bash
# Desde la raíz del repositorio
docker compose up --build

# En background
docker compose up -d --build

# Ver logs
docker compose logs -f

# Detener
docker compose down
```

Sin Compose:

```bash
docker build -t modoc-frontend .
docker run -p 3000:3000 modoc-frontend
```

### Backend
La aplicación llama al backend desde el navegador en `http://localhost:8080` (`/auth` y `/api/ordenes`), así que este compose **no** incluye el backend. Opciones:

- Levantar MySQL y el backend desde MODOC-back: `docker compose up --build mysql backend` (antes copiá `env.example` a `.env` y definí las contraseñas).
- Levantar el stack completo desde MODOC-back (`docker compose up --build`): 3 contenedores, `mysql`, `backend` y este frontend construido desde Git. Ver el `DOCKER.md` de MODOC-back.

El puerto publicado del frontend se puede cambiar con `MODOC_FRONTEND_PORT` (por defecto `3000`).

### Acceso
- **Frontend**: http://localhost:3000

### Persistencia de datos
Los datos (usuarios y órdenes de compra) los guarda el backend, no el frontend.

- **Docker**: la base es MySQL 8.4 y vive en el volumen `modoc-mysql-data` del compose del backend. `docker compose down` y `up` conservan los datos; `docker compose down -v` (en MODOC-back) borra el volumen y deja la base vacía.
- **Local (sin Docker)**: el backend sigue usando H2 en archivo: `./data/modoc` relativo a su directorio de arranque, o la ruta indicada en `MODOC_DB_URL` (por ejemplo `MODOC_DB_URL=jdbc:h2:file:/ruta/modoc`).

---

## ☁️ Despliegue en Cloud Run

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Desde la raíz del repositorio
docker build -t gcr.io/YOUR_PROJECT_ID/modoc-frontend:latest .
docker push gcr.io/YOUR_PROJECT_ID/modoc-frontend:latest

gcloud run deploy modoc-frontend \
  --image gcr.io/YOUR_PROJECT_ID/modoc-frontend:latest \
  --platform managed \
  --region us-central1 \
  --port 3000 \
  --memory 512Mi \
  --allow-unauthenticated
```

Actualizar `nginx.conf` con la URL del backend en Cloud Run:

```nginx
location /api/ {
    proxy_pass https://BACKEND_CLOUD_RUN_URL;
    # ... resto de configuración
}
```

> ⚠️ **Persistencia en Cloud Run**: los contenedores de Cloud Run son efímeros. Si el backend usa una base H2 en archivo, los datos se pierden en cada redeploy y cada instancia nueva arranca vacía. Para producción el backend necesita una base gestionada (por ejemplo Cloud SQL con PostgreSQL).

---

## ✅ Health Checks

- Frontend: `GET http://localhost:3000/health`
