/**
 * LV-036: buat course Logika Informatika dengan 6 chapter Materi Video (proposal §1.4: minggu 1–6).
 * Idempoten: course dicari lewat kode, chapter lewat nama; yang sudah ada tidak dibuat ulang.
 *
 * Pemakaian (dari folder backend):
 *   npm run seed:logika
 *   npm run seed:logika -- --daftar benhard,emely,"User 1"     (daftarkan mahasiswa)
 *   npm run seed:logika -- --daftar-semua                      (daftarkan semua akun STUDENT)
 */
const prisma = require("../src/prismaClient");

const KODE = "IF-LOGIKA";
const COURSE = {
    code: KODE,
    name: "Logika Informatika",
    description: "Logika Proposisi minggu 1–6: formula dan interpretasi, ekuivalensi dan semantic tableaux, deduksi Gentzen, deduksi Hilbert, resolusi, dan BDD.",
};
// Urutan = urutan minggu; sama dengan kelompok materi (MaterialGroup) di form unggah.
const CHAPTERS = [
    ["Formula dan Interpretasi", "Formula logika proposisi, interpretasi, dan tabel kebenaran."],
    ["Ekuivalensi Logis dan Semantic Tableaux", "Hukum ekuivalensi dan pembuktian dengan semantic tableaux."],
    ["Sistem Deduksi Gentzen", "Pembuktian dengan sistem deduksi Gentzen."],
    ["Sistem Deduksi Hilbert", "Pembuktian dengan sistem deduksi Hilbert."],
    ["Resolusi Proposisi", "Bentuk normal dan pembuktian dengan resolusi."],
    ["Binary Decision Diagram (BDD)", "Representasi fungsi boolean dengan BDD."],
];

function bacaArgumen(argv) {
    const i = argv.indexOf("--daftar");
    return {
        semua: argv.includes("--daftar-semua"),
        username: i >= 0 && argv[i + 1] ? argv[i + 1].split(",").map((s) => s.trim()).filter(Boolean) : [],
    };
}

async function main() {
    const arg = bacaArgumen(process.argv.slice(2));

    let course = await prisma.course.findFirst({ where: { code: KODE } });
    if (!course) {
        course = await prisma.course.create({ data: COURSE });
        console.log(`Course dibuat: ${course.name} (id ${course.id})`);
    } else {
        console.log(`Course sudah ada: ${course.name} (id ${course.id})`);
    }

    const ada = await prisma.chapter.findMany({ where: { courseId: course.id }, select: { id: true, name: true, level: true, type: true } });
    let level = ada.reduce((m, c) => Math.max(m, c.level), 0);
    for (const [name, description] of CHAPTERS) {
        const lama = ada.find((c) => c.name === name);
        if (lama) {
            const catatan = lama.type === "VIDEO" ? "" : "  (PERHATIAN: jenisnya bukan Materi Video)";
            console.log(`  chapter ${lama.level}: ${name} sudah ada${catatan}`);
            continue;
        }
        level += 1;
        await prisma.chapter.create({ data: { name, description, level, courseId: course.id, type: "VIDEO" } });
        console.log(`  chapter ${level}: ${name} dibuat (Materi Video)`);
    }

    let siswa = [];
    if (arg.semua) {
        siswa = await prisma.user.findMany({ where: { role: "STUDENT" }, select: { id: true, username: true } });
    } else if (arg.username.length) {
        siswa = await prisma.user.findMany({ where: { username: { in: arg.username } }, select: { id: true, username: true, role: true } });
        const tidakAda = arg.username.filter((u) => !siswa.some((s) => s.username === u));
        if (tidakAda.length) console.log(`  akun tidak ditemukan: ${tidakAda.join(", ")}`);
        const bukan = siswa.filter((s) => s.role !== "STUDENT");
        if (bukan.length) console.log(`  dilewati (bukan mahasiswa): ${bukan.map((s) => s.username).join(", ")}`);
        siswa = siswa.filter((s) => s.role === "STUDENT");
    }
    let baru = 0;
    for (const s of siswa) {
        const sudah = await prisma.userCourse.findUnique({ where: { userId_courseId: { userId: s.id, courseId: course.id } } });
        if (sudah) continue;
        await prisma.userCourse.create({ data: { userId: s.id, courseId: course.id } });
        baru += 1;
    }
    if (siswa.length) console.log(`Mahasiswa terdaftar baru: ${baru} (dari ${siswa.length} akun)`);
    else console.log("Belum ada mahasiswa didaftarkan. Tambahkan --daftar <username,...> atau --daftar-semua.");
}

main()
    .catch((e) => {
        console.error(e.message);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
