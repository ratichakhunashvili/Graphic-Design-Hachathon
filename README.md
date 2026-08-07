# SkillWill Hackathon — site

React + Vite. 3D model viewing via three.js, icons via lucide-react,
styling via Tailwind (CDN) + inline brand tokens, Georgian via Noto Sans Georgian.

## Run locally
    npm install
    npm run dev        # http://localhost:5173

## Build
    npm run build      # outputs static site to ./dist
    npm run preview    # preview the production build

## Deploy to Netlify — pick one

### A. Drag & drop (no terminal, fastest)
1. npm install && npm run build
2. Go to https://app.netlify.com/drop
3. Drag the ./dist FOLDER onto the page. Done — you get a live URL.

### B. Git-connected (auto-deploy on every push) — recommended
1. Push this folder to a GitHub repo.
2. Netlify → Add new site → Import from Git → pick the repo.
3. Build command: npm run build   Publish directory: dist
   (netlify.toml already sets this, including SPA redirects.)

### C. Netlify CLI
    npm i -g netlify-cli
    netlify deploy --prod        # choose ./dist as publish dir

## IMPORTANT — this is the frontend prototype
State lives in the browser only, so it resets on refresh and does NOT sync
across devices. Before the event, add a backend:

- Supabase Auth        → student + admin login (move the admin password OFF the client)
- Supabase Postgres    → teams, members, scores, announcements
- Supabase Storage     → uploaded .glb files (50 MB/file cap on the free plan)
- Supabase Realtime    → push announcements to all students instantly

On Netlify, put the Supabase URL + anon key in Site settings → Environment variables
(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) and read them via import.meta.env.
