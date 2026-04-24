# City Pulse Hackathon

City Pulse is a municipal messaging platform built for the CoW-Innovate hackathon. The system enables city administrators to compose and distribute notifications across multiple channels while citizens can view delivered messages in a mobile-style inbox.

## Project Overview

City Pulse is designed as a three-part application:

- **Admin UI** — a React/Vite dashboard for composing notifications, selecting departments, categories, locations, and priorities, and sending messages to targeted audiences.
- **Client UI** — a React/Vite citizen interface for viewing the notification feed, filtering messages, and interacting with received alerts.
- **Backend API** — an Express server that proxies requests to the hackathon API, handles notification orchestration, and keeps API keys secure.

## Tech Stack

- **Frontend**
  - React 18
  - Vite 5
  - Separate admin and client apps
- **Backend**
  - Node.js
  - Express 4
  - dotenv for environment configuration
  - cors for cross-origin frontend access
- **Data / Storage**
  - MySQL via `mysql2`
  - `bcrypt` for password hashing in the server
- **Developer Tooling**
  - `concurrently` for running all workspaces together from the root package
- **External Integration**
  - Hackathon REST API proxy via custom backend wrapper

## Architecture

The project uses a multi-app architecture with three independent folders and one root orchestration package:

- `admin/` — admin dashboard source code and Vite app
- `client/` — citizen-facing source code and Vite app
- `server/` — Express backend with API routes and helper services
- root package with `npm run install-all` and `npm run dev`

### How the pieces connect

- The **admin** and **client** apps run locally via Vite on separate ports (`5174` and `5175`).
- Both frontends communicate with the **backend server** on `http://localhost:5000`.
- The backend acts as a **proxy** to the upstream hackathon API, adding security and normalization.
- Notification payloads from the admin UI are processed through a local `POST /send` endpoint that resolves recipients and forwards the message data.
- The backend also exposes notification and client routes that mirror the upstream API endpoints.

## Project Structure

```text
city_pulse_hackathon/
├── admin/                     # Admin React app
│   ├── package.json
│   └── src/
│       ├── api/citypulse.js   # Admin API wrapper
│       ├── components/        # Admin UI components
│       └── pages/             # Admin pages
├── client/                    # Citizen React app
│   ├── package.json
│   └── src/
│       ├── api/citypulse.js   # Client API wrapper
│       ├── components/        # Client UI components
│       └── pages/             # Client pages
├── server/                    # Express backend
│   ├── package.json
│   ├── index.js              # App entrypoint
│   ├── routes/               # Express route handlers
│   └── services/             # Backend helper modules
├── package.json              # Root scripts + concurrently
├── .env.example              # Environment variable template
└── README.md
```

## Key Features

- Multi-channel notification delivery: SMS, email, portal, push
- Audience targeting by township, street, or individual
- Admin compose interface with department/category/location/priority metadata
- Backend proxy for secure API key handling
- Client notification feed and inbox experience
- MySQL-backed user registration with hashed passwords
- Centralized route helpers for notifications and client operations

## Additional Recommended Features

These are good enhancements for documentation or future development:

- Real-time push notifications with WebSockets
- User authentication and role-based access control (admin vs citizen)
- Notification history and analytics dashboard
- Message scheduling and draft saving
- Bulk audience import from CSV or spreadsheet
- Audit logging for sent notifications and user changes
- Deep filtering by department, category, priority, and location
- Multi-language support for citizen alerts

## Setup

### 1. Install dependencies

```bash
npm run install-all
```

### 2. Configure environment

Copy `.env.example` to `.env` and set:

- `HACKATHON_API_BASE_URL`
- `HACKATHON_API_KEY`
- `PORT` (optional; default 5000)
- `VITE_API_BASE_URL` (optional)

### 3. Start the project

```bash
npm run dev
```

This runs:
- `admin` on `http://localhost:5174`
- `client` on `http://localhost:5175`
- `server` on `http://localhost:5000`

## Backend Routes

The server exposes the following local endpoints:

- `POST /send` — orchestrate and send notifications
- `GET /notifications` — fetch notifications
- `GET /notifications/client/:id` — fetch notifications for a client
- `GET /notifications/item/:id` — fetch notification details
- `GET /notifications/read/:id` — mark a notification read
- `GET /notifications/unread/:id` — mark a notification unread
- `POST /notifications/create` — create a notification
- `GET /notifications/townships` — list townships
- `GET /notifications/streets/:township` — list streets for township
- `GET /notifications/townshipclients/:township` — get clients by township
- `GET /notifications/streetclients/:street/:township` — get clients by street
- `POST /clients/create` — create a client
- `POST /clients/update` — update a client
- `GET /clients` — list clients
- `GET /clients/:id` — get a single client

## Environment Variables

Required:

- `HACKATHON_API_BASE_URL` — upstream hackathon API URL
- `HACKATHON_API_KEY` — API key for hackathon endpoints

Optional:

- `PORT` — backend listener port (default 5000)
- `VITE_API_BASE_URL` — frontend proxy base URL if needed

## Notes for Documentation

- The project is intentionally split into three workspaces for admin, client, and backend.
- The backend server is the secure bridge to the hackathon API.
- Both frontend apps are built with React and Vite, but they run independently.

## Current Status

- Admin and client React apps scaffolded
- Backend Express server implemented
- API wrapping and request proxying in place
- Notification create/send flow supported
- MySQL helper and local user registration support available

## Recommended README Match

This README now matches the actual stack used in the project:
- React + Vite frontend apps
- Node.js + Express backend
- MySQL with `mysql2`
- `bcrypt` password hashing
- `dotenv`, `cors`, and `concurrently`

Feel free to use this README text directly in your documentation section.
