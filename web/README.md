# UniTest web

The UniTest front end: React 18, Vite 5 and react-router-dom 6, in plain JavaScript (`.jsx`).
Styling is plain CSS with design tokens: one `.css` file per component or page, no Tailwind and no UI kit.
It talks to the existing UniTest API unchanged.

* What changed from the old multi-page site: [MIGRATION.md](./MIGRATION.md)
* Multi-tenancy and roles on the server: [../SAAS.md](../SAAS.md)

## Run it locally

You need Node 20 or newer and a running UniTest API (see the repository root for the API and its `.env`).

```bash
cd web
npm install
VITE_API_TARGET=http://127.0.0.1:3000 npm run dev   # http://localhost:5173
```

`VITE_API_TARGET` is where the API listens (default `http://127.0.0.1:3000`). The dev server proxies the
same way nginx does, so nothing in the app needs to know the API host:

| Browser asks for | Sent to the API as |
|---|---|
| `/api/auth/*` | `/api/auth/*` (the `/api` prefix is kept, because the API defines auth routes with it) |
| `/api/<anything else>` | `/<anything else>` (the prefix is stripped) |
| `/uploads/*` | `/uploads/*` |

Other scripts: `npm run build` (production build into `dist/`) and `npm run preview`.

## Project structure

```
web/
  index.html                 theme is applied here before first paint (no flash)
  public/favicon.svg
  vercel.json                SPA fallback and API rewrites for Vercel
  src/
    main.jsx                 providers, router
    App.jsx                  routes (every page is lazy-loaded)
    styles/
      tokens.css             colours, radii, spacing, shadows, light and dark values
      global.css             reset, typography, shared primitives (.card, .table, .pill, ...)
    components/
      ui/                    Button, Modal, Toast, Tabs, Skeleton, EmptyState, CommandPalette, ...
      layout/                Navbar, Footer, Sidebar, BottomTabBar, AppShell, PageHeader, AuthShell
      auth/                  sign-in form pieces
      student/ staff/ admin/ feature components (each with its own .css)
    pages/                   one file per route: Splash, Landing, Login, Signup, NotFound,
                             student/, staff/, admin/, platform/
    context/                 Auth, Theme, Student, Staff
    hooks/                   useFetch, useAutoRefresh, useReveal, useCountUp, useMediaQuery, ...
    services/                api.js re-exports authApi, studentApi, staffApi, adminApi, platformApi
    data/navigation.js       sidebar and bottom-tab items per role, with the permission each needs
```

### Routes

| Path | Who | Notes |
|---|---|---|
| `/` | everyone | splash, shown once per browser tab |
| `/landing` | everyone | public product page |
| `/login`, `/login/student`, `/login/staff`, `/login/admin` | everyone | `/login` works out the role itself |
| `/signup` | everyone | only works when the server has `ALLOW_SELF_SIGNUP=true` |
| `/student`, `/student/results`, `/student/messages`, `/student/profile` | students | |
| `/staff`, `/staff/tracker`, `/staff/records`, `/staff/ppt`, `/staff/marks`, `/staff/grade/:id` | teachers | |
| `/admin`, `/admin/staff`, `/admin/assignments`, `/admin/passwords`, `/admin/roles`, `/admin/operations` | admins and owners | each page and tab is hidden unless the person holds the permission |
| `/platform/login`, `/platform` | platform operator | |

Hiding things in the UI is only a courtesy. The API checks every permission itself.

## Change the brand colour

Everything is driven by tokens in `src/styles/tokens.css`. Edit these and the whole app follows,
light and dark:

```css
:root {
  --accent: #0E7C66;          /* buttons, links, focus rings */
  --accent-strong: #0B6B57;   /* hover and pressed */
  --accent-soft: #E3F5EE;     /* active nav item, soft badges */
  --accent-text: #0B6B57;     /* accent used as text on light surfaces */
  --on-accent: #FFFFFF;       /* text on top of --accent */
  --accent-on-dark: #5FD3A8;  /* accent on always-dark surfaces (toasts, call-to-action band) */
}
[data-theme='dark'] { --accent-text: #5FD3A8; --accent-soft: rgba(95, 211, 168, 0.12); /* ... */ }
```

Two files hold the colour outside the stylesheet and need the same edit by hand:
`index.html` (`<meta name="theme-color">`) and `public/favicon.svg` (the `fill` on the rounded square).
Check contrast after a change: `--on-accent` on `--accent`, and `--accent-text` on `--bg`, should both be at least 4.5:1.

## Deploy

The API is a separate service and is not part of the front end build. Both options below send
`/api/*` to it with the same prefix rule as the table above.

### Docker and nginx (the bundled stack)

`nginx/Dockerfile` is multi-stage: Node builds the app, then nginx serves the result and proxies the API.

```bash
# from the repository root
docker compose build unitest-web
docker compose up -d
```

What `nginx/default.conf` does:

* `/assets/*` is cached for a year (file names are hashed); `index.html` is never cached, so a new deploy is picked up at once.
* Any other path falls back to `/index.html` (`try_files $uri $uri/ /index.html`), so deep links such as `/admin/roles` work on refresh.
* `/api/auth/` goes to the API with its prefix, other `/api/` paths with it stripped, `/uploads/` is served from the shared volume.
* Old `.html` bookmarks (`/login.html`, `/staff-dashboard.html`, ...) redirect to the matching new route.

The container expects the API at `unitest-api:3000`; change the two `proxy_pass` lines if yours differs.

### Vercel

1. Import the repository and set the **Root Directory** to `web`. Vercel reads `web/vercel.json` for the build command, output folder and rewrites.
2. In `web/vercel.json`, replace `YOUR-API-HOST` (three places) with the public URL of your API, for example `https://api.example.com`.
3. Deploy. Rewrites keep the browser on one origin, so no CORS setup is needed.

Vercel only hosts the front end. Keep the API, Postgres, Redis and the uploads volume on your own infrastructure.
File links (`/api/files/<name>?token=...`) go through the same rewrite. Uploads of many large photos also pass through it; this has not been load-tested on Vercel, so for upload-heavy use prefer the nginx stack.

## Accessibility and motion

Signed-in pages have a skip link. Everywhere there are visible focus rings, focus trapping in dialogs and arrow-key navigation in tabs.
Touch targets are at least 44px on phones. Dark mode follows the system setting until a person picks one.
Animations (fade-up on scroll, count-up, card lift, press scale) are switched off when the system asks for reduced motion.
