import 'dart:convert';

import 'package:app/model/student_unit.dart';
import 'package:app/service/student_unit_service.dart';
import 'package:app/view/student_unit/practice_result_screen.dart';
import 'package:app/view/student_unit/practice_screen.dart';
import 'package:app/view/student_unit/unit_list_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:app/view/login_screen.dart';

import 'student_unit_fixtures.dart';

http.Response _json(String body, [int status = 200]) => http.Response.bytes(
      utf8.encode(body),
      status,
      headers: {'content-type': 'application/json; charset=utf-8'},
    );

void main() {
  late List<http.Request> requests;

  setUp(() {
    requests = [];
    StudentUnitService.tokenOverride = () async => 'jwt-uji';
  });

  tearDown(() {
    StudentUnitService.clientOverride = null;
    StudentUnitService.tokenOverride = null;
  });

  void useBigScreen(WidgetTester tester) {
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
  }

  testWidgets('M1 menampilkan unit terbit dan skor terakhir', (tester) async {
    useBigScreen(tester);
    StudentUnitService.clientOverride = MockClient((req) async {
      requests.add(req);
      return _json(unitsJson);
    });
    await tester.pumpWidget(const MaterialApp(
        home: UnitListScreen(courseId: 1, courseName: 'Logika Informatika')));
    await tester.pumpAndSettle();

    expect(requests.single.url.path, '/api/student/courses/1/units');
    expect(requests.single.headers['Authorization'], 'Bearer jwt-uji');
    expect(find.text('Modus Ponens dalam Sistem Hilbert'), findsOneWidget);
    expect(find.text('Tabel Kebenaran'), findsOneWidget);
    expect(find.text('Skor terakhir 82 (9/11)'), findsOneWidget);
    expect(find.text('4 segmen'), findsOneWidget);
    expect(find.text('11 soal'), findsOneWidget);
  });

  testWidgets('M1 status kosong dan galat', (tester) async {
    StudentUnitService.clientOverride =
        MockClient((req) async => _json('{"items": []}'));
    await tester.pumpWidget(const MaterialApp(home: UnitListScreen(courseId: 1)));
    await tester.pumpAndSettle();
    expect(find.text('Belum ada unit video'), findsOneWidget);

    StudentUnitService.clientOverride = MockClient((req) async =>
        _json('{"message":"Server sedang bermasalah","code":"INTERNAL_ERROR"}', 500));
    await tester.pumpWidget(MaterialApp(home: UnitListScreen(key: UniqueKey(), courseId: 2)));
    await tester.pumpAndSettle();
    expect(find.text('Gagal memuat data'), findsOneWidget);
    expect(find.text('Server sedang bermasalah'), findsOneWidget);
  });

  testWidgets(
      'M4 tanpa kunci/pembahasan; setelah kirim, M5 menampilkan skor dan pembahasan',
      (tester) async {
    useBigScreen(tester);
    Map<String, dynamic>? submitted;
    StudentUnitService.clientOverride = MockClient((req) async {
      requests.add(req);
      if (req.method == 'POST') {
        submitted = jsonDecode(req.body) as Map<String, dynamic>;
        return _json(attemptJson, 201);
      }
      return _json(practiceJson);
    });

    await tester.pumpWidget(const MaterialApp(
        home: PracticeScreen(videoId: 7, unitTitle: 'Modus Ponens dalam Sistem Hilbert')));
    await tester.pumpAndSettle();

    // Soal 1 tampil dengan simbol logika; tidak ada kunci maupun pembahasan.
    expect(find.text('Soal 1 dari 2'), findsOneWidget);
    expect(find.text('Dari p → q dan p, kesimpulan yang sah adalah …'), findsOneWidget);
    expect(find.text('¬p'), findsOneWidget);
    expect(find.text('Segmen 1 · 00:00–05:27'), findsOneWidget);
    expect(find.textContaining('Kunci'), findsNothing);
    expect(find.text('Pembahasan'), findsNothing);
    expect(find.textContaining('Modus ponens:'), findsNothing);

    await tester.tap(find.text('q'));
    await tester.pump();
    expect(find.text('1/2 terjawab'), findsOneWidget);

    await tester.tap(find.text('Lanjut ke soal 2'));
    await tester.pumpAndSettle();
    expect(find.text('Soal 2 dari 2'), findsOneWidget);
    expect(find.text('Diketahui ⊢ (p ∧ q) → p'), findsOneWidget);

    // Kirim dengan satu soal belum dijawab → peringatan, lalu konfirmasi.
    await tester.tap(find.byKey(const Key('practice-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Kirim jawaban?'), findsOneWidget);
    expect(find.textContaining('1 soal belum dijawab (nomor 2)'), findsOneWidget);
    await tester.tap(find.text('Ya, kirim'));
    await tester.pumpAndSettle();

    expect(requests.last.url.path, '/api/student/units/7/practice/attempts');
    expect(submitted!['publicationId'], 3);
    expect(submitted!['answers'], [
      {'slotId': 31, 'choice': 'A'},
      {'slotId': 32, 'choice': null},
    ]);

    // M5
    expect(find.text('Hasil Latihan'), findsOneWidget);
    expect(find.byKey(const Key('result-score')), findsOneWidget);
    expect(find.text('50'), findsOneWidget);
    expect(find.text('Benar 1 dari 2 soal'), findsOneWidget);
    expect(find.byKey(const Key('review-chip-1')), findsOneWidget);
    expect(find.byKey(const Key('review-chip-2')), findsOneWidget);
    expect(find.text('Tidak dijawab'), findsOneWidget);
  });

  testWidgets('M5: pembahasan terbuka setelah soal diketuk, tombol Lihat Segmen',
      (tester) async {
    useBigScreen(tester);
    final attempt = Attempt.fromResponse(jsonDecode(attemptJson));
    await tester.pumpWidget(MaterialApp(
      home: PracticeResultScreen(
          videoId: 7, unitTitle: 'Modus Ponens', attempt: attempt),
    ));
    await tester.pumpAndSettle();

    // Tertutup: isi pembahasan belum tampil.
    expect(find.text('Kenapa A benar'), findsNothing);
    expect(find.textContaining('Lihat Segmen'), findsNothing);

    await tester.tap(find.byKey(const Key('attempt-item-1')));
    await tester.pumpAndSettle();

    expect(find.text('Pembahasan'), findsOneWidget);
    expect(find.text('Kenapa A benar'), findsOneWidget);
    expect(find.text('Modus ponens: dari p → q dan p dapat diturunkan q.'), findsOneWidget);
    expect(find.text('Premis: p → q dan p.'), findsOneWidget);
    expect(find.text('Terapkan modus ponens sehingga ⊢ q.'), findsOneWidget);
    expect(find.text('Kesimpulannya q, jadi A benar.'), findsOneWidget);
    expect(find.text('Kenapa opsi lain salah'), findsOneWidget);
    expect(find.textContaining('p diketahui benar.', findRichText: true), findsOneWidget);
    expect(find.text('Jawaban Anda · Kunci'), findsOneWidget);
    expect(find.text('Lihat Segmen 2 · 05:27–10:54'), findsOneWidget);

    // Bagian pembahasan dapat ditutup.
    await tester.tap(find.text('Kenapa A benar'));
    await tester.pumpAndSettle();
    expect(find.text('Kesimpulannya q, jadi A benar.'), findsNothing);

    // Chip soal 2 membuka soal yang tidak dijawab.
    await tester.tap(find.byKey(const Key('review-chip-2')));
    await tester.pumpAndSettle();
    expect(find.text('Anda tidak menjawab soal ini.'), findsOneWidget);
    expect(find.text('Kunci'), findsOneWidget);
    expect(find.text('p ↔ q ≡ (p → q) ∧ (q → p)'), findsOneWidget);
    expect(find.text('Lihat Segmen 1 · 00:00–05:27'), findsOneWidget);
  });

  testWidgets('401 mengarahkan ke halaman masuk', (tester) async {
    // SharedPreferences dipakai saat logout paksa.
    SharedPreferences.setMockInitialValues({'token': 'kedaluwarsa', 'userId': 5});
    StudentUnitService.clientOverride = MockClient((req) async =>
        _json('{"message":"Token tidak valid","code":"UNAUTHORIZED"}', 401));
    await tester.pumpWidget(const MaterialApp(home: UnitListScreen(courseId: 1)));
    await tester.pumpAndSettle();
    expect(find.byType(UnitListScreen), findsNothing);
    expect(find.byType(LoginScreen), findsOneWidget);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('token'), isNull);
  });
}
