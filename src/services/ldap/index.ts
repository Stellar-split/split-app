/**
 * LDAP integration over an injectable LdapTransport (browsers/Next edge cannot speak
 * LDAP; a server-side transport must be supplied by the deployer). Includes an
 * in-memory transport for tests. Env var names (documented only): LDAP_URL,
 * LDAP_BIND_DN, LDAP_BIND_PASSWORD, LDAP_BASE_DN.
 */
export interface LdapEntry {
  dn: string;
  attributes: Record<string, string>;
}
export interface LdapTransport {
  bind(dn: string, password: string): Promise<boolean>;
  search(baseDn: string, filter: Record<string, string>): Promise<LdapEntry[]>;
}
export interface DirectoryUser {
  id: string;
  email: string;
  displayName: string;
  active: boolean;
}
export interface SyncOptions {
  /** Remove local users no longer present in the directory. */
  removeMissing?: boolean;
  filter?: Record<string, string>;
}

export class LdapClient {
  constructor(private transport: LdapTransport, private baseDn: string) {}
  async authenticate(uid: string, password: string): Promise<boolean> {
    if (!uid || !password) return false; // empty password would be an anonymous bind
    return this.transport.bind(`uid=${escapeDn(uid)},${this.baseDn}`, password);
  }
  async query(filter: Record<string, string>): Promise<LdapEntry[]> {
    return this.transport.search(this.baseDn, filter);
  }
  async getUser(uid: string): Promise<DirectoryUser | null> {
    const [e] = await this.query({ uid });
    return e ? toUser(e) : null;
  }
}

export function escapeDn(v: string): string {
  return v.replace(/[,+"\\<>;=]/g, (c) => `\\${c}`);
}
export function toUser(e: LdapEntry): DirectoryUser {
  return {
    id: e.attributes.uid ?? e.dn,
    email: e.attributes.mail ?? "",
    displayName: e.attributes.cn ?? "",
    active: e.attributes.disabled !== "true",
  };
}

/** Syncs directory users into a local map; returns counts. */
export async function syncUsers(client: LdapClient, local: Map<string, DirectoryUser>, opts: SyncOptions = {}) {
  const remote = (await client.query(opts.filter ?? {})).map(toUser);
  const seen = new Set<string>();
  let added = 0, updated = 0, removed = 0;
  for (const u of remote) {
    seen.add(u.id);
    const prev = local.get(u.id);
    if (!prev) added++;
    else if (JSON.stringify(prev) !== JSON.stringify(u)) updated++;
    local.set(u.id, u);
  }
  if (opts.removeMissing) {
    for (const id of [...local.keys()]) if (!seen.has(id)) { local.delete(id); removed++; }
  }
  return { added, updated, removed };
}

export class InMemoryLdapTransport implements LdapTransport {
  constructor(private entries: LdapEntry[], private passwords: Record<string, string>) {}
  async bind(dn: string, password: string) {
    return this.passwords[dn] === password;
  }
  async search(_base: string, filter: Record<string, string>) {
    return this.entries.filter((e) => Object.entries(filter).every(([k, v]) => e.attributes[k] === v));
  }
}
