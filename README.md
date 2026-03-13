# DineHub

Restaurant ordering platform. Restaurants publish menus; customers order for delivery or dine-in.

## Quick start

### Development

```bash
npm run install:all     # install backend + frontend deps
cp backend/.env.example backend/.env
npm run dev             # backend on :3001, frontend on :5173
```

Open http://localhost:5173

### Production (Docker)

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

Open http://localhost:8080

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run both servers in watch mode |
| `npm run build` | Compile backend TS + bundle frontend |
| `npm run start` | Run compiled backend (requires `build` first) |
| `npm run test` | Run all tests (backend + frontend) |
| `npm run lint` | Type-check both packages |
| `npm run docker:up` | Build & start via Docker Compose |
| `npm run docker:down` | Stop containers |

## Project structure

```
backend/    Express + TypeScript + SQLite
frontend/   React + TypeScript + Vite
docs/       Architecture decisions
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design rationale.

## Features

- **Auth** — bcrypt-hashed passwords, JWT sessions, role-based access (customer / restaurant)
- **Menu CRUD** — restaurant owners manage items, toggle availability, organize by category
- **Order CRUD** — customers place, edit (while pending), cancel, and delete orders
- **Delivery** — provide an address
- **Dine-in** — provide a table number, *or* get an auto-generated **check-in code** to show staff
- **Restaurant dashboard** — incoming orders with status progression (pending → confirmed → preparing → ready → completed)
