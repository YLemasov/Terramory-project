# Terramory

A world map where people pin their memories to the places where they happened.
University course project (UFCE4W-30-2 Web Development and User Experience).
The design and implementation are described in the report.

## Requirements

- **Node.js 22.12 or newer** (LTS 22 or 24) with npm. Check with `node -v`.
- **Internet access** during `npm install` and while the app runs (map tiles, address search, story translation).

No accounts, API keys, Docker, database server, Visual Studio or Python are needed.
The database is a local SQLite file created by the setup command.

## Run

Windows PowerShell (tested on a fresh clone with Windows 10, Node.js 24):

```powershell
git clone https://github.com/YLemasov/Terramory-project.git
cd Terramory-project
npm install                    # about 1 minute
Copy-Item .env.example .env    # the defaults work as they are
npm run setup                  # creates the database with demo data
npm run dev                    # then open http://localhost:3000
```

On macOS / Linux use `cp .env.example .env` instead of `Copy-Item`.

Production build instead of the development server: `npm run build`, then `npm start`.

## Demo accounts

Password for all of them: **`demo-password-123`**

| Email | Role |
|---|---|
| `demo@terramory.local` | user with public and private memories |
| `moderator@terramory.local` | administrator (reports at `/admin/reports`) |

You can also register a new account on the site.

## Optional API keys

Everything works without keys: address search uses the public Photon service
and story translation uses the public MyMemory service. For better quality
you can put free keys into `.env` (they stay on the server and are never committed):

| Variable | Service |
|---|---|
| `GEOAPIFY_API_KEY` | Address search, [Geoapify](https://myprojects.geoapify.com/) |
| `DEEPL_API_KEY` | Story translation, [DeepL API Free](https://www.deepl.com/your-account/keys) |

## If something goes wrong

- *"running scripts is disabled on this system"*: use `npm.cmd` instead of `npm`, or run
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
- *Port 3000 is busy*: `npm run dev -- -p 3001` and open http://localhost:3001.
- *Fresh demo data*: `npm run db:reset`.

## Tests

```powershell
npm test                           # unit and integration tests
npx playwright install chromium    # once
npm run test:e2e                   # browser tests (needs npm run setup first)
```
