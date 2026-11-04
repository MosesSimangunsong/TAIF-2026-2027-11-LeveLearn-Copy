import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

class GlobalVar {
  static final GlobalVar _instance = GlobalVar._internal();

  factory GlobalVar() => _instance;

  GlobalVar._internal();

  static int userId = 0;
  static String userName = "";

  // Dapat diubah ketika menjalankan Flutter menggunakan --dart-define.
  static const String serverIp = String.fromEnvironment(
    'SERVER_IP',
    defaultValue: '127.0.0.1',
  );

  static const String backendPort = String.fromEnvironment(
    'BACKEND_PORT',
    defaultValue: '7000',
  );

  static const String essayGraderPort = String.fromEnvironment(
    'ESSAY_GRADER_PORT',
    defaultValue: '8081',
  );

  static String get serviceHost {
    if (kIsWeb) {
      return '127.0.0.1';
    }

    return serverIp;
  }

  static String get baseUrl {
    return 'http://$serviceHost:$backendPort';
  }

  // Penamaan lama dipertahankan agar service lain tidak error.
  static String get similiarityEssayUrl {
    return 'http://$serviceHost:$essayGraderPort/evaluate/';
  }

  static String formatImageUrl(String? url) {
    if (url == null || url.isEmpty) {
      return "";
    }

    if (url.startsWith('lib/assets/') || url.startsWith('assets/')) {
      return url;
    }

    var formattedUrl = url;

    // Pada perangkat Android, localhost harus diganti IP komputer.
    if (!kIsWeb) {
      formattedUrl = formattedUrl
          .replaceFirst('localhost', serverIp)
          .replaceFirst('127.0.0.1', serverIp);
    }

    if (!formattedUrl.startsWith('http')) {
      return '$baseUrl$formattedUrl';
    }

    return formattedUrl;
  }

  static const Color primaryColor = Color.fromARGB(255, 68, 31, 127);
  static const Color secondaryColor = Color.fromARGB(255, 26, 173, 33);
  static const Color accentColor = Color.fromARGB(255, 221, 200, 255);
}

final globalVars = GlobalVar();