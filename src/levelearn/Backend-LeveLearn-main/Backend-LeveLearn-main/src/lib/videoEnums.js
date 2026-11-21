/** Enum ADR-0017 §2 (sama dengan enum Prisma). */
const MATERIAL_GROUPS = ["FORMULA_INTERPRETASI", "EKUIVALENSI_TABLEAUX", "DEDUKSI_GENTZEN", "DEDUKSI_HILBERT", "RESOLUSI", "BDD"];
const MATERIAL_GROUP_LABELS = {
    FORMULA_INTERPRETASI: "Formula dan interpretasi",
    EKUIVALENSI_TABLEAUX: "Ekuivalensi dan semantic tableaux",
    DEDUKSI_GENTZEN: "Deduksi Gentzen",
    DEDUKSI_HILBERT: "Deduksi Hilbert",
    RESOLUSI: "Resolusi proposisi",
    BDD: "Binary Decision Diagram",
};
const VIDEO_STATUSES = ["UPLOADED", "PROCESSING", "READY_FOR_REVIEW", "FAILED", "PUBLISHED"];
const JOB_STAGES = ["QUEUED", "TRANSCRIBING", "SEGMENTING", "EXTRACTING_FRAMES", "GENERATING", "VALIDATING", "DONE", "FAILED"];
/** Tahap yang berarti pekerjaan sedang dipegang worker. */
const ACTIVE_STAGES = ["TRANSCRIBING", "SEGMENTING", "EXTRACTING_FRAMES", "GENERATING", "VALIDATING"];
const SLOT_STATUSES = ["OK", "GENERATION_FAILED", "INVALID_STRUCTURE", "INSUFFICIENT_CONTEXT", "DUPLICATE"];
const COGNITIVE_TARGETS = ["MEMAHAMI", "MENERAPKAN", "MENGANALISIS"];
const EXPLANATION_STATUSES = ["ok", "insufficient_context", "invalid_question"];
const SLOTS_PER_SEGMENT = 3;

const STATUS_STEPS = [
    { key: "RECEIVED", label: "Video diterima" },
    { key: "TRANSCRIBING", label: "Transkripsi" },
    { key: "SEGMENTING", label: "Segmentasi" },
    { key: "EXTRACTING_FRAMES", label: "Ekstraksi frame" },
    { key: "GENERATING", label: "Pembangkitan soal & pembahasan" },
    { key: "VALIDATING", label: "Validasi struktur & siap diperiksa" },
];

module.exports = {
    MATERIAL_GROUPS,
    MATERIAL_GROUP_LABELS,
    VIDEO_STATUSES,
    JOB_STAGES,
    ACTIVE_STAGES,
    SLOT_STATUSES,
    COGNITIVE_TARGETS,
    EXPLANATION_STATUSES,
    SLOTS_PER_SEGMENT,
    STATUS_STEPS,
};
