# SkillWill Hackathon — Firebase Auth + Supabase Storage

Firebase = login + database (teams, scores, announcements).
Supabase = file storage (uploaded 3D projects + every version).
No credit card anywhere. Files upload straight from the browser (no size-limit function).

============================================================
SETUP (all free, no card)
============================================================

## 1. Firebase (you mostly did this)
- Authentication → Sign-in method → Email/Password = ENABLED.
- Firestore → create DB → Rules tab → paste firestore.rules → Publish.
- ADMIN LOGIN: you do NOT need to create the admin by hand anymore.
  The first time you log in on the ადმინი screen with
      user: ratichakhunashvili   pass: 01024072661
  the app creates that admin account automatically. (Do this once, before students.)

## 2. Supabase (the file storage — no card)
1. supabase.com → sign up → New project (pick an EU region, e.g. Frankfurt). Wait ~2 min.
2. Left sidebar → Storage → New bucket → name it exactly `models` → toggle **Public** ON → Create.
3. Storage → Policies → on the `models` bucket click **New policy** →
   "For full customization" → allow operations **SELECT, INSERT, UPDATE, DELETE**
   for target roles **anon** and **authenticated** (a permissive policy).
   (Simplest: use the template "Enable access to everyone".)
   This lets the site upload/read files. Firebase still guards who's logged in.
4. Project Settings (gear) → API → copy these two:
      Project URL         → e.g. https://abcd1234.supabase.co
      anon public key     → long token labelled "anon" / "public"
5. Paste both into **src/supabase.js** (SUPABASE_URL and SUPABASE_ANON_KEY),
   commit/push. They're safe to expose (like the Firebase config).

## 3. Deploy
Push to GitHub → Netlify auto-deploys (netlify.toml included), or drag the built `dist`.

============================================================
WHAT IT DOES
============================================================
- Student registers (username+password, team name, members, goody/photo avatar).
  Lands in the **portal**: their own project card + a scrollable feed of ALL teams' work.
- Upload a 3D file in **any format**. .glb/.gltf preview live in 3D; other formats show
  as a downloadable file. "Update file" adds a new version — **every version is kept**
  (see "ვერსიების ისტორია") so progress is visible.
- Admin (ratichakhunashvili / 01024072661): feed of all teams, open any project, switch
  between versions, **download any version**, inspect in 3D, grade the 5 criteria (/25),
  leaderboard, delete, and broadcast announcements (students hear a goofy sound).

## Limits (free tiers)
- Supabase free: 1 GB total storage, 50 MB per file, and the project auto-pauses after
  7 days idle (just open the Supabase dashboard to wake it before the event).
- Every saved version counts toward the 1 GB — fine for a hackathon; clear old teams after.

## Note
The Supabase storage policy in step 2.3 is permissive (anyone with the anon key can write).
Fine for a short private event; before any wider use, lock it down. Ask me and I'll tighten it.
