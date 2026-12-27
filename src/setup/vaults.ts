// The vaults of this computer, as Obsidian itself lists them. Pure.
export interface Vault {
  id: string;
  path: string;
  /** Last folder of the path: the name Obsidian shows. */
  name: string;
  /** Open in a window now. */
  open: boolean;
}

/** What `vault-list` answers: `{ id: { path, ts, open } }`. Anything else gives an empty list. */
export function parseVaults(json: unknown): Vault[] {
  if (typeof json !== 'object' || json === null) return [];
  const out: (Vault & { ts: number })[] = [];
  for (const [id, v] of Object.entries(json as Record<string, unknown>)) {
    if (typeof v !== 'object' || v === null) continue;
    const { path, open, ts } = v as { path?: unknown; open?: unknown; ts?: unknown };
    if (typeof path !== 'string' || !path) continue;
    const clean = path.replace(/[\\/]+$/, '');
    out.push({ id, path: clean, name: clean.split(/[\\/]/).pop() || clean, open: open === true, ts: typeof ts === 'number' ? ts : 0 });
  }
  return out.sort((a, b) => b.ts - a.ts).map(({ id, path, name, open }) => ({ id, path, name, open }));
}

/** "Notes" when no other vault is called that, else "Notes (/home/me/Work/Notes)". */
export function vaultLabel(v: Vault, all: readonly Vault[]): string {
  return all.some((o) => o.id !== v.id && o.name === v.name) ? `${v.name} (${v.path})` : v.name;
}
