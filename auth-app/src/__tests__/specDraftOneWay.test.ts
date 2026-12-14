import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/* Every screen that drafts a campaign's requirements goes through `draftSpec` (specDraft.ts), so all screens showing that
   campaign see it drafting, see the spec land, and see why it failed. A direct `specApi.draft` left a new campaign's card
   saying "The requirements didn't come through" while the server had drafted them (14 Dec 2026). */
const SRC = join(__dirname, "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === "__tests__" || n === "node_modules") return [];
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe("role spec drafting has one way in", () => {
  it("only specDraft.ts calls specApi.draft / draftFromFile", () => {
    const offenders = files(SRC)
      .filter((f) => !f.endsWith("specDraft.ts") && !f.endsWith(join("api", "agent.ts")))
      .filter((f) => /specApi\s*\.\s*draft(FromFile)?\s*\(/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.slice(SRC.length + 1))).toEqual([]);
  });
});
