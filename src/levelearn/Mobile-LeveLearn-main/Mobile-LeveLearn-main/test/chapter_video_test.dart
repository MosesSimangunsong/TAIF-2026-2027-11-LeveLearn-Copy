// ADR-0019 / LV-035: chapter Materi Video dan hadiah latihan.
import 'dart:convert';

import 'package:app/model/chapter.dart';
import 'package:app/model/student_unit.dart';
import 'package:app/service/student_unit_service.dart';
import 'package:app/view/student_unit/practice_result_screen.dart';
import 'package:app/view/student_unit/unit_list_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'student_unit_fixtures.dart';

http.Response _json(String body, [int status = 200]) => http.Response.bytes(
      utf8.encode(body),
      status,
      headers: {'content-type': 'application/json; charset=utf-8'},
    );

Map<String, dynamic> _chapterJson({String? type}) => {
      'id': 5,
      'name': 'Sistem Deduksi Hilbert',
      'description': 'x',
      'level': 4,
      'courseId': 15,
      'isCheckpoint': 0,
      if (type != null) 'type': type,
      'createdAt': '2026-11-21T00:00:00.000Z',
      'updatedAt': '2026-11-21T00:00:00.000Z',
    };

Attempt _attemptWithReward(Map<String, dynamic>? reward) {
  final body = Map<String, dynamic>.from(jsonDecode(attemptJson) as Map);
  if (reward != null) body['reward'] = reward;
  return Attempt.fromResponse(body);
}

void main() {
  tearDown(() {
    StudentUnitService.clientOverride = null;
    StudentUnitService.tokenOverride = null;
  });

  test('jenis chapter: bawaan REGULAR, VIDEO terbaca', () {
    final biasa = Chapter.fromJson(_chapterJson());
    expect(biasa.type, 'REGULAR');
    expect(biasa.isVideo, isFalse);
    final video = Chapter.fromJson(_chapterJson(type: 'VIDEO'));
    expect(video.isVideo, isTrue);
  });

  test('hadiah latihan terbaca dari respons kirim', () {
    final a = _attemptWithReward({
      'pointsAwarded': 50,
      'firstAttempt': true,
      'chapterCompleted': true,
      'courseProgress': 17,
    });
    expect(a.reward!.pointsAwarded, 50);
    expect(a.reward!.chapterCompleted, isTrue);
    expect(a.reward!.courseProgress, 17);
    expect(_attemptWithReward(null).reward, isNull);
  });

  testWidgets('daftar unit chapter video memakai filter chapterId dan nama chapter', (tester) async {
    final requests = <http.Request>[];
    StudentUnitService.tokenOverride = () async => 'jwt-uji';
    StudentUnitService.clientOverride = MockClient((req) async {
      requests.add(req);
      return _json(unitsJson);
    });
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const MaterialApp(
        home: UnitListScreen(
            courseId: 15, courseName: 'Logika Informatika', chapterId: 5, chapterName: 'Sistem Deduksi Hilbert')));
    await tester.pumpAndSettle();

    expect(requests.single.url.path, '/api/student/courses/15/units');
    expect(requests.single.url.queryParameters['chapterId'], '5');
    expect(find.text('Sistem Deduksi Hilbert'), findsOneWidget);
  });

  testWidgets('hasil latihan menampilkan poin dan chapter selesai', (tester) async {
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(MaterialApp(
        home: PracticeResultScreen(
            videoId: 7,
            unitTitle: 'Modus Ponens',
            attempt: _attemptWithReward(
                {'pointsAwarded': 50, 'firstAttempt': true, 'chapterCompleted': true, 'courseProgress': 17}))));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('reward-banner')), findsOneWidget);
    expect(find.text('+50 poin'), findsOneWidget);
    expect(find.textContaining('Chapter selesai'), findsOneWidget);

    await tester.pumpWidget(MaterialApp(
        home: PracticeResultScreen(
            key: UniqueKey(),
            videoId: 7,
            unitTitle: 'Modus Ponens',
            attempt: _attemptWithReward(
                {'pointsAwarded': 0, 'firstAttempt': false, 'chapterCompleted': false, 'courseProgress': 17}))));
    await tester.pumpAndSettle();
    expect(find.text('Latihan ulang tidak menambah poin'), findsOneWidget);
    expect(find.textContaining('Chapter selesai'), findsNothing);
  });
}
