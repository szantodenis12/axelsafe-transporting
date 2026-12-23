/**
 * "Cont principal" (owner) rules — isomorphic, no server imports.
 * Owners are the only accounts allowed to modify finalized orders / invoices (see lib/tms/lock.ts).
 * If nobody is flagged owner, the first-created admin counts as owner.
 */
type OwnerCandidate = { id: string; role: string; owner?: boolean; createdAt: string };

/** Ids of the users that currently count as owners. */
export function effectiveOwnerIds(users: OwnerCandidate[]): Set<string> {
  const flagged = users.filter((u) => u.owner);
  if (flagged.length) return new Set(flagged.map((u) => u.id));
  const first = users
    .filter((u) => u.role === "admin")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return new Set(first ? [first.id] : []);
}
