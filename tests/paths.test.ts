import { describe, it, expect, beforeEach, vi } from "vitest";
import { FakeDb } from "./helpers/fakeDb";
import { findPath, PATHS, releaseDates } from "@/lib/paths/catalog";
import { CHAPTER_COUNTS } from "@/lib/bible/chapters";
import { INITIAL_SRS_STATE } from "@/db/schema";
import { isValidUsfmRef } from "@/lib/bible/reference";
import { isCardColor, isCollectionColor, isVerseIcon } from "@/lib/catalog";

let currentUser: Record<string, unknown> | null = null;
let db: FakeDb;
const getVerseText = vi.fn();

vi.mock("@/lib/auth/session", () => ({ getServerUser: () => Promise.resolve(currentUser) }));
vi.mock("@/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/bible/apibible", () => ({
  availableVersions: () => [{ key: "NBLA" }, { key: "NTV" }, { key: "NIV" }],
  getVerseText: (...args: unknown[]) => getVerseText(...args),
}));

const { POST } = await import("@/app/api/paths/[id]/route");
const start = (id: string) => POST(new Request("http://x"), { params: Promise.resolve({ id }) });

const PRACTICED = { ...INITIAL_SRS_STATE, repetitions: 3, interval: 10 };
type Inserted = { id: string; canonicalRef: string; version: string; srsState: { dueAt: string } };
const inserts = () => db.calls.filter((c) => c.method === "values").map((c) => c.args[0]);

describe("path catalog", () => {
  it("only holds references, icons and colors the app knows", () => {
    expect(new Set(PATHS.map((p) => p.id)).size).toBe(PATHS.length);
    for (const p of PATHS) {
      expect(isCardColor(p.color)).toBe(true);
      expect(isCollectionColor(p.collectionColor)).toBe(true);
      expect(isVerseIcon(p.icon)).toBe(true);
      // Titles become collection names, which are capped at 40 characters.
      for (const title of Object.values(p.title)) expect(title.length).toBeLessThanOrEqual(40);
      expect(new Set(p.verses.map((v) => v.ref)).size).toBe(p.verses.length);
      for (const v of p.verses) {
        expect(isValidUsfmRef(v.ref)).toBe(true);
        expect(isVerseIcon(v.icon)).toBe(true);
        const [book, chapter] = v.ref.split(".");
        expect(Number(chapter)).toBeLessThanOrEqual(CHAPTER_COUNTS[book!]!);
      }
    }
  });

  it("releases two new verses a day", () => {
    const now = new Date("2026-01-31T12:00:00Z");
    const days = releaseDates(5, now).map((d) => d.toISOString().slice(0, 10));
    expect(days).toEqual(["2026-01-31", "2026-01-31", "2026-02-01", "2026-02-01", "2026-02-02"]);
  });

  it("queues behind the new verses that are already waiting", () => {
    const now = new Date("2026-01-31T12:00:00Z");
    const days = releaseDates(4, now, [0, 0, 0, 1, 2, 2]).map((d) => d.toISOString().slice(0, 10));
    expect(days).toEqual(["2026-02-01", "2026-02-03", "2026-02-03", "2026-02-04"]);
    expect(releaseDates(0, now, [0])).toEqual([]);
  });
});

describe("POST /api/paths/[id]", () => {
  beforeEach(() => {
    currentUser = { id: "u1", locale: "es", lastVersion: "NTV" };
    getVerseText.mockReset().mockResolvedValue({});
  });

  it("requires a session and a known path", async () => {
    db = new FakeDb();
    expect((await start("nope")).status).toBe(404);
    currentUser = null;
    expect((await start("psalm-23")).status).toBe(401);
    expect(db.calls).toHaveLength(0);
  });

  it("adds every verse in the user's version and files them in a new collection", async () => {
    db = new FakeDb([[], [], []]);
    const res = await start("psalm-23");
    expect(res.status).toBe(201);
    const body = (await res.json()) as { collectionId: string; added: number };
    expect(body.added).toBe(6);
    const [collection, verses, links] = inserts() as [
      { id: string; name: string },
      Inserted[],
      { verseId: string; collectionId: string }[],
    ];
    expect(collection).toMatchObject({ id: body.collectionId, name: "El Salmo 23 completo" });
    expect(verses.map((v) => v.canonicalRef)).toEqual(findPath("psalm-23")!.verses.map((v) => v.ref));
    expect(new Set(verses.map((v) => v.version))).toEqual(new Set(["NTV"]));
    expect(new Set(verses.map((v) => v.srsState.dueAt)).size).toBe(3);
    expect(links.map((l) => l.verseId)).toEqual(verses.map((v) => v.id));
    expect(getVerseText).toHaveBeenCalledTimes(6);
  });

  it("reuses verses and the collection the user already has", async () => {
    db = new FakeDb([[{ id: "mine", canonicalRef: "PSA.23.1", srsState: PRACTICED }], [{ id: "col" }], []]);
    const body = (await (await start("psalm-23")).json()) as { collectionId: string; added: number };
    expect(body).toEqual({ collectionId: "col", added: 5 });
    const [verses, links] = inserts() as [Inserted[], { verseId: string }[]];
    expect(verses.map((v) => v.canonicalRef)).not.toContain("PSA.23.1");
    expect(links[0]).toEqual({ verseId: "mine", collectionId: "col" });
    // A collection deleted moments ago comes back instead of blocking the name.
    expect(db.argsFor("set")![0]).toMatchObject({ deletedAt: null });
  });

  it("waits its turn when another path already filled the first days", async () => {
    const dueAt = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const waiting = [0, 0, 1, 1].map((d, i) => ({
      id: `w${i}`,
      canonicalRef: `ROM.1.${i + 1}`,
      srsState: { ...INITIAL_SRS_STATE, dueAt: dueAt(d) },
    }));
    db = new FakeDb([waiting, [], []]);
    await start("psalm-23");
    const [, verses] = inserts() as [unknown, Inserted[]];
    expect(verses[0]!.srsState.dueAt.slice(0, 10)).toBe(dueAt(2).slice(0, 10));
    expect(new Set(verses.map((v) => v.srsState.dueAt)).size).toBe(3);
  });

  it("inserts no verses when all of them are already there", async () => {
    const all = findPath("psalm-23")!.verses.map((v, i) => ({
      id: `v${i}`,
      canonicalRef: v.ref,
      srsState: PRACTICED,
    }));
    db = new FakeDb([all, [], []]);
    const body = (await (await start("psalm-23")).json()) as { added: number };
    expect(body.added).toBe(0);
    expect(inserts()).toHaveLength(2);
  });

  it("still succeeds when a text cannot be loaded yet", async () => {
    db = new FakeDb([[], [], []]);
    getVerseText.mockRejectedValue(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await start("psalm-23")).status).toBe(201);
    warn.mockRestore();
  });
});
