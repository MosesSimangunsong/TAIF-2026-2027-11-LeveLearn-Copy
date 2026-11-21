// Contoh respons API mahasiswa mengikuti ADR-0017 §8.

const String unitsJson = '''
{ "items": [
  { "videoId": 7, "title": "Modus Ponens dalam Sistem Hilbert", "materialGroup": "DEDUKSI_HILBERT",
    "durationSec": 1450.2, "segmentCount": 4, "questionCount": 11,
    "chapter": { "id": 4, "name": "Sistem Deduksi" }, "publicationId": 3,
    "publishedAt": "2026-11-14T08:00:00.000Z",
    "lastAttempt": { "id": 9, "score": 82, "correct": 9, "total": 11, "submittedAt": "2026-11-15T01:02:03.000Z" } },
  { "videoId": 8, "title": "Tabel Kebenaran", "materialGroup": "FORMULA_INTERPRETASI",
    "durationSec": 600, "segmentCount": 2, "questionCount": 5,
    "chapter": null, "publicationId": 4, "publishedAt": "2026-11-14T09:00:00.000Z",
    "lastAttempt": null }
] }
''';

const String unitDetailJson = '''
{ "unit": { "videoId": 7, "title": "Modus Ponens dalam Sistem Hilbert", "materialGroup": "DEDUKSI_HILBERT",
            "durationSec": 1450.2, "courseId": 1, "chapter": { "id": 4, "name": "Sistem Deduksi" },
            "publicationId": 3, "publishedAt": "2026-11-14T08:00:00.000Z" },
  "segments": [
    { "segmentId": 18, "index": 2, "startSec": 327.4, "endSec": 654.0, "questionCount": 0 },
    { "segmentId": 17, "index": 1, "startSec": 0, "endSec": 327.4, "questionCount": 3 }
  ],
  "streamPath": "/api/videos/7/stream" }
''';

const String practiceJson = '''
{ "publicationId": 3,
  "items": [
    { "slotId": 31, "number": 1, "segmentIndex": 1, "startSec": 0, "endSec": 327.4,
      "stimulus": null, "stem": "Dari p → q dan p, kesimpulan yang sah adalah …",
      "options": { "A": "q", "B": "¬p", "C": "¬q", "D": "q → p" } },
    { "slotId": 32, "number": 2, "segmentIndex": 1, "startSec": 0, "endSec": 327.4,
      "stimulus": "Diketahui ⊢ (p ∧ q) → p", "stem": "Manakah yang ekuivalen dengan p ↔ q?",
      "options": { "A": "(p → q) ∧ (q → p)", "B": "p ∨ q", "C": "¬p ∧ q", "D": "p ∧ ¬q" } }
  ] }
''';

const String attemptJson = '''
{ "attempt": { "id": 9, "publicationId": 3, "score": 50, "correct": 1, "total": 2,
  "submittedAt": "2026-11-15T01:02:03.000Z",
  "items": [
    { "slotId": 32, "number": 2, "choice": null, "answerKey": "A", "correct": false,
      "stimulus": "Diketahui ⊢ (p ∧ q) → p", "stem": "Manakah yang ekuivalen dengan p ↔ q?",
      "options": { "A": "(p → q) ∧ (q → p)", "B": "p ∨ q", "C": "¬p ∧ q", "D": "p ∧ ¬q" },
      "explanation": { "principle": "Biimplikasi adalah dua implikasi.",
        "steps": [ { "order": 1, "statement": "p ↔ q ≡ (p → q) ∧ (q → p)" } ],
        "conclusion": "Jadi A benar.",
        "distractorExplanations": [ { "optionId": "B", "reason": "Disjungsi tidak sama dengan biimplikasi." } ] },
      "segmentRef": { "segmentIndex": 1, "startSec": 0, "endSec": 327.4 } },
    { "slotId": 31, "number": 1, "choice": "A", "answerKey": "A", "correct": true,
      "stimulus": null, "stem": "Dari p → q dan p, kesimpulan yang sah adalah …",
      "options": { "A": "q", "B": "¬p", "C": "¬q", "D": "q → p" },
      "explanation": { "principle": "Modus ponens: dari p → q dan p dapat diturunkan q.",
        "steps": [ { "order": 2, "statement": "Terapkan modus ponens sehingga ⊢ q." },
                   { "order": 1, "statement": "Premis: p → q dan p." } ],
        "conclusion": "Kesimpulannya q, jadi A benar.",
        "distractorExplanations": [
          { "optionId": "D", "reason": "Itu konvers implikasi." },
          { "optionId": "B", "reason": "p diketahui benar." },
          { "optionId": "C", "reason": "Bertentangan dengan modus ponens." } ] },
      "segmentRef": { "segmentIndex": 2, "startSec": 327.4, "endSec": 654.0 } }
  ] } }
''';
