import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../global_var.dart';
import '../model/student_unit.dart';

/// Galat API mahasiswa. Format body backend: `{ "message", "code" }` (ADR-0017).
class StudentApiException implements Exception {
  final int statusCode;
  final String? code;
  final String message;

  const StudentApiException(this.statusCode, this.message, {this.code});

  bool get isUnauthorized => statusCode == 401;
  bool get isNotFound => statusCode == 404;

  @override
  String toString() => message;
}

/// Jawaban yang dikirim; `choice` null berarti tidak dijawab.
class PracticeAnswer {
  final int slotId;
  final String? choice;

  const PracticeAnswer({required this.slotId, this.choice});

  Map<String, dynamic> toJson() => {'slotId': slotId, 'choice': choice};
}

/// Klien API mahasiswa (ADR-0017 §8): unit terbit, latihan, dan percobaan.
/// Token JWT dibaca dari SharedPreferences (`token`, disimpan saat login).
class StudentUnitService {
  static String get _apiPath => "${GlobalVar.baseUrl}/api";

  /// Dapat diganti di pengujian.
  static http.Client? clientOverride;
  static Future<String?> Function()? tokenOverride;

  static const Duration _timeout = Duration(seconds: 20);

  static Future<String?> _token() async {
    if (tokenOverride != null) return tokenOverride!();
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('token');
  }

  static Future<Map<String, String>> _headers({bool json = false}) async {
    final token = await _token();
    return {
      'Accept': 'application/json',
      if (json) 'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
  }

  static Future<dynamic> _send(
      Future<http.Response> Function(http.Client c) call) async {
    final client = clientOverride ?? http.Client();
    try {
      final response = await call(client).timeout(_timeout);
      dynamic body;
      if (response.body.isNotEmpty) {
        try {
          body = jsonDecode(utf8.decode(response.bodyBytes));
        } catch (_) {
          body = null;
        }
      }
      if (response.statusCode >= 200 && response.statusCode < 300) {
        return body;
      }
      String? code;
      String? message;
      if (body is Map) {
        code = body['code']?.toString();
        message = body['message']?.toString();
      }
      throw StudentApiException(
        response.statusCode,
        message ?? _defaultMessage(response.statusCode),
        code: code,
      );
    } on TimeoutException {
      throw const StudentApiException(
          0, 'Waktu koneksi habis. Coba lagi nanti.');
    } on SocketException {
      throw const StudentApiException(0,
          'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } on http.ClientException {
      throw const StudentApiException(0,
          'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      if (clientOverride == null) client.close();
    }
  }

  static String _defaultMessage(int status) {
    switch (status) {
      case 401:
        return 'Sesi Anda berakhir. Silakan masuk kembali.';
      case 403:
        return 'Anda tidak memiliki akses ke course ini.';
      case 404:
        return 'Unit tidak ditemukan atau belum diterbitkan.';
      default:
        return 'Terjadi kesalahan pada server ($status).';
    }
  }

  static Future<List<UnitSummary>> getUnits(int courseId, {int? chapterId}) async {
    final headers = await _headers();
    final query = chapterId == null ? '' : '?chapterId=$chapterId';
    final body = await _send((c) => c.get(
        Uri.parse('$_apiPath/student/courses/$courseId/units$query'),
        headers: headers));
    return UnitSummary.listFromResponse(body);
  }

  static Future<UnitDetail> getUnitDetail(int videoId) async {
    final headers = await _headers();
    final body = await _send((c) =>
        c.get(Uri.parse('$_apiPath/student/units/$videoId'), headers: headers));
    return UnitDetail.fromJson(Map<String, dynamic>.from(body as Map));
  }

  static Future<PracticeSet> getPractice(int videoId) async {
    final headers = await _headers();
    final body = await _send((c) => c.get(
        Uri.parse('$_apiPath/student/units/$videoId/practice'),
        headers: headers));
    return PracticeSet.fromJson(Map<String, dynamic>.from(body as Map));
  }

  static Future<Attempt> submitAttempt(
    int videoId, {
    required int publicationId,
    required List<PracticeAnswer> answers,
  }) async {
    final headers = await _headers(json: true);
    final payload = jsonEncode({
      'publicationId': publicationId,
      'answers': answers.map((a) => a.toJson()).toList(),
    });
    final body = await _send((c) => c.post(
        Uri.parse('$_apiPath/student/units/$videoId/practice/attempts'),
        headers: headers,
        body: payload));
    return Attempt.fromResponse(body);
  }

  /// Percobaan terakhir, atau null bila belum pernah (404).
  static Future<Attempt?> getLatestAttempt(int videoId) async {
    final headers = await _headers();
    try {
      final body = await _send((c) => c.get(
          Uri.parse(
              '$_apiPath/student/units/$videoId/practice/attempts/latest'),
          headers: headers));
      return Attempt.fromResponse(body);
    } on StudentApiException catch (e) {
      if (e.isNotFound) return null;
      rethrow;
    }
  }

  /// URL stream: base + streamPath + `?token=<JWT>` (token di-encode).
  static String buildStreamUrl(String streamPath, String? token) {
    final path = streamPath.startsWith('http')
        ? GlobalVar.formatImageUrl(streamPath)
        : '${GlobalVar.baseUrl}${streamPath.startsWith('/') ? '' : '/'}$streamPath';
    if (token == null || token.isEmpty) return path;
    final sep = path.contains('?') ? '&' : '?';
    return '$path${sep}token=${Uri.encodeQueryComponent(token)}';
  }

  static Future<String> getStreamUrl(String streamPath) async {
    return buildStreamUrl(streamPath, await _token());
  }
}
