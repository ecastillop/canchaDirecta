# ============================================================================
# Frontend Angular - multi-stage (build Node -> Nginx).
# Requiere el proyecto CLI `canchadirecta-frontend` dentro de frontend/.
# ============================================================================
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build -- --configuration production

# Imagen base actualizada (parches OpenSSL/Brotli) y paquetes al dia.
# Nota: el master de nginx requiere root para escuchar en :80; los workers corren
# como usuario `nginx`. El hallazgo DS-0002 (USER no-root) se documenta como riesgo
# aceptado; para eliminarlo habria que migrar a nginx-unprivileged en :8080.
FROM nginx:1.29-alpine
RUN apk upgrade --no-cache
# Angular 22 emite el build en dist/<proyecto>/browser
COPY --from=build /app/dist/canchadirecta-frontend/browser/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
