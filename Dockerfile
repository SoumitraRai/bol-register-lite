# Bol-Register Lite: a static site, served by nginx. No build step, no secrets.
FROM nginx:1.27-alpine
COPY index.html /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
# ES modules need the right MIME type (nginx's default map already has .js / .mjs)
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
