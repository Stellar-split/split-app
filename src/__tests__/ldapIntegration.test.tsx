import { LdapClient, InMemoryLdapTransport, syncUsers, escapeDn, DirectoryUser } from "@/services/ldap";

const entries = [
  { dn: "uid=ann,dc=x", attributes: { uid: "ann", mail: "ann@x.io", cn: "Ann" } },
  { dn: "uid=bob,dc=x", attributes: { uid: "bob", mail: "bob@x.io", cn: "Bob", disabled: "true" } },
];
const mk = () => new LdapClient(new InMemoryLdapTransport(entries, { "uid=ann,dc=x": "pw" }), "dc=x");

describe("ldap integration", () => {
  it("authenticates with valid credentials", async () => {
    expect(await mk().authenticate("ann", "pw")).toBe(true);
  });
  it("rejects bad or empty passwords", async () => {
    expect(await mk().authenticate("ann", "no")).toBe(false);
    expect(await mk().authenticate("ann", "")).toBe(false);
  });
  it("queries the directory and maps users", async () => {
    const u = await mk().getUser("bob");
    expect(u).toMatchObject({ id: "bob", active: false });
    expect(await mk().getUser("zed")).toBeNull();
  });
  it("escapes DN special characters", () => {
    expect(escapeDn("a,b=c")).toBe("a\\,b\\=c");
  });
  it("syncs users and counts changes", async () => {
    const local = new Map<string, DirectoryUser>();
    expect(await syncUsers(mk(), local)).toEqual({ added: 2, updated: 0, removed: 0 });
    expect(await syncUsers(mk(), local)).toEqual({ added: 0, updated: 0, removed: 0 });
  });
  it("removes missing users when requested", async () => {
    const local = new Map<string, DirectoryUser>([["old", { id: "old", email: "", displayName: "", active: true }]]);
    const r = await syncUsers(mk(), local, { removeMissing: true });
    expect(r.removed).toBe(1);
    expect(local.has("old")).toBe(false);
  });
});
