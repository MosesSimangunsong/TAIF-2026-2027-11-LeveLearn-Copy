// Bantuan uji integrasi end-to-end HTTP (LV-026).
// - Menjalankan server backend asli (src/index.js) sebagai proses anak pada port bebas, memakai .env backend.
// - Klien HTTP kecil berbasis fetch global (tanpa dependensi baru).
// - Menjalankan worker Python mode tiruan (`python -m qg_worker --once`) yang diarahkan ke server uji.
// Rahasia (.env) tidak pernah dicetak; log server/worker hanya ditampilkan potongan ekornya bila gagal.
const { spawn } = require("child_process");
const net = require("net");
const path = require("path");
const fs = require("fs");

const BACKEND_DIR = path.resolve(__dirname, "..", "..");
const LEVELEARN_DIR = path.resolve(BACKEND_DIR, "..", "..");
const WORKER_PY =
    process.platform === "win32"
        ? path.join(LEVELEARN_DIR, "qg_worker", ".venv", "Scripts", "python.exe")
        : path.join(LEVELEARN_DIR, "qg_worker", ".venv", "bin", "python");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function portFree(port) {
    return new Promise((resolve) => {
        const s = net.createServer();
        s.once("error", () => resolve(false));
        s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)));
    });
}

async function pickPort(preferred) {
    if (await portFree(preferred)) return preferred;
    return new Promise((resolve, reject) => {
        const s = net.createServer();
        s.once("error", reject);
        s.listen(0, "127.0.0.1", () => {
            const p = s.address().port;
            s.close(() => resolve(p));
        });
    });
}

/** Ekor log tanpa baris yang mungkin memuat rahasia. */
function safeTail(lines, n = 60) {
    return lines
        .join("")
        .split(/\r?\n/)
        .filter((l) => !/(JWT_SECRET|WORKER_TOKEN|DATABASE_URL|postgres(ql)?:\/\/)/i.test(l))
        .slice(-n)
        .join("\n");
}

/**
 * Jalankan server backend sebagai proses anak, tunggu /api/ping.
 * @returns {Promise<{ baseUrl: string, port: number, stop: () => Promise<void>, logTail: () => string }>}
 */
async function startServer({ port = 7031, env = {}, timeoutMs = 45000 } = {}) {
    const p = await pickPort(port);
    const child = spawn(process.execPath, ["src/index.js"], {
        cwd: BACKEND_DIR,
        env: { ...process.env, ...env, PORT: String(p), HOST: "127.0.0.1" },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
    });
    const logs = [];
    const keep = (d) => {
        logs.push(d.toString());
        if (logs.length > 2000) logs.shift();
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const baseUrl = `http://127.0.0.1:${p}`;
    const stop = async () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const done = new Promise((r) => child.once("exit", r));
        child.kill();
        await Promise.race([done, sleep(5000)]);
    };
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) throw new Error(`Server uji berhenti sebelum siap (kode ${child.exitCode}):\n${safeTail(logs)}`);
        try {
            const r = await fetch(`${baseUrl}/api/ping`);
            if (r.ok) return { baseUrl, port: p, stop, logTail: (n) => safeTail(logs, n) };
        } catch (e) {
            /* belum siap */
        }
        await sleep(250);
    }
    await stop();
    throw new Error(`Server uji tidak siap dalam ${timeoutMs} ms:\n${safeTail(logs)}`);
}

/** Klien HTTP kecil. `token` = JWT Bearer; `worker` = nilai X-Worker-Token; `form` = FormData. */
function makeClient(baseUrl) {
    return async function api(method, urlPath, { token, worker, body, form, headers = {}, raw = false } = {}) {
        const h = { ...headers };
        if (token) h.Authorization = `Bearer ${token}`;
        if (worker !== undefined) h["X-Worker-Token"] = worker;
        let payload;
        if (form) payload = form;
        else if (body !== undefined) {
            h["Content-Type"] = "application/json";
            payload = typeof body === "string" ? body : JSON.stringify(body);
        }
        const res = await fetch(`${baseUrl}${urlPath}`, { method, headers: h, body: payload });
        const buf = Buffer.from(await res.arrayBuffer());
        let json = null;
        if (!raw && (res.headers.get("content-type") || "").includes("application/json")) {
            try {
                json = JSON.parse(buf.toString("utf8"));
            } catch (e) {
                json = null;
            }
        }
        return { status: res.status, json, headers: res.headers, buf };
    };
}

/** FormData unggah video (field sesuai ADR-0017 §3). */
function videoForm({ file, fileName = "video.mp4", mime = "video/mp4", fields = {} }) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) fd.append(k, String(v));
    if (file) fd.append("video", new Blob([fs.readFileSync(file)], { type: mime }), fileName);
    return fd;
}

/**
 * Jalankan worker Python mode tiruan sekali (`--once`): menunggu satu pekerjaan, memprosesnya, lalu keluar.
 * Konfigurasi tahap ditetapkan eksplisit lewat env (menimpa .env worker).
 */
function runMockWorkerOnce({ baseUrl, workerToken, timeoutMs = 300000, env = {} }) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(WORKER_PY)) return reject(new Error(`Python venv worker tidak ditemukan: ${WORKER_PY}`));
        const child = spawn(WORKER_PY, ["-m", "qg_worker", "--once"], {
            cwd: LEVELEARN_DIR,
            env: {
                ...process.env,
                BACKEND_URL: baseUrl,
                WORKER_TOKEN: workerToken,
                WORKER_ID: "uji-e2e-tabel-3-10",
                WORKER_MODE: "mock",
                TRANSCRIBER: "mock",
                SEGMENTER: "mock",
                FRAME_EXTRACTOR: "ffmpeg",
                QG: "mock",
                AE: "mock",
                MOCK_CHUNK_SEC: "15",
                MOCK_MAX_SEGMENTS: "4",
                MOCK_FAIL_SEGMENT: "3",
                POLL_INTERVAL_SEC: "1",
                HEARTBEAT_INTERVAL_SEC: "5",
                KEEP_WORK_FILES: "false",
                LOG_LEVEL: "INFO",
                PYTHONIOENCODING: "utf-8",
                ...env,
            },
            stdio: ["ignore", "pipe", "pipe"],
            windowsHide: true,
        });
        const logs = [];
        child.stdout.on("data", (d) => logs.push(d.toString()));
        child.stderr.on("data", (d) => logs.push(d.toString()));
        const timer = setTimeout(() => {
            child.kill();
            reject(new Error(`Worker tiruan melewati batas waktu ${timeoutMs} ms:\n${safeTail(logs)}`));
        }, timeoutMs);
        child.on("error", (e) => {
            clearTimeout(timer);
            reject(e);
        });
        child.on("exit", (code) => {
            clearTimeout(timer);
            resolve({ code, logTail: (n) => safeTail(logs, n) });
        });
    });
}

/** Jalankan pytest worker (mis. `-k loader`). Mengembalikan kode keluar dan ringkasan baris terakhir. */
function runWorkerPytest(args, { timeoutMs = 300000 } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(WORKER_PY, ["-m", "pytest", ...args, "-q", "-p", "no:cacheprovider"], {
            cwd: LEVELEARN_DIR,
            env: { ...process.env, PYTHONIOENCODING: "utf-8" },
            stdio: ["ignore", "pipe", "pipe"],
            windowsHide: true,
        });
        const logs = [];
        child.stdout.on("data", (d) => logs.push(d.toString()));
        child.stderr.on("data", (d) => logs.push(d.toString()));
        const timer = setTimeout(() => {
            child.kill();
            reject(new Error("pytest worker melewati batas waktu"));
        }, timeoutMs);
        child.on("error", (e) => {
            clearTimeout(timer);
            reject(e);
        });
        child.on("exit", (code) => {
            clearTimeout(timer);
            const out = logs.join("");
            const summary = out.split(/\r?\n/).filter((l) => /\d+ (passed|failed|error)/.test(l)).pop() || "";
            resolve({ code, summary: summary.replace(/=+/g, "").trim(), output: safeTail(logs, 40) });
        });
    });
}

module.exports = {
    BACKEND_DIR,
    LEVELEARN_DIR,
    WORKER_PY,
    sleep,
    startServer,
    makeClient,
    videoForm,
    runMockWorkerOnce,
    runWorkerPytest,
};
