// Jalankan: node --test src/lib/__tests__
const test = require("node:test");
const assert = require("node:assert");
const { validateSegments } = require("../segmentValidator");

const chunks = Array.from({ length: 6 }, (_, i) => ({
    code: `T${String(i + 1).padStart(3, "0")}`,
    startSec: i * 10,
    endSec: i * 10 + 10,
}));
const DUR = 60;

test("segmen valid → waktu diturunkan", () => {
    const r = validateSegments(chunks, [
        { index: 1, startChunk: "T001", endChunk: "T003" },
        { index: 2, startChunk: "T004", endChunk: "T006" },
    ], DUR);
    assert.ok(r.ok, r.errors.join("; "));
    assert.deepStrictEqual(r.segments.map((s) => [s.startSec, s.endSec]), [[0, 30], [30, 60]]);
});

test("ID tidak dikenal", () => {
    const r = validateSegments(chunks, [{ index: 1, startChunk: "T001", endChunk: "T099" }], DUR);
    assert.ok(!r.ok);
});

test("urutan terbalik", () => {
    const r = validateSegments(chunks, [{ index: 1, startChunk: "T006", endChunk: "T001" }], DUR);
    assert.ok(!r.ok);
});

test("potongan terlewat", () => {
    const r = validateSegments(chunks, [
        { index: 1, startChunk: "T001", endChunk: "T002" },
        { index: 2, startChunk: "T004", endChunk: "T006" },
    ], DUR);
    assert.ok(!r.ok);
});

test("potongan ganda (tumpang tindih)", () => {
    const r = validateSegments(chunks, [
        { index: 1, startChunk: "T001", endChunk: "T003" },
        { index: 2, startChunk: "T003", endChunk: "T006" },
    ], DUR);
    assert.ok(!r.ok);
});

test("indeks tidak berurutan", () => {
    const r = validateSegments(chunks, [
        { index: 1, startChunk: "T001", endChunk: "T003" },
        { index: 3, startChunk: "T004", endChunk: "T006" },
    ], DUR);
    assert.ok(!r.ok);
});

test("tidak menutup sampai akhir", () => {
    const r = validateSegments(chunks, [{ index: 1, startChunk: "T001", endChunk: "T005" }], DUR);
    assert.ok(!r.ok);
});

test("rentang di luar durasi", () => {
    const longChunks = chunks.map((c) => ({ ...c, endSec: c.endSec + 100 }));
    const r = validateSegments(longChunks, [
        { index: 1, startChunk: "T001", endChunk: "T003" },
        { index: 2, startChunk: "T004", endChunk: "T006" },
    ], DUR);
    assert.ok(!r.ok);
});
