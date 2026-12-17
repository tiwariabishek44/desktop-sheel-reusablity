const required = [
  "CLOUDFLARE_ACCOUNT_ID",
  "CONTROL_D1_DATABASE_ID",
  "CLOUDFLARE_API_TOKEN",
  "FIREBASE_PLATFORM_ADMIN_UID",
  "PLATFORM_ADMIN_DISPLAY_NAME",
];

if (required.some((key) => !process.env[key])) {
  throw new Error("Missing platform-administrator bootstrap configuration.");
}

const uid = process.env.FIREBASE_PLATFORM_ADMIN_UID.trim();
const displayName = process.env.PLATFORM_ADMIN_DISPLAY_NAME.trim();
if (!uid || uid.length > 128 || !displayName || displayName.length > 140) {
  throw new Error("Platform-administrator UID or display name is invalid.");
}

const response = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${process.env.CONTROL_D1_DATABASE_ID}/query`,
  {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sql: "INSERT INTO platform_administrators (firebase_uid, display_name, status, created_at, updated_at) VALUES (?, ?, 'enabled', ?, ?) ON CONFLICT(firebase_uid) DO UPDATE SET display_name = excluded.display_name, status = 'enabled', updated_at = excluded.updated_at",
      params: [uid, displayName, new Date().toISOString(), new Date().toISOString()],
    }),
  },
);
const payload = await response.json();
if (!response.ok || !payload.success) {
  throw new Error(payload.errors?.[0]?.message ?? "Platform-administrator bootstrap failed.");
}
console.log("Platform administrator enabled in Control D1.");
