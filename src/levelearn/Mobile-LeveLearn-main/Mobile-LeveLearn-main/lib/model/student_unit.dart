// Model untuk API mahasiswa (ADR-0017 §8): unit video terbit, segmen,
// latihan tanpa kunci, dan hasil percobaan beserta pembahasan.

int _toInt(dynamic v, [int fallback = 0]) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

double _toDouble(dynamic v, [double fallback = 0]) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v) ?? fallback;
  return fallback;
}

DateTime? _toDate(dynamic v) {
  if (v is String && v.isNotEmpty) return DateTime.tryParse(v);
  return null;
}

String? _toStr(dynamic v) => v?.toString();

/// Opsi pilihan ganda selalu A–D (urutan tetap).
const List<String> kOptionIds = ['A', 'B', 'C', 'D'];

Map<String, String> _parseOptions(dynamic raw) {
  final result = <String, String>{};
  if (raw is Map) {
    for (final id in kOptionIds) {
      final value = raw[id];
      if (value != null) result[id] = value.toString();
    }
  }
  return result;
}

class ChapterRef {
  final int id;
  final String name;

  const ChapterRef({required this.id, required this.name});

  static ChapterRef? fromJson(dynamic json) {
    if (json is! Map) return null;
    return ChapterRef(id: _toInt(json['id']), name: _toStr(json['name']) ?? '');
  }
}

/// Ringkasan percobaan terakhir pada daftar unit.
class LastAttemptSummary {
  final int id;
  final int score;
  final int correct;
  final int total;
  final DateTime? submittedAt;

  const LastAttemptSummary({
    required this.id,
    required this.score,
    required this.correct,
    required this.total,
    this.submittedAt,
  });

  static LastAttemptSummary? fromJson(dynamic json) {
    if (json is! Map) return null;
    return LastAttemptSummary(
      id: _toInt(json['id']),
      score: _toInt(json['score']),
      correct: _toInt(json['correct']),
      total: _toInt(json['total']),
      submittedAt: _toDate(json['submittedAt']),
    );
  }
}

/// Item `GET /api/student/courses/:courseId/units`.
class UnitSummary {
  final int videoId;
  final String title;
  final String materialGroup;
  final double durationSec;
  final int segmentCount;
  final int questionCount;
  final ChapterRef? chapter;
  final int publicationId;
  final DateTime? publishedAt;
  final LastAttemptSummary? lastAttempt;

  const UnitSummary({
    required this.videoId,
    required this.title,
    required this.materialGroup,
    required this.durationSec,
    required this.segmentCount,
    required this.questionCount,
    required this.publicationId,
    this.chapter,
    this.publishedAt,
    this.lastAttempt,
  });

  factory UnitSummary.fromJson(Map<String, dynamic> json) {
    return UnitSummary(
      videoId: _toInt(json['videoId']),
      title: _toStr(json['title']) ?? '',
      materialGroup: _toStr(json['materialGroup']) ?? '',
      durationSec: _toDouble(json['durationSec']),
      segmentCount: _toInt(json['segmentCount']),
      questionCount: _toInt(json['questionCount']),
      chapter: ChapterRef.fromJson(json['chapter']),
      publicationId: _toInt(json['publicationId']),
      publishedAt: _toDate(json['publishedAt']),
      lastAttempt: LastAttemptSummary.fromJson(json['lastAttempt']),
    );
  }

  static List<UnitSummary> listFromResponse(dynamic body) {
    final items = body is Map ? body['items'] : null;
    if (items is! List) return [];
    return items
        .whereType<Map>()
        .map((e) => UnitSummary.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }
}

/// Segmen video (waktu dalam detik dari awal video).
class Segment {
  final int segmentId;
  final int index;
  final double startSec;
  final double endSec;
  final int questionCount;

  const Segment({
    required this.segmentId,
    required this.index,
    required this.startSec,
    required this.endSec,
    required this.questionCount,
  });

  factory Segment.fromJson(Map<String, dynamic> json) {
    return Segment(
      segmentId: _toInt(json['segmentId']),
      index: _toInt(json['index']),
      startSec: _toDouble(json['startSec']),
      endSec: _toDouble(json['endSec']),
      questionCount: _toInt(json['questionCount']),
    );
  }

  /// Benar bila [positionSec] berada di [startSec, endSec).
  bool contains(double positionSec) =>
      positionSec >= startSec && positionSec < endSec;
}

class UnitInfo {
  final int videoId;
  final String title;
  final String materialGroup;
  final double durationSec;
  final int courseId;
  final ChapterRef? chapter;
  final int publicationId;
  final DateTime? publishedAt;

  const UnitInfo({
    required this.videoId,
    required this.title,
    required this.materialGroup,
    required this.durationSec,
    required this.courseId,
    required this.publicationId,
    this.chapter,
    this.publishedAt,
  });

  factory UnitInfo.fromJson(Map<String, dynamic> json) {
    return UnitInfo(
      videoId: _toInt(json['videoId']),
      title: _toStr(json['title']) ?? '',
      materialGroup: _toStr(json['materialGroup']) ?? '',
      durationSec: _toDouble(json['durationSec']),
      courseId: _toInt(json['courseId']),
      chapter: ChapterRef.fromJson(json['chapter']),
      publicationId: _toInt(json['publicationId']),
      publishedAt: _toDate(json['publishedAt']),
    );
  }
}

/// Respons `GET /api/student/units/:videoId`.
class UnitDetail {
  final UnitInfo unit;
  final List<Segment> segments;
  final String streamPath;

  const UnitDetail({
    required this.unit,
    required this.segments,
    required this.streamPath,
  });

  int get questionCount =>
      segments.fold(0, (sum, s) => sum + s.questionCount);

  /// Segmen yang memuat posisi [positionSec], atau null bila di luar semua segmen.
  Segment? segmentAt(double positionSec) {
    for (final s in segments) {
      if (s.contains(positionSec)) return s;
    }
    return null;
  }

  factory UnitDetail.fromJson(Map<String, dynamic> json) {
    final rawSegments = json['segments'];
    final segments = rawSegments is List
        ? rawSegments
            .whereType<Map>()
            .map((e) => Segment.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <Segment>[];
    segments.sort((a, b) => a.index.compareTo(b.index));
    return UnitDetail(
      unit: UnitInfo.fromJson(
          Map<String, dynamic>.from((json['unit'] as Map?) ?? const {})),
      segments: segments,
      streamPath: _toStr(json['streamPath']) ?? '',
    );
  }
}

/// Soal latihan (tanpa kunci dan pembahasan).
class PracticeItem {
  final int slotId;
  final int number;
  final int segmentIndex;
  final double startSec;
  final double endSec;
  final String? stimulus;
  final String stem;
  final Map<String, String> options;

  const PracticeItem({
    required this.slotId,
    required this.number,
    required this.segmentIndex,
    required this.startSec,
    required this.endSec,
    required this.stem,
    required this.options,
    this.stimulus,
  });

  factory PracticeItem.fromJson(Map<String, dynamic> json) {
    return PracticeItem(
      slotId: _toInt(json['slotId']),
      number: _toInt(json['number']),
      segmentIndex: _toInt(json['segmentIndex']),
      startSec: _toDouble(json['startSec']),
      endSec: _toDouble(json['endSec']),
      stimulus: _toStr(json['stimulus']),
      stem: _toStr(json['stem']) ?? '',
      options: _parseOptions(json['options']),
    );
  }
}

/// Respons `GET /api/student/units/:videoId/practice`.
class PracticeSet {
  final int publicationId;
  final List<PracticeItem> items;

  const PracticeSet({required this.publicationId, required this.items});

  factory PracticeSet.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    final items = raw is List
        ? raw
            .whereType<Map>()
            .map((e) => PracticeItem.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <PracticeItem>[];
    items.sort((a, b) => a.number.compareTo(b.number));
    return PracticeSet(publicationId: _toInt(json['publicationId']), items: items);
  }
}

class ExplanationStep {
  final int order;
  final String statement;

  const ExplanationStep({required this.order, required this.statement});

  factory ExplanationStep.fromJson(Map<String, dynamic> json) => ExplanationStep(
        order: _toInt(json['order']),
        statement: _toStr(json['statement']) ?? '',
      );
}

class DistractorExplanation {
  final String optionId;
  final String reason;

  const DistractorExplanation({required this.optionId, required this.reason});

  factory DistractorExplanation.fromJson(Map<String, dynamic> json) =>
      DistractorExplanation(
        optionId: _toStr(json['optionId']) ?? '',
        reason: _toStr(json['reason']) ?? '',
      );
}

/// Pembahasan: alasan kunci benar (prinsip, langkah, kesimpulan)
/// dan alasan tiap opsi lain salah.
class Explanation {
  final String principle;
  final List<ExplanationStep> steps;
  final String conclusion;
  final List<DistractorExplanation> distractorExplanations;

  const Explanation({
    required this.principle,
    required this.steps,
    required this.conclusion,
    required this.distractorExplanations,
  });

  static Explanation? fromJson(dynamic json) {
    if (json is! Map) return null;
    final rawSteps = json['steps'];
    final steps = rawSteps is List
        ? rawSteps
            .whereType<Map>()
            .map((e) => ExplanationStep.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <ExplanationStep>[];
    steps.sort((a, b) => a.order.compareTo(b.order));
    final rawDis = json['distractorExplanations'];
    final dis = rawDis is List
        ? rawDis
            .whereType<Map>()
            .map((e) =>
                DistractorExplanation.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <DistractorExplanation>[];
    dis.sort((a, b) => a.optionId.compareTo(b.optionId));
    return Explanation(
      principle: _toStr(json['principle']) ?? '',
      steps: steps,
      conclusion: _toStr(json['conclusion']) ?? '',
      distractorExplanations: dis,
    );
  }
}

class SegmentRef {
  final int segmentIndex;
  final double startSec;
  final double endSec;

  const SegmentRef({
    required this.segmentIndex,
    required this.startSec,
    required this.endSec,
  });

  static SegmentRef? fromJson(dynamic json) {
    if (json is! Map) return null;
    return SegmentRef(
      segmentIndex: _toInt(json['segmentIndex']),
      startSec: _toDouble(json['startSec']),
      endSec: _toDouble(json['endSec']),
    );
  }
}

class AttemptItem {
  final int slotId;
  final int number;
  final String? choice;
  final String answerKey;
  final bool correct;
  final String? stimulus;
  final String stem;
  final Map<String, String> options;
  final Explanation? explanation;
  final SegmentRef? segmentRef;

  const AttemptItem({
    required this.slotId,
    required this.number,
    required this.answerKey,
    required this.correct,
    required this.stem,
    required this.options,
    this.choice,
    this.stimulus,
    this.explanation,
    this.segmentRef,
  });

  bool get answered => choice != null && choice!.isNotEmpty;

  factory AttemptItem.fromJson(Map<String, dynamic> json) {
    return AttemptItem(
      slotId: _toInt(json['slotId']),
      number: _toInt(json['number']),
      choice: _toStr(json['choice']),
      answerKey: _toStr(json['answerKey']) ?? '',
      correct: json['correct'] == true,
      stimulus: _toStr(json['stimulus']),
      stem: _toStr(json['stem']) ?? '',
      options: _parseOptions(json['options']),
      explanation: Explanation.fromJson(json['explanation']),
      segmentRef: SegmentRef.fromJson(json['segmentRef']),
    );
  }
}

/// AttemptDto (ADR-0017 §8).
/// Hadiah latihan dari backend (ADR-0019): poin hanya untuk percobaan pertama.
class PracticeReward {
  final int pointsAwarded;
  final bool firstAttempt;
  final bool chapterCompleted;
  final int? courseProgress;

  const PracticeReward({
    required this.pointsAwarded,
    required this.firstAttempt,
    required this.chapterCompleted,
    this.courseProgress,
  });

  factory PracticeReward.fromJson(Map<String, dynamic> json) {
    final cp = json['courseProgress'];
    return PracticeReward(
      pointsAwarded: _toInt(json['pointsAwarded']),
      firstAttempt: json['firstAttempt'] == true,
      chapterCompleted: json['chapterCompleted'] == true,
      courseProgress: cp == null ? null : _toInt(cp),
    );
  }
}

class Attempt {
  final int id;
  final int publicationId;
  final int score;
  final int correct;
  final int total;
  final DateTime? submittedAt;
  final List<AttemptItem> items;
  /// Hanya ada pada respons kirim latihan.
  final PracticeReward? reward;

  const Attempt({
    required this.id,
    required this.publicationId,
    required this.score,
    required this.correct,
    required this.total,
    required this.items,
    this.submittedAt,
    this.reward,
  });

  factory Attempt.fromJson(Map<String, dynamic> json, {PracticeReward? reward}) {
    final raw = json['items'];
    final items = raw is List
        ? raw
            .whereType<Map>()
            .map((e) => AttemptItem.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <AttemptItem>[];
    items.sort((a, b) => a.number.compareTo(b.number));
    return Attempt(
      id: _toInt(json['id']),
      publicationId: _toInt(json['publicationId']),
      score: _toInt(json['score']),
      correct: _toInt(json['correct']),
      total: _toInt(json['total']),
      submittedAt: _toDate(json['submittedAt']),
      items: items,
      reward: reward,
    );
  }

  /// Membaca `{ "attempt": AttemptDto }`.
  static Attempt fromResponse(dynamic body) {
    final raw = body is Map ? body['attempt'] : null;
    if (raw is! Map) {
      throw const FormatException('Respons tidak berisi attempt');
    }
    final r = body is Map ? body['reward'] : null;
    return Attempt.fromJson(
      Map<String, dynamic>.from(raw),
      reward: r is Map ? PracticeReward.fromJson(Map<String, dynamic>.from(r)) : null,
    );
  }
}
