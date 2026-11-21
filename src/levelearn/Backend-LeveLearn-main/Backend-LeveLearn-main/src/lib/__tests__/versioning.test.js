// Uji unit immutabilitas versi (LV-015) tanpa database.
// Jalankan: node --test src/lib/__tests__
const test = require("node:test");
const assert = require("node:assert");
const { checkImmutableOperation, nextVersionNo, appendQuestionVersion } = require("../versioning");

test("versionNo berikutnya = maks + 1", () => {
    assert.strictEqual(nextVersionNo(null), 1);
    assert.strictEqual(nextVersionNo(1), 2);
    assert.strictEqual(nextVersionNo(7), 8);
    assert.throws(() => nextVersionNo(0));
});

test("update/upsert/delete pada QuestionVersion & ExplanationVersion ditolak", () => {
    for (const model of ["QuestionVersion", "ExplanationVersion"]) {
        for (const op of ["update", "updateMany", "upsert", "delete", "deleteMany"]) {
            const err = checkImmutableOperation(model, op, { where: { id: 1 }, data: { stem: "x" } });
            assert.ok(err, `${model}.${op}`);
            assert.strictEqual(err.code, "IMMUTABLE_VERSION");
            assert.strictEqual(err.status, 409);
        }
        assert.strictEqual(checkImmutableOperation(model, "create", { data: {} }), null);
        assert.strictEqual(checkImmutableOperation(model, "findMany", {}), null);
    }
});

test("rawResponse slot tidak boleh diubah, kolom lain boleh", () => {
    assert.ok(checkImmutableOperation("QuestionSlot", "update", { data: { rawResponse: "x" } }));
    assert.ok(checkImmutableOperation("QuestionSlot", "updateMany", { data: { parseStatus: "parsed" } }));
    assert.ok(checkImmutableOperation("QuestionSlot", "upsert", { update: { rawResponse: "x" }, create: {} }));
    assert.strictEqual(checkImmutableOperation("QuestionSlot", "update", { data: { reviewStatus: "DRAFT", filledManually: true } }), null);
});

test("appendQuestionVersion memakai maks + 1 dan menolak versionNo/MODEL_RAW dari pemanggil", async () => {
    const created = [];
    const tx = {
        questionVersion: {
            aggregate: async () => ({ _max: { versionNo: 3 } }),
            create: async ({ data }) => {
                created.push(data);
                return data;
            },
        },
    };
    const v = await appendQuestionVersion(tx, 9, { source: "INSTRUCTOR_EDIT", stem: "s" });
    assert.strictEqual(v.versionNo, 4);
    assert.strictEqual(v.slotId, 9);
    await assert.rejects(appendQuestionVersion(tx, 9, { source: "INSTRUCTOR_EDIT", versionNo: 1 }));
    await assert.rejects(appendQuestionVersion(tx, 9, { source: "MODEL_RAW" }));
    assert.strictEqual(created.length, 1);
});

test("client Prisma terpasang penjaga: ubah/hapus versi ditolak sebelum menyentuh database", async () => {
    const prisma = require("../../prismaClient");
    await assert.rejects(
        prisma.questionVersion.update({ where: { slotId_versionNo: { slotId: 1, versionNo: 1 } }, data: { stem: "diubah" } }),
        (e) => e.code === "IMMUTABLE_VERSION"
    );
    await assert.rejects(prisma.explanationVersion.deleteMany({ where: { versionNo: 1 } }), (e) => e.code === "IMMUTABLE_VERSION");
    await assert.rejects(prisma.questionSlot.update({ where: { id: 1 }, data: { rawResponse: "x" } }), (e) => e.code === "IMMUTABLE_VERSION");
    await prisma.$disconnect();
});
