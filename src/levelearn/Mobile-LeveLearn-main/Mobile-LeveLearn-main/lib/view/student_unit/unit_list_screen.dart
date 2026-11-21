import 'package:flutter/material.dart';

import '../../model/student_unit.dart';
import '../../service/student_unit_service.dart';
import '../../utils/student_unit_format.dart';
import 'student_unit_common.dart';
import 'unit_menu_screen.dart';

/// M1 — Daftar unit video terbit pada satu course, atau satu chapter Materi Video (ADR-0019).
class UnitListScreen extends StatefulWidget {
  final int courseId;
  final String? courseName;
  final int? chapterId;
  final String? chapterName;

  const UnitListScreen({
    super.key,
    required this.courseId,
    this.courseName,
    this.chapterId,
    this.chapterName,
  });

  @override
  State<UnitListScreen> createState() => _UnitListScreenState();
}

class _UnitListScreenState extends State<UnitListScreen> {
  List<UnitSummary>? _units;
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
      final units = await StudentUnitService.getUnits(widget.courseId, chapterId: widget.chapterId);
      if (!mounted) return;
      setState(() => _units = units);
    } catch (e) {
      if (!mounted) return;
      final msg = describeError(context, e);
      setState(() => _error = msg);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openUnit(UnitSummary unit) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => UnitMenuScreen(videoId: unit.videoId, title: unit.title),
      ),
    );
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kUnitBackground,
      appBar: unitAppBar('Video Pembelajaran'),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading && _units == null) {
      return const UnitLoadingView(message: 'Memuat unit...');
    }
    if (_error != null && _units == null) {
      return UnitErrorView(message: _error!, onRetry: _load);
    }
    final units = _units ?? const <UnitSummary>[];
    return RefreshIndicator(
      color: kUnitPurple,
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          _buildHeader(units),
          const SizedBox(height: 20),
          if (units.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 40),
              child: UnitMessageView(
                icon: Icons.video_library_outlined,
                title: 'Belum ada unit video',
                message:
                    'Dosen belum menerbitkan unit video di sini. Tarik ke bawah untuk memuat ulang.',
              ),
            )
          else
            ..._buildGroupedList(units),
        ],
      ),
    );
  }

  Widget _buildHeader(List<UnitSummary> units) {
    final totalSec = units.fold<double>(0, (s, u) => s + u.durationSec);
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
            colors: [Color(0xFF5E2B99), kUnitPurple]),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            widget.chapterName ?? widget.courseName ?? 'Course',
            style: const TextStyle(
                color: Colors.white,
                fontSize: 18,
                fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 4),
          const Text(
            'Unit video yang telah diterbitkan dosen',
            style: TextStyle(color: Colors.white70, fontSize: 13),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 16,
            runSpacing: 6,
            children: [
              UnitMetaChip(
                  icon: Icons.video_library_rounded,
                  text: '${units.length} unit',
                  color: Colors.white),
              UnitMetaChip(
                  icon: Icons.schedule_rounded,
                  text: '${(totalSec / 60).round()} menit total',
                  color: Colors.white),
            ],
          ),
        ],
      ),
    );
  }

  /// Unit dikelompokkan per chapter (urutan kemunculan dari API dipertahankan).
  List<Widget> _buildGroupedList(List<UnitSummary> units) {
    final groups = <String, List<UnitSummary>>{};
    for (final u in units) {
      groups.putIfAbsent(u.chapter?.name ?? 'Tanpa chapter', () => []).add(u);
    }
    final widgets = <Widget>[];
    var counter = 0;
    groups.forEach((chapter, list) {
      widgets.add(Padding(
        padding: const EdgeInsets.only(bottom: 10, top: 4),
        child: Text(
          chapter,
          style: const TextStyle(
              fontWeight: FontWeight.bold, fontSize: 15, color: kUnitPurple),
        ),
      ));
      for (final u in list) {
        counter++;
        widgets.add(_UnitCard(unit: u, number: counter, onTap: () => _openUnit(u)));
      }
      widgets.add(const SizedBox(height: 8));
    });
    return widgets;
  }
}

class _UnitCard extends StatelessWidget {
  final UnitSummary unit;
  final int number;
  final VoidCallback onTap;

  const _UnitCard({required this.unit, required this.number, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final last = unit.lastAttempt;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Ink(
            decoration: unitCardDecoration(),
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(
                    color: kUnitPurple.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(Icons.smart_display_rounded,
                      color: kUnitPurple, size: 28),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'U-${number.toString().padLeft(2, '0')} · ${materialGroupLabel(unit.materialGroup)}',
                        style: const TextStyle(fontSize: 12, color: Colors.black54),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 2),
                      Text(
                        unit.title,
                        style: logicTextStyle(
                            fontSize: 15, fontWeight: FontWeight.bold, color: kUnitPurple),
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 10,
                        runSpacing: 4,
                        children: [
                          UnitMetaChip(
                              icon: Icons.timer_outlined,
                              text: formatDurationMinutes(unit.durationSec)),
                          UnitMetaChip(
                              icon: Icons.view_agenda_outlined,
                              text: '${unit.segmentCount} segmen'),
                          UnitMetaChip(
                              icon: Icons.quiz_outlined,
                              text: '${unit.questionCount} soal'),
                        ],
                      ),
                      if (last != null) ...[
                        const SizedBox(height: 6),
                        UnitMetaChip(
                          icon: Icons.emoji_events_outlined,
                          text: 'Skor terakhir ${last.score} (${last.correct}/${last.total})',
                          color: kCorrectColor,
                        ),
                      ],
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right_rounded, color: Colors.black38),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
