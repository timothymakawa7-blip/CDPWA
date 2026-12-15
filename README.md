# Tiba Oncology

A locally hosted cancer care demonstration for Kenyan healthcare institutions. The patient, oncologist, and administrator portals share a persistent SQLite database. The seeded people, hospitals, credentials, ratings, documents, and clinical entries are fictional. Use fictional information when adding records.

## Start on Windows

Install [Node.js 24 LTS](https://nodejs.org/en/download) and open PowerShell in `E:\CDPWA`. Run these commands in order.

```powershell
npm.cmd ci
npm.cmd run db:init
npm.cmd run db:seed
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:4173 in a browser. The app uses one Node process and requires internet for the initial dependency installation. Signing in and running the demonstration use local files and the local database. The SQLite file, sessions, and uploads are stored under `data/` by default.

## Demo sign-ins

The sign-in page also provides one-click access to the three main demo accounts. Miriam Masambu and Dr. Amani Ndule use the demo password `87654321`. The remaining accounts in the table use `TibaDemo!2026`.

| Role | Email | Starting state |
| --- | --- | --- |
| Patient | `patient@sys` | Miriam Masambu with a primary oncologist, upcoming visit, and shared chart |
| Oncologist | `doc@sys` | Dr. Amani Ndule, demo verified, with one pending primary request |
| Administrator | `admin@tiba.example` | Zuri Nare with account oversight and credential review access |
| Oncologist awaiting review | `pending@tiba.example` | Dr. Sifa Rabala, pending demo review |
| Alternate oncologist | `nyambura@tiba.example` | Dr. Tunu Nyambura, demo verified |
| Alternate oncologist | `bara@tiba.example` | Dr. Kito Bara, demo verified |
| Second patient | `baraka@tiba.example` | Baraka Temba with a pending request and chart sharing off |

Use separate browser profiles or an InPrivate window to operate two roles at once. Tabs in the same browser profile share a session cookie.

## Commands

| Command | Purpose |
| --- | --- |
| `npm.cmd ci` | Install the locked dependencies |
| `npm.cmd run db:init` | Apply versioned migrations to the configured database |
| `npm.cmd run db:seed` | Add fictional fixtures once |
| `npm.cmd run dev` | Start Express with Vite middleware for development |
| `npm.cmd run build` | Type-check the project and build the frontend |
| `npm.cmd start` | Serve the built frontend and API |
| `npm.cmd test` | Run isolated HTTP and database integration tests |
| `npm.cmd run reset-demo-data -- --yes` | Replace all accounts, uploads, sessions, and activity in the seeded demo database |

Stop the local server with Ctrl+C before resetting. The reset command also refreshes seed appointment dates. The seed and reset commands decline to replace an existing database with accounts that was never seeded by the demo.

## Optional Wi-Fi access

Loopback is the default. For a fictional-data presentation on a trusted private Wi-Fi network, copy `.env.example` to `.env`, set `HOST=0.0.0.0`, and restart with `npm.cmd start`. Run `ipconfig` to locate the presenter computer’s Wi-Fi IPv4 address. On another device, open `http://<Wi-Fi IPv4 address>:4173`. If Windows prompts for firewall access, limit it to private networks. Wi-Fi clients may be isolated by the router or organization. Return `HOST` to `127.0.0.1` after the presentation.

The built-in server uses HTTP. The LAN mode sends demo traffic without transport encryption. Keep the demonstration on a private network with fictional data. See [configuration](.env.example) for the other environment options.

## Documentation

- [Guided hospital demonstration](docs/DEMO.md)
- [Architecture and implementation plan](docs/ARCHITECTURE.md)
- [Known limitations and production considerations](docs/PRODUCTION.md)
