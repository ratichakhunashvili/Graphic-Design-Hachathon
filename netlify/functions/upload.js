const { JWT } = require("google-auth-library");
const cors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"POST,OPTIONS", "Access-Control-Allow-Headers":"Content-Type" };

async function tokenFor(scope){
  const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT);
  const jwt = new JWT({ email: creds.client_email, key: creds.private_key, scopes:[scope] });
  const { token } = await jwt.getAccessToken();
  return token;
}
async function ensureFolder(token, parent, name){
  const safe = String(name).replace(/'/g, "\\'");
  const q = `name='${safe}' and mimeType='application/vnd.google-apps.folder' and '${parent}' in parents and trashed=false`;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`, { headers:{ Authorization:`Bearer ${token}` }});
  const d = await r.json();
  if (d.files && d.files.length) return d.files[0].id;
  const c = await fetch("https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true", {
    method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" },
    body: JSON.stringify({ name, mimeType:"application/vnd.google-apps.folder", parents:[parent] }) });
  const cd = await c.json();
  return cd.id;
}
exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode:204, headers:cors, body:"" };
  if (event.httpMethod !== "POST") return { statusCode:405, headers:cors, body:"Method not allowed" };
  try {
    const q = event.queryStringParameters || {};
    const team = q.team || "Unknown";
    const name = q.name || "model.glb";
    const mime = q.mime || "application/octet-stream";
    const parent = process.env.DRIVE_FOLDER_ID;
    if (!process.env.GOOGLE_SERVICE_ACCOUNT || !parent)
      return { statusCode:500, headers:cors, body: JSON.stringify({ error:"Missing GOOGLE_SERVICE_ACCOUNT or DRIVE_FOLDER_ID env var" }) };
    const token = await tokenFor("https://www.googleapis.com/auth/drive");
    const folderId = await ensureFolder(token, parent, team);
    const bytes = Buffer.from(event.body || "", event.isBase64Encoded ? "base64" : "utf8");
    const boundary = "sw" + Date.now();
    const meta = { name, parents:[folderId], mimeType: mime };
    const pre = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`;
    const post = `\r\n--${boundary}--`;
    const body = Buffer.concat([ Buffer.from(pre,"utf8"), bytes, Buffer.from(post,"utf8") ]);
    const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true", {
      method:"POST", headers:{ Authorization:`Bearer ${token}`, "Content-Type":`multipart/related; boundary=${boundary}` }, body });
    const data = await res.json();
    if (!res.ok) return { statusCode:502, headers:cors, body: JSON.stringify({ error: (data && data.error && data.error.message) || "Drive upload failed" }) };
    return { statusCode:200, headers:{ ...cors, "Content-Type":"application/json" }, body: JSON.stringify({ fileId:data.id, folderId }) };
  } catch (e) { return { statusCode:500, headers:cors, body: JSON.stringify({ error:e.message }) }; }
};
