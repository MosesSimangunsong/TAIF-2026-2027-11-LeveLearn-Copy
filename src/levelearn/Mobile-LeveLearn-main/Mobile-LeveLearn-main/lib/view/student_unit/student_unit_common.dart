import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../service/student_unit_service.dart';
import '../../utils/colors.dart';
import '../../utils/student_unit_format.dart';
import '../login_screen.dart';

const Color kUnitPurple = Color(0xFF441F7F);
const Color kUnitBackground = Color(0xFFF7F4FB);
const Color kCorrectColor = Color(0xFF1AAD21);
const Color kWrongColor = Color(0xFFD32F2F);

/// Gaya teks konten soal/pembahasan dengan fallback font simbol logika.
TextStyle logicTextStyle({
  double fontSize = 15,
  FontWeight fontWeight = FontWeight.normal,
  Color color = Colors.black87,
  double height = 1.4,
}) {
  return TextStyle(
    fontFamily: 'DIN_Next_Rounded',
    fontFamilyFallback: kLogicFontFallback,
    fontSize: fontSize,
    fontWeight: fontWeight,
    color: color,
    height: height,
  );
}

PreferredSizeWidget unitAppBar(String title, {List<Widget>? actions}) {
  return AppBar(
    backgroundColor: kUnitPurple,
    foregroundColor: Colors.white,
    elevation: 0,
    title: Text(
      title,
      style: const TextStyle(
        fontFamily: 'DIN_Next_Rounded',
        fontWeight: FontWeight.bold,
        color: Colors.white,
        fontSize: 18,
      ),
    ),
    actions: actions,
  );
}

/// Sesi berakhir (401): sama dengan logout aplikasi — hapus data sesi lalu ke halaman masuk.
Future<void> handleUnauthorized(BuildContext context) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  final navigator = Navigator.of(context);
  final prefs = await SharedPreferences.getInstance();
  await prefs.clear();
  messenger?.showSnackBar(const SnackBar(
      content: Text('Sesi Anda berakhir. Silakan masuk kembali.')));
  navigator.pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const LoginScreen()),
    (route) => false,
  );
}

/// Menangani galat dari service. Mengembalikan pesan untuk ditampilkan,
/// atau null bila sudah ditangani (401 → halaman masuk).
String? describeError(BuildContext context, Object error) {
  if (error is StudentApiException) {
    if (error.isUnauthorized) {
      handleUnauthorized(context);
      return null;
    }
    return error.message;
  }
  return 'Terjadi kesalahan: $error';
}

class UnitLoadingView extends StatelessWidget {
  final String? message;
  const UnitLoadingView({super.key, this.message});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const CircularProgressIndicator(color: AppColors.primaryColor),
          if (message != null) ...[
            const SizedBox(height: 12),
            Text(message!, style: const TextStyle(color: Colors.black54)),
          ],
        ],
      ),
    );
  }
}

class UnitMessageView extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? message;
  final VoidCallback? onRetry;

  const UnitMessageView({
    super.key,
    required this.icon,
    required this.title,
    this.message,
    this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 56, color: AppColors.primaryColor.withValues(alpha: 0.6)),
            const SizedBox(height: 16),
            Text(title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.bold,
                    color: kUnitPurple)),
            if (message != null) ...[
              const SizedBox(height: 8),
              Text(message!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.black54)),
            ],
            if (onRetry != null) ...[
              const SizedBox(height: 20),
              ElevatedButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh),
                label: const Text('Coba lagi'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: kUnitPurple,
                  foregroundColor: Colors.white,
                  shape: const StadiumBorder(),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class UnitErrorView extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;
  const UnitErrorView({super.key, required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return UnitMessageView(
      icon: Icons.cloud_off_rounded,
      title: 'Gagal memuat data',
      message: message,
      onRetry: onRetry,
    );
  }
}

/// Info kecil (ikon + teks) untuk baris metadata.
class UnitMetaChip extends StatelessWidget {
  final IconData icon;
  final String text;
  final Color color;
  const UnitMetaChip(
      {super.key, required this.icon, required this.text, this.color = Colors.black54});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: color),
        const SizedBox(width: 4),
        Text(text, style: TextStyle(fontSize: 13, color: color)),
      ],
    );
  }
}

BoxDecoration unitCardDecoration({Color? borderColor, Color color = Colors.white}) {
  return BoxDecoration(
    color: color,
    borderRadius: BorderRadius.circular(18),
    border: Border.all(color: borderColor ?? const Color(0xFFE6DDF3)),
    boxShadow: [
      BoxShadow(
        color: kUnitPurple.withValues(alpha: 0.08),
        blurRadius: 10,
        offset: const Offset(0, 4),
      ),
    ],
  );
}
