import type { Env } from "../types";

const BACKUP_PREFIX = "backups/";
const MAX_BACKUPS = 8;

export async function runDatabaseBackup(
  env: Env,
): Promise<{ key: string; tableCount: number; rowCount: number }> {
  const tablesRes = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
  ).all<{ name: string }>();

  const tables: Record<string, unknown[]> = {};
  let rowCount = 0;

  for (const row of tablesRes.results ?? []) {
    const name = row.name;
    if (!/^[a-zA-Z0-9_]+$/.test(name)) continue;
    const dataRes = await env.DB.prepare(`SELECT * FROM "${name}"`).all();
    const rows = dataRes.results ?? [];
    tables[name] = rows;
    rowCount += rows.length;
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const key = `${BACKUP_PREFIX}${dateStr}.json`;
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      tables,
    },
    null,
    2,
  );

  await env.MEDIA.put(key, payload, {
    httpMetadata: {
      contentType: "application/json",
    },
  });

  // Retain only the latest MAX_BACKUPS files.
  const listed = await env.MEDIA.list({ prefix: BACKUP_PREFIX });
  const sorted = [...listed.objects].sort((a, b) =>
    b.key.localeCompare(a.key),
  );
  if (sorted.length > MAX_BACKUPS) {
    const toDelete = sorted.slice(MAX_BACKUPS).map((o) => o.key);
    await env.MEDIA.delete(toDelete);
  }

  return {
    key,
    tableCount: Object.keys(tables).length,
    rowCount,
  };
}
