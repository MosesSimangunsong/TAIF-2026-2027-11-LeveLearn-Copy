import 'dart:convert';

import 'package:app/model/student_unit.dart';
import 'package:app/service/student_unit_service.dart';
import 'package:app/utils/student_unit_format.dart';
import 'package:flutter_test/flutter_test.dart';

import 'student_unit_fixtures.dart';

void main() {
  group('Parsing model API mahasiswa (ADR-0017 §8)', () {
    test('UnitSummary dari daftar unit', () {
      final units = UnitSummary.listFromResponse(jsonDecode(unitsJson));
      expect(units, hasLength(2));
      final u = units.first;
      expect(u.videoId, 7);
      expect(u.title, 'Modus Ponens dalam Sistem Hilbert');
      expect(u.materialGroup, 'DEDUKSI_HILBERT');
      expect(u.durationSec, closeTo(1450.2, 1e-9));
      expect(u.segmentCount, 4);
      expect(u.questionCount, 11);
      expect(u.chapter?.name, 'Sistem Deduksi');
      expect(u.publicationId, 3);
      expect(u.publishedAt, isNotNull);
      expect(u.lastAttempt?.score, 82);
      expect(u.lastAttempt?.correct, 9);
      expect(units[1].chapter, isNull);
      expect(units[1].lastAttempt, isNull);
      expect(units[1].durationSec, 600.0);
    });

    test('UnitDetail: segmen diurutkan per index, streamPath, segmentAt', () {
      final d = UnitDetail.fromJson(jsonDecode(unitDetailJson));
      expect(d.unit.courseId, 1);
      expect(d.streamPath, '/api/videos/7/stream');
      expect(d.segments.map((s) => s.index), [1, 2]);
      expect(d.segments.first.segmentId, 17);
      expect(d.segments[1].questionCount, 0);
      expect(d.questionCount, 3);
      expect(d.segmentAt(0)?.index, 1);
      expect(d.segmentAt(327.3)?.index, 1);
      expect(d.segmentAt(327.4)?.index, 2);
      expect(d.segmentAt(700), isNull);
    });

    test('PracticeItem tanpa kunci, simbol logika utuh', () {
      final set = PracticeSet.fromJson(jsonDecode(practiceJson));
      expect(set.publicationId, 3);
      expect(set.items, hasLength(2));
      final first = set.items.first;
      expect(first.slotId, 31);
      expect(first.stimulus, isNull);
      expect(first.options.keys, ['A', 'B', 'C', 'D']);
      expect(first.options['B'], '¬p');
      expect(first.stem, contains('p → q'));
      expect(set.items[1].stimulus, contains('⊢'));
      expect(set.items[1].options['A'], '(p → q) ∧ (q → p)');
      expect(set.items[1].options['B'], 'p ∨ q');
    });

    test('Attempt: item diurutkan per number, pembahasan dan segmentRef', () {
      final a = Attempt.fromResponse(jsonDecode(attemptJson));
      expect(a.id, 9);
      expect(a.score, 50);
      expect(a.correct, 1);
      expect(a.total, 2);
      expect(a.items.map((i) => i.number), [1, 2]);
      final i1 = a.items.first;
      expect(i1.choice, 'A');
      expect(i1.answerKey, 'A');
      expect(i1.correct, isTrue);
      expect(i1.explanation!.steps.map((s) => s.order), [1, 2]);
      expect(i1.explanation!.distractorExplanations.map((d) => d.optionId),
          ['B', 'C', 'D']);
      expect(i1.segmentRef!.segmentIndex, 2);
      expect(i1.segmentRef!.startSec, closeTo(327.4, 1e-9));
      final i2 = a.items[1];
      expect(i2.choice, isNull);
      expect(i2.answered, isFalse);
      expect(i2.correct, isFalse);
    });

    test('Attempt.fromResponse menolak respons tanpa attempt', () {
      expect(() => Attempt.fromResponse({'foo': 1}), throwsFormatException);
    });
  });

  group('Format waktu', () {
    test('mm:ss dan rentang', () {
      expect(formatTimestamp(0), '00:00');
      expect(formatTimestamp(327.4), '05:27');
      expect(formatTimestamp(654.0), '10:54');
      expect(formatTimestamp(3725), '1:02:05');
      expect(formatTimeRange(327.4, 654.0), '05:27–10:54');
    });

    test('label MaterialGroup', () {
      expect(materialGroupLabel('DEDUKSI_HILBERT'), 'Deduksi Hilbert');
      expect(materialGroupLabel('BDD'), 'Binary Decision Diagram');
    });
  });

  test('URL stream memakai token yang di-encode', () {
    final url = StudentUnitService.buildStreamUrl('/api/videos/7/stream', 'a.b+c/=');
    expect(url, endsWith('/api/videos/7/stream?token=a.b%2Bc%2F%3D'));
    expect(url, startsWith('http://'));
  });
}
