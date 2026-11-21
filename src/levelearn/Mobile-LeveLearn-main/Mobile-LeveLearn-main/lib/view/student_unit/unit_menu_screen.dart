import 'package:flutter/material.dart';

import '../../model/student_unit.dart';
import '../../service/student_unit_service.dart';
import '../../utils/student_unit_format.dart';
import 'practice_result_screen.dart';
import 'practice_screen.dart';
import 'student_unit_common.dart';
import 'unit_watch_screen.dart';

/// M2 — Menu unit: pilih "Tonton per segmen" atau "Latihan soal".
class UnitMenuScreen extends StatefulWidget {
  final int videoId;
  final String? title;

  const UnitMenuScreen({super.key, required this.videoId, this.title});

  @override
  State<UnitMenuScreen> createState() => _UnitMenuScreenState();
}

class _UnitMenuScreenState extends State<UnitMenuScreen> {
  UnitDetail? _detail;
  Attempt? _lastAttempt;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait<Object?>([
        StudentUnitService.getUnitDetail(widget.videoId),
        // Skor terakhir bersifat pelengkap: galat selain 401 tidak menggagalkan menu.
        StudentUnitService.getLatestAttempt(widget.videoId).catchError((Object e) {
          if (e is StudentApiException && e.isUnauthorized) throw e;
          debugPrint('Gagal memuat percobaan terakhir: $e');
          return null;
        }),
      ]);
      if (!mounted) return;
      setState(() {
        _detail = results[0] as UnitDetail;
        _lastAttempt = results[1] as Attempt?;
      });
    } catch (e) {
      if (!mounted) return;
      final msg = describeError(context, e);
      setState(() => _error = msg);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openWatch() {
    final detail = _detail!;
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => UnitWatchScreen(videoId: widget.videoId, detail: detail),
      ),
    );
  }

  Future<void> _openPractice() async {
    final detail = _detail!;
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PracticeScreen(
          videoId: widget.videoId,
          unitTitle: detail.unit.title,
        ),
      ),
    );
    if (mounted) _load();
  }

  void _openLastResult() {
    final attempt = _lastAttempt;
    if (attempt == null) return;
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PracticeResultScreen(
          videoId: widget.videoId,
          unitTitle: _detail?.unit.title ?? widget.title ?? '',
          attempt: attempt,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kUnitBackground,
      appBar: unitAppBar('Detail Unit'),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading && _detail == null) {
      return const UnitLoadingView(message: 'Memuat unit...');
    }
    if (_error != null && _detail == null) {
      return UnitErrorView(message: _error!, onRetry: _load);
    }
    final detail = _detail!;
    final unit = detail.unit;
    final questionCount = detail.questionCount;
    return RefreshIndicator(
      color: kUnitPurple,
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          Container(
            padding: const EdgeInsets.all(18),
            decoration: unitCardDecoration(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  [
                    if (unit.chapter != null) unit.chapter!.name,
                    materialGroupLabel(unit.materialGroup),
                  ].join(' · '),
                  style: const TextStyle(fontSize: 12, color: Colors.black54),
                ),
                const SizedBox(height: 6),
                Text(unit.title,
                    style: logicTextStyle(
                        fontSize: 19, fontWeight: FontWeight.bold, color: kUnitPurple)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 12,
                  runSpacing: 4,
                  children: [
                    UnitMetaChip(
                        icon: Icons.timer_outlined,
                        text: formatTimestamp(unit.durationSec)),
                    UnitMetaChip(
                        icon: Icons.view_agenda_outlined,
                        text: '${detail.segments.length} segmen'),
                    UnitMetaChip(
                        icon: Icons.quiz_outlined, text: '$questionCount soal'),
                  ],
                ),
              ],
            ),
          ),
          if (_lastAttempt != null) ...[
            const SizedBox(height: 14),
            _buildLastAttemptCard(_lastAttempt!),
          ],
          const SizedBox(height: 22),
          const Text('Pilih metode belajar',
              style: TextStyle(
                  fontWeight: FontWeight.bold, fontSize: 16, color: kUnitPurple)),
          const SizedBox(height: 12),
          _MenuOption(
            icon: Icons.play_circle_fill_rounded,
            title: 'Tonton per segmen',
            subtitle:
                '${detail.segments.length} segmen · ketuk segmen untuk melompat ke bagian video',
            onTap: _openWatch,
          ),
          const SizedBox(height: 12),
          _MenuOption(
            icon: Icons.edit_note_rounded,
            title: 'Latihan soal',
            subtitle: questionCount > 0
                ? '$questionCount soal pilihan ganda · pembahasan muncul setelah jawaban dikirim'
                : 'Belum ada soal terbit untuk unit ini',
            onTap: questionCount > 0 ? _openPractice : null,
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFFFF8E1),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.lightbulb_outline, color: Color(0xFFF9A825)),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Setiap pembahasan menautkan ke segmen video asal soal, sehingga kamu bisa menonton ulang bagian yang relevan.',
                    style: TextStyle(fontSize: 13, color: Colors.black87),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLastAttemptCard(Attempt attempt) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: unitCardDecoration(borderColor: kCorrectColor.withValues(alpha: 0.4)),
      child: Row(
        children: [
          CircleAvatar(
            radius: 24,
            backgroundColor: kCorrectColor.withValues(alpha: 0.12),
            child: Text('${attempt.score}',
                style: const TextStyle(
                    fontWeight: FontWeight.bold, color: kCorrectColor, fontSize: 16)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Skor latihan terakhir',
                    style: TextStyle(fontWeight: FontWeight.bold)),
                Text('Benar ${attempt.correct} dari ${attempt.total} soal',
                    style: const TextStyle(fontSize: 13, color: Colors.black54)),
              ],
            ),
          ),
          TextButton(
            onPressed: _openLastResult,
            child: const Text('Lihat pembahasan',
                style: TextStyle(color: kUnitPurple)),
          ),
        ],
      ),
    );
  }
}

class _MenuOption extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  const _MenuOption({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return Opacity(
      opacity: enabled ? 1 : 0.55,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Ink(
            padding: const EdgeInsets.all(16),
            decoration: unitCardDecoration(),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: kUnitPurple,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Icon(icon, color: Colors.white, size: 28),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                              color: kUnitPurple)),
                      const SizedBox(height: 4),
                      Text(subtitle,
                          style: const TextStyle(fontSize: 13, color: Colors.black54)),
                    ],
                  ),
                ),
                const Icon(Icons.arrow_forward_rounded, color: kUnitPurple),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
