/**
 * Versi soal & pembahasan bersifat append-only (ADR-0017 §5 "Aturan umum", LV-015, LV-019).
 *
 * Satu-satunya tempat:
 * 1. menambah QuestionVersion/ExplanationVersion suntingan dosen (versionNo = maks + 1, di dalam transaksi
 *    dengan kunci baris slot), dan
 * 2. memasang penjaga Prisma (`immutabilityExtension`) yang menolak update/upsert/delete pada tabel versi
 *    serta perubahan `rawResponse` slot. Penjaga dipasang di src/prismaClient.js sehingga berlaku untuk semua
 *    service pipeline video (VideoService, WorkerService, ReviewService).
 *
 * Catatan: penghapusan berantai di level database (hapus video → segmen → slot → versi, atau pembersihan data
 * turunan saat pekerjaan diklaim ulang sebelum ada review) bukan perubahan versi, melainkan penghapusan seluruh
 * hasil pemrosesan, dan tidak melewati penjaga ini.
 */
const { Prisma } = require("@prisma/client");
const { ApiError } = require("./apiError");

/** Model yang barisnya tidak boleh diubah atau dihapus sama sekali lewat client. */
const APPEND_ONLY_MODELS = ["QuestionVersion", "ExplanationVersion"];
const BLOCKED_OPERATIONS = ["update", "updateMany", "upsert", "delete", "deleteMany", "updateManyAndReturn"];
/** Kolom QuestionSlot yang immutable (respons mentah model). */
const IMMUTABLE_SLOT_FIELDS = ["rawResponse", "parseStatus", "modelRunId"];

function immutableError(model, operation) {
    return new ApiError(
        409,
        "IMMUTABLE_VERSION",
        `Versi ${model === "ExplanationVersion" ? "pembahasan" : "soal"} tidak dapat diubah atau dihapus (operasi ${operation}); suntingan selalu membuat versi baru`
    );
}

/**
 * Periksa apakah operasi Prisma melanggar aturan immutabilitas. Fungsi murni (diuji unit).
 * @returns {ApiError|null}
 */
function checkImmutableOperation(model, operation, args) {
    if (APPEND_ONLY_MODELS.includes(model) && BLOCKED_OPERATIONS.includes(operation)) {
        return immutableError(model, operation);
    }
    if (model === "QuestionSlot" && ["update", "updateMany", "upsert", "updateManyAndReturn"].includes(operation)) {
        const data = operation === "upsert" ? args && args.update : args && args.data;
        const touched = data && typeof data === "object" ? IMMUTABLE_SLOT_FIELDS.filter((f) => f in data) : [];
        if (touched.length) {
            return new ApiError(409, "IMMUTABLE_VERSION", `Respons mentah model pada slot tidak dapat diubah (${touched.join(", ")})`);
        }
    }
    return null;
}

const immutabilityExtension = Prisma.defineExtension({
    name: "levelearn-immutable-versions",
    query: {
        $allModels: {
            async $allOperations({ model, operation, args, query }) {
                const err = checkImmutableOperation(model, operation, args);
                if (err) throw err;
                return query(args);
            },
        },
    },
});

/** versionNo berikutnya dari nilai maksimum yang ada (null bila belum ada versi). */
function nextVersionNo(currentMax) {
    if (currentMax === null || currentMax === undefined) return 1;
    if (!Number.isInteger(currentMax) || currentMax < 1) throw new Error(`versionNo maksimum tidak valid: ${currentMax}`);
    return currentMax + 1;
}

/** Kunci baris slot (SELECT … FOR UPDATE) agar penambahan versi & keputusan pada satu slot berurutan. */
async function lockSlot(tx, slotId) {
    await tx.$queryRaw`SELECT id FROM question_slots WHERE id = ${slotId} FOR UPDATE`;
}

async function appendVersion(tx, delegateName, slotId, data) {
    if ("versionNo" in data || "id" in data) throw new Error("versionNo/id ditentukan oleh appendVersion, bukan pemanggil");
    if (data.source === "MODEL_RAW") throw new Error("Versi MODEL_RAW hanya dibuat oleh penerimaan hasil worker");
    const agg = await tx[delegateName].aggregate({ where: { slotId }, _max: { versionNo: true } });
    const versionNo = nextVersionNo(agg._max.versionNo);
    return tx[delegateName].create({ data: { ...data, slotId, versionNo } });
}

/**
 * Tambah QuestionVersion baru (INSTRUCTOR_EDIT). Wajib dipanggil di dalam prisma.$transaction setelah lockSlot.
 */
function appendQuestionVersion(tx, slotId, data) {
    return appendVersion(tx, "questionVersion", slotId, data);
}

/**
 * Tambah ExplanationVersion baru (INSTRUCTOR_EDIT). Wajib dipanggil di dalam prisma.$transaction setelah lockSlot.
 */
function appendExplanationVersion(tx, slotId, data) {
    return appendVersion(tx, "explanationVersion", slotId, data);
}

module.exports = {
    APPEND_ONLY_MODELS,
    checkImmutableOperation,
    immutabilityExtension,
    nextVersionNo,
    lockSlot,
    appendQuestionVersion,
    appendExplanationVersion,
};
