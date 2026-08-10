const { JWT } = require("google-auth-library");
const cors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"GET,DELETE,OPTIONS", "Access-Control-Allow-Headers":"Content-Type" };
async function tokenFor(scope){
  const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT);
  const jwt = new JWT({ email: creds.client_email, key: creds.private_key, scopes:[scope] });
  const { token } = await jwt.getAccessToken();
  return token;
}
exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode:204, headers:cors, body:"" };
  const q = event.queryStringParameters || {};
  const id = q.id;
  if (!id) return { statusCode:400, headers:cors, body:"missing id" };
  try {
    if (event.httpMethod === "DELETE") {
      const token = await tokenFor("https://www.googleapis.com/auth/drive");
      await fetch(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`, { method:"DELETE", headers:{ Authorization:`Bearer ${token}` }});
      return { statusCode:200, headers:cors, body:"ok" };
    }
    const token = await tokenFor("https://www.googleapis.com/auth/drive.readonly");
    const mr = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=name,mimeType&supportsAllDrives=true`, { headers:{ Authorization:`Bearer ${token}` }});
    const meta = await mr.json();
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers:{ Authorization:`Bearer ${token}` }});
    if (!r.ok) { const t = await r.text(); return { statusCode:r.status, headers:cors, body:t }; }
    const buf = Buffer.from(await r.arrayBuffer());
    const dl = q.download === "1";
    const name = q.name || meta.name || "model.glb";
    return { statusCode:200, isBase64Encoded:true, body: buf.toString("base64"),
      headers:{ ...cors, "Content-Type": meta.mimeType || "application/octet-stream",
        ...(dl ? { "Content-Disposition":`attachment; filename="${encodeURIComponent(name)}"` } : {}),
        "Cache-Control":"public, max-age=300" } };
  } catch (e) { return { statusCode:500, headers:cors, body: JSON.stringify({ error:e.message }) }; }
};
