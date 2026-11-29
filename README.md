# Neukey

An open-source, self-hostable study workspace combining an interactive **knowledge map**, **rich-text notes**, an **AI Socratic tutor**, and **FSRS-scheduled flashcards**.

> [!NOTE]
> **Disclaimer:** This is a vibecoded project (built primarily with AI-assisted coding). Expect rough edges and breaking changes—review the code and configuration before relying on it in production.

## Features

- **Knowledge Map**: Organize subjects into hierarchical key points with an interactive graph view and AI-assisted topic breakdown.
- **Rich-Text Notes**: Tiptap editor with code highlighting, KaTeX math (`$...$` / `$$...$$`), task lists, images, and links.
- **AI Tutor (Teach)**: Bloom's taxonomy-guided tutoring sessions with streaming replies, quoted follow-ups, web search grounding, and session checkpoints.
- **Spaced-Repetition Flashcards (FSRS)**:
  - Card types: Basic, Basic & Reversed, Reversed only, Optional reverse, Type-in, Cloze (`{{c1::...}}`), and Multiple choice.
  - Rich-text cards with formatting, code blocks, links, images, and KaTeX math.
  - AI flashcard generation from notes, teaching records, and sub-points, plus fact-checking.
  - Subject-level review queue, forecast, and retention stats.
- **Auth & Sessions**: JWT + rotating refresh-token families, active device tracking with per-device sign-out, light/dark mode, and optional `ALLOW_SIGNUPS=false` for private self-hosting.

## Tech Stack

- **Frontend (`app/`)**: Vike, React 19, TypeScript, Tailwind CSS v4, TanStack Query, Zustand, Tiptap
- **Backend (`backend/`)**: Bun, Hono, Awilix, Drizzle ORM, PostgreSQL, `ts-fsrs`

## Quickstart (Docker Compose)

The fastest way to self-host Neukey (PostgreSQL + Backend + Frontend) is with Docker Compose:

```bash
cp .env.example .env
# Edit .env and set strong random values for JWT_SECRET and AI_KEY_SECRET:
#   openssl rand -base64 48
# If hosting on a domain or custom port, also set:
#   VITE_API_URL=https://api.neukey.example.com
#   CORS_ORIGIN=https://neukey.example.com
docker compose up -d --build
```

Open `http://localhost:3000` (or your configured domain) and create your account. Keep `ALLOW_SIGNUPS=true` for this first startup—registrations are blocked unconditionally when `ALLOW_SIGNUPS=false`, even if no users exist yet. The **first user to sign up** becomes the workspace admin and can configure AI providers and web search in **Settings**. Once your account is created, set `ALLOW_SIGNUPS=false` in `.env` and run `docker compose up -d` to recreate `backend` with registrations disabled.

> [!TIP]
> `app` (`APP_PORT`, default `3000`) and `backend` (`BACKEND_PORT`, default `4000`) are exposed as separate services, while `postgres` stays internal to the Docker network. The browser calls `VITE_API_URL` directly (baked into `app` at build time). If you put a reverse proxy (Nginx, Caddy, Traefik) in front of Neukey:
> - Route your app domain (e.g. `neukey.example.com`) to `app:3000` (or `127.0.0.1:3000`).
> - Route a separate API domain (e.g. `api.neukey.example.com`) to `backend:4000` (or `127.0.0.1:4000`), and disable response buffering (e.g. `proxy_buffering off;` in Nginx) so SSE streaming works cleanly.
> - Set `VITE_API_URL` to the API domain and `CORS_ORIGIN` to the app domain in `.env`, then rebuild `app` (`docker compose up -d --build`).

### Reverse Proxy (Nginx)

1. Point both DNS records (`neukey.example.com` and `api.neukey.example.com`) to your server, and set `.env`:

```dotenv
VITE_API_URL=https://api.neukey.example.com
CORS_ORIGIN=https://neukey.example.com
```

2. Create an Nginx config (e.g. `/etc/nginx/sites-available/neukey.conf`):

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name neukey.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name api.neukey.example.com;

    client_max_body_size 4m;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";

        # Required for SSE streaming (Teach, Expand, Flashcard generation)
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 180s;
        proxy_send_timeout 180s;
    }
}
```

3. Enable the site, issue TLS certificates with Certbot, and rebuild `app`:

```bash
sudo ln -s /etc/nginx/sites-available/neukey.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d neukey.example.com -d api.neukey.example.com
docker compose up -d --build
```

### Updating & Backups

```bash
# Update to latest
git pull && docker compose up -d --build

# Back up PostgreSQL
docker exec neukey-postgres pg_dump -U neukey neukey > neukey-backup.sql
```

## Quickstart (Local Development)

### Prerequisites

- [Bun](https://bun.sh/) (`>= 1.3`)
- [Docker](https://www.docker.com/) (for PostgreSQL) or a running PostgreSQL instance

### 1. Start PostgreSQL

```bash
cd backend
docker compose up -d
```

### 2. Configure & run the backend

```bash
cd backend
cp .env.example .env
# Edit .env and set strong random values for JWT_SECRET and AI_KEY_SECRET:
#   openssl rand -base64 48
bun install
bun run db:migrate
bun run dev
```

The API server runs at `http://localhost:4000` (health check: `GET /health`).

### 3. Configure & run the frontend

```bash
cd app
# Optional: cp .env.example .env  (only needed if the backend isn't at http://localhost:4000)
bun install
bun run dev
```

Open `http://localhost:3000` and create your account. The **first user to sign up** becomes the workspace admin and can configure AI providers and web search in **Settings**.

## Environment Variables

### Docker Compose (root `.env`)

In addition to the backend variables below, the root `.env` accepts:

| Variable | Default | Description |
| --- | --- | --- |
| `POSTGRES_USER` | `neukey` | PostgreSQL username (change before first boot) |
| `POSTGRES_PASSWORD` | `neukey` | PostgreSQL password (change before first boot) |
| `POSTGRES_DB` | `neukey` | PostgreSQL database name |
| `APP_PORT` | `3000` | Host port mapped to the frontend container |
| `BACKEND_PORT` | `4000` | Host port mapped to the backend container |
| `VITE_API_URL` | `http://localhost:4000` | Browser-accessible backend URL baked into `app` at build time |

### Backend (`backend/.env` or root `.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4000` | Backend HTTP port |
| `DATABASE_URL` | — | PostgreSQL connection string |
| `JWT_SECRET` | — | At least 32 characters (`openssl rand -base64 48`) |
| `AI_KEY_SECRET` | — | At least 32 characters; encrypts stored AI provider keys |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated list of allowed frontend origins (with scheme, e.g. `https://neukey.example.com,http://localhost:3000`) |
| `ALLOW_SIGNUPS` | `true` | Must be `true` to register the first account; set to `false` (or `0`) afterwards and run `docker compose up -d` |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | Access token lifetime in seconds |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Refresh token lifetime in days |
| `LLM_PROVIDER` | `user` | `user` (configured providers) or `mock` (canned replies for dev/tests) |
| `LLM_MAX_TOKENS` | `2048` | Max output tokens per LLM call |
| `LLM_TIMEOUT_SECONDS` | `120` | Request timeout for LLM calls |

## Verification

```bash
# Backend typecheck & tests
cd backend && bun run typecheck && bun test

# Frontend typecheck & production build
cd app && bunx tsc --noEmit && bun run build
```
