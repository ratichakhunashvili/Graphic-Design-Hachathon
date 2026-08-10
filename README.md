# SkillWill Hackathon — Firebase Auth + Google Drive storage

React + Vite. Firebase Auth (login) + Firestore (profiles/teams/scores/announcements).
Files (.glb / .blend) are stored in YOUR Google Drive folder via two Netlify Functions
(a service account does the uploading). Realtime announcements with a goofy sound.

============================================================
DEPLOY — STEP BY STEP
============================================================

## A. One-time Firebase (Auth + database, both free, no card)
1. Console → Authentication → Sign-in method → enable **Email/Password**.
2. Console → Authentication → Users → **Add user**:
      email: ratichakhunashvili@skillwill.app   password: 01024072661
   (This is the admin. Students create themselves in the app.)
3. Console → Firestore Database → create it. Rules tab → paste firestore.rules → Publish.

## B. Google Drive side (already done by you)
- Service account created; JSON key downloaded (kept safe, NOT in this repo).
- Drive API enabled.
- Folder 1pp4v5XQQ9g_vLpsEK_B-xHAuj9lkPnOp shared with
  drive-uploader@hackathon-f160f.iam.gserviceaccount.com as Editor.

## C. Put the site on Netlify
1. Push this folder to GitHub → Netlify → Add new site → Import from Git
   (or: `npm i -g netlify-cli && netlify deploy --prod`).
   netlify.toml already sets build=`npm run build`, publish=`dist`, functions=`netlify/functions`.

## D. Add the two environment variables in Netlify  ← THE KEY STEP
Netlify → Site settings → Environment variables → Add:
  1. Key:  GOOGLE_SERVICE_ACCOUNT
     Value: open your downloaded JSON key file, copy the WHOLE thing, paste it as the value.
            (One variable holding the entire JSON. This is the only place the key lives —
             never in the code, never in git, never in chat.)
  2. Key:  DRIVE_FOLDER_ID
     Value: 1pp4v5XQQ9g_vLpsEK_B-xHAuj9lkPnOp
Then Deploys → Trigger deploy → Clear cache and deploy (so the functions pick up the vars).

============================================================
TEST IT
============================================================
1. Open the site → სტუდენტი → რეგისტრაცია. Make a team, upload a small .glb (< 6 MB).
2. Success = a folder named after the team appears inside your Drive folder, with the
   .glb inside it, and the model shows in the dashboard's 3D viewer.
3. Log in as admin (ratichakhunashvili / 01024072661) → the team is in the feed →
   open it, grade it, download the .glb, or delete it. Send an announcement → the
   student page dings with a goofy sound.

============================================================
LIMITS / NOTES (important)
============================================================
- **6 MB per file.** Netlify Functions cap the payload, so keep each .glb (and .blend)
  under ~6 MB. In Blender's glTF export use **Draco compression** and 2K textures —
  a campus model fits easily. Bigger files need a resumable-upload upgrade (ask me).
- **Local dev:** `npm run dev` serves the UI but NOT the Drive functions. To test
  uploads locally use `npm i -g netlify-cli` then `netlify dev` (it runs the functions),
  with the two env vars in a local `.env` (see .env.example).
- **Security to harden before wide use:** the upload function is currently open (anyone
  who finds the URL could POST to it). Fine for a short private event; before real launch
  we should verify the caller's Firebase login inside the function. Ask me to add it.
- Firestore rules already stop students from grading themselves; only the admin account
  can grade/delete/announce.

Defaults chosen: username login, random goofy sound, optional .blend slot. Say the word to change.
