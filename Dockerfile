# Dockerfile para frontend Angular
FROM node:20-alpine AS builder

WORKDIR /app

# Copiar archivos de dependencias
COPY modoc-frontend/package*.json ./

# Instalar dependencias
RUN npm ci

# Copiar código fuente
COPY modoc-frontend/ .

# Compilar
RUN npm run build

# Imagen final con nginx
FROM nginx:alpine

# Copiar configuración nginx (antes de los archivos estáticos)
COPY modoc-frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Copiar build de Angular
COPY --from=builder /app/dist/modoc-frontend/browser /usr/share/nginx/html

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
