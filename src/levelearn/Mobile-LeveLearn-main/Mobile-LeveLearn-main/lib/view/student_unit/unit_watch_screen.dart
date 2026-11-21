import 'package:chewie/chewie.dart';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../../model/student_unit.dart';
import '../../service/student_unit_service.dart';
import '../../utils/student_unit_format.dart';
import 'practice_screen.dart';
import 'student_unit_common.dart';

/// M3 — Tonton video per segmen. Ketuk segmen untuk melompat ke awalnya;
/// segmen yang sedang diputar disorot. Tidak ada ringkasan buatan AI.
class UnitWatchScreen extends StatefulWidget {
  final int videoId;

  /// Bila null, detail unit dimuat dari API (mis. dibuka dari halaman hasil).
  final UnitDetail? detail;

  /// Posisi awal (detik). Bila diisi, video langsung diputar dari sini.
  final double? startSec;

  const UnitWatchScreen({
    super.key,
    required this.videoId,
    this.detail,
    this.startSec,
  });

  @override
  State<UnitWatchScreen> createState() => _UnitWatchScreenState();
}

class _UnitWatchScreenState extends State<UnitWatchScreen> {
  UnitDetail? _detail;
  VideoPlayerController? _videoController;
  ChewieController? _chewieController;
  String? _error;
  String? _videoError;
  bool _loading = true;
  int? _activeSegmentIndex;

  @override
  void initState() {
    super.initState();
    _detail = widget.detail;
    _init();
  }

  Future<void> _init() async {
    setState(() {
      _loading = true;
      _error = null;
      _videoError = null;
    });
    try {
      _detail ??= await StudentUnitService.getUnitDetail(widget.videoId);
    } catch (e) {
      if (!mounted) return;
      final msg = describeError(context, e);
      setState(() {
        _error = msg;
        _loading = false;
      });
      return;
    }
    if (!mounted) return;
    setState(() {
      _activeSegmentIndex = _detail!.segmentAt(widget.startSec ?? 0)?.index;
      _loading = false;
    });
    await _initPlayer();
  }

  Future<void> _initPlayer() async {
    await _disposePlayer();
    if (mounted) setState(() => _videoError = null);
    final detail = _detail!;
    try {
      final url = await StudentUnitService.getStreamUrl(detail.streamPath);
      final controller = VideoPlayerController.networkUrl(Uri.parse(url));
      _videoController = controller;
      await controller.initialize();
      final start = widget.startSec;
      if (start != null && start > 0) {
        await controller.seekTo(_toDuration(start));
      }
      controller.addListener(_onTick);
      if (!mounted) return;
      setState(() {
        _chewieController = ChewieController(
          videoPlayerController: controller,
          autoPlay: start != null,
          looping: false,
          allowFullScreen: true,
          allowPlaybackSpeedChanging: true,
          aspectRatio: controller.value.aspectRatio > 0
              ? controller.value.aspectRatio
              : 16 / 9,
          materialProgressColors: ChewieProgressColors(
            playedColor: const Color(0xFF8E5CD9),
            handleColor: Colors.white,
            bufferedColor: Colors.white38,
            backgroundColor: Colors.white24,
          ),
          errorBuilder: (context, message) => _videoErrorView(),
        );
      });
    } catch (e) {
      debugPrint('Gagal memutar video: $e');
      if (mounted) {
        setState(() => _videoError =
            'Video tidak dapat diputar. Pastikan koneksi ke server tersedia lalu coba lagi.');
      }
    }
  }

  Duration _toDuration(double sec) =>
      Duration(milliseconds: (sec * 1000).round());

  void _onTick() {
    final controller = _videoController;
    final detail = _detail;
    if (controller == null || detail == null) return;
    final pos = controller.value.position.inMilliseconds / 1000.0;
    final idx = detail.segmentAt(pos)?.index;
    if (idx != _activeSegmentIndex && mounted) {
      setState(() => _activeSegmentIndex = idx);
    }
  }

  Future<void> _seekToSegment(Segment segment) async {
    setState(() => _activeSegmentIndex = segment.index);
    final controller = _videoController;
    if (controller == null || !controller.value.isInitialized) return;
    await controller.seekTo(_toDuration(segment.startSec));
    await controller.play();
  }

  Future<void> _disposePlayer() async {
    final chewie = _chewieController;
    final video = _videoController;
    _chewieController = null;
    _videoController = null;
    chewie?.dispose();
    video?.removeListener(_onTick);
    await video?.dispose();
  }

  @override
  void dispose() {
    _disposePlayer();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kUnitBackground,
      appBar: unitAppBar('Tonton Video'),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) return const UnitLoadingView(message: 'Memuat video...');
    if (_error != null || _detail == null) {
      return UnitErrorView(message: _error ?? 'Unit tidak ditemukan.', onRetry: _init);
    }
    final detail = _detail!;
    return Column(
      children: [
        _buildPlayer(),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            children: [
              Text(detail.unit.title,
                  style: logicTextStyle(
                      fontSize: 17, fontWeight: FontWeight.bold, color: kUnitPurple)),
              const SizedBox(height: 4),
              Text(materialGroupLabel(detail.unit.materialGroup),
                  style: const TextStyle(fontSize: 13, color: Colors.black54)),
              const SizedBox(height: 16),
              Row(
                children: [
                  const Text('Segmen video',
                      style: TextStyle(
                          fontWeight: FontWeight.bold, fontSize: 16, color: kUnitPurple)),
                  const Spacer(),
                  Text('${detail.segments.length} segmen',
                      style: const TextStyle(fontSize: 13, color: Colors.black54)),
                ],
              ),
              const SizedBox(height: 10),
              if (detail.segments.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Text('Belum ada segmen untuk video ini.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.black54)),
                )
              else
                ...detail.segments.map((s) => _SegmentTile(
                      segment: s,
                      active: s.index == _activeSegmentIndex,
                      onTap: () => _seekToSegment(s),
                    )),
              if (detail.questionCount > 0) ...[
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: () {
                      _videoController?.pause();
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => PracticeScreen(
                            videoId: widget.videoId,
                            unitTitle: detail.unit.title,
                          ),
                        ),
                      );
                    },
                    icon: const Icon(Icons.edit_note_rounded),
                    label: const Text('Mulai latihan'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: kUnitPurple,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: const StadiumBorder(),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildPlayer() {
    Widget child;
    if (_videoError != null) {
      child = _videoErrorView();
    } else if (_chewieController == null) {
      child = const Center(child: CircularProgressIndicator(color: Colors.white));
    } else {
      child = Chewie(controller: _chewieController!);
    }
    return Container(
      color: Colors.black,
      child: AspectRatio(aspectRatio: 16 / 9, child: child),
    );
  }

  Widget _videoErrorView() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, color: Colors.white70, size: 36),
            const SizedBox(height: 8),
            Text(
              _videoError ?? 'Video tidak dapat diputar.',
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white70, fontSize: 13),
            ),
            TextButton(
              onPressed: _initPlayer,
              child: const Text('Coba lagi', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
  }
}

class _SegmentTile extends StatelessWidget {
  final Segment segment;
  final bool active;
  final VoidCallback onTap;

  const _SegmentTile({required this.segment, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Ink(
            padding: const EdgeInsets.all(14),
            decoration: unitCardDecoration(
              color: active ? kUnitPurple.withValues(alpha: 0.08) : Colors.white,
              borderColor: active ? kUnitPurple : null,
            ),
            child: Row(
              children: [
                Icon(
                  active ? Icons.graphic_eq_rounded : Icons.play_circle_outline_rounded,
                  color: kUnitPurple,
                  size: 30,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text('Segmen ${segment.index}',
                              style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 15,
                                  color: kUnitPurple)),
                          if (active) ...[
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: kUnitPurple,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Text('Sedang diputar',
                                  style: TextStyle(color: Colors.white, fontSize: 11)),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 12,
                        children: [
                          UnitMetaChip(
                              icon: Icons.schedule_rounded,
                              text: formatTimeRange(segment.startSec, segment.endSec)),
                          UnitMetaChip(
                              icon: Icons.quiz_outlined,
                              text: '${segment.questionCount} soal'),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
