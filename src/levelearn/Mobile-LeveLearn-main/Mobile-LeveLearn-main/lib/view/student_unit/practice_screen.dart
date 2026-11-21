import 'package:flutter/material.dart';

import '../../model/student_unit.dart';
import '../../service/student_unit_service.dart';
import '../../utils/student_unit_format.dart';
import 'practice_result_screen.dart';
import 'student_unit_common.dart';

/// M4 — Latihan soal: satu soal per halaman, opsi A–D.
/// Kunci dan pembahasan tidak pernah tampil di sini (API latihan juga tidak mengirimnya).
class PracticeScreen extends StatefulWidget {
  final int videoId;
  final String unitTitle;

  const PracticeScreen({super.key, required this.videoId, required this.unitTitle});

  @override
  State<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends State<PracticeScreen> {
  final PageController _pageController = PageController();
  PracticeSet? _set;
  final Map<int, String> _answers = {};
  int _page = 0;
  bool _loading = true;
  bool _submitting = false;
  bool _submitted = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final set = await StudentUnitService.getPractice(widget.videoId);
      if (!mounted) return;
      setState(() => _set = set);
    } catch (e) {
      if (!mounted) return;
      final msg = describeError(context, e);
      setState(() => _error = msg);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<PracticeItem> get _items => _set?.items ?? const [];

  void _goTo(int page) {
    if (page < 0 || page >= _items.length) return;
    _pageController.animateToPage(page,
        duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
  }

  List<int> get _unansweredNumbers => _items
      .where((i) => !_answers.containsKey(i.slotId))
      .map((i) => i.number)
      .toList();

  Future<void> _confirmSubmit() async {
    final unanswered = _unansweredNumbers;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Kirim jawaban?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
                'Jawaban tidak dapat diubah setelah dikirim. Skor dan pembahasan tiap soal ditampilkan setelah jawaban dikirim.'),
            if (unanswered.isNotEmpty) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF3E0),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.warning_amber_rounded, color: Color(0xFFEF6C00)),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '${unanswered.length} soal belum dijawab (nomor ${unanswered.join(', ')}). Soal yang tidak dijawab dinilai salah.',
                        style: const TextStyle(fontSize: 13),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: kUnitPurple,
              foregroundColor: Colors.white,
            ),
            child: const Text('Ya, kirim'),
          ),
        ],
      ),
    );
    if (confirmed == true) await _submit();
  }

  Future<void> _submit() async {
    final set = _set;
    if (set == null) return;
    setState(() => _submitting = true);
    try {
      final attempt = await StudentUnitService.submitAttempt(
        widget.videoId,
        publicationId: set.publicationId,
        answers: _items
            .map((i) => PracticeAnswer(slotId: i.slotId, choice: _answers[i.slotId]))
            .toList(),
      );
      if (!mounted) return;
      _submitted = true;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => PracticeResultScreen(
            videoId: widget.videoId,
            unitTitle: widget.unitTitle,
            attempt: attempt,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      final msg = describeError(context, e);
      if (msg != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal mengirim jawaban: $msg')),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<bool> _confirmLeave() async {
    if (_answers.isEmpty || _submitted) return true;
    final leave = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Keluar dari latihan?'),
        content: const Text('Jawaban yang belum dikirim akan hilang.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Lanjutkan latihan')),
          TextButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Keluar', style: TextStyle(color: kWrongColor))),
        ],
      ),
    );
    return leave == true;
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: _answers.isEmpty || _submitted,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final navigator = Navigator.of(context);
        if (await _confirmLeave()) {
          _submitted = true; // izinkan pop berikutnya
          if (mounted) setState(() {});
          navigator.pop();
        }
      },
      child: Scaffold(
        backgroundColor: kUnitBackground,
        appBar: unitAppBar('Latihan Soal'),
        body: Stack(
          children: [
            _buildBody(),
            if (_submitting)
              Container(
                color: Colors.black26,
                child: const UnitLoadingView(message: 'Mengirim jawaban...'),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) return const UnitLoadingView(message: 'Memuat soal...');
    if (_error != null) return UnitErrorView(message: _error!, onRetry: _load);
    if (_items.isEmpty) {
      return const UnitMessageView(
        icon: Icons.quiz_outlined,
        title: 'Belum ada soal',
        message: 'Unit ini belum memiliki soal latihan yang diterbitkan.',
      );
    }
    final total = _items.length;
    final answered = _answers.length;
    return Column(
      children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text('Soal ${_page + 1} dari $total',
                      style: const TextStyle(
                          fontWeight: FontWeight.bold, color: kUnitPurple, fontSize: 15)),
                  const Spacer(),
                  Text('$answered/$total terjawab',
                      style: const TextStyle(fontSize: 13, color: Colors.black54)),
                ],
              ),
              const SizedBox(height: 8),
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: LinearProgressIndicator(
                  value: (_page + 1) / total,
                  minHeight: 6,
                  backgroundColor: kUnitPurple.withValues(alpha: 0.12),
                  color: kUnitPurple,
                ),
              ),
              const SizedBox(height: 8),
              const Row(
                children: [
                  Icon(Icons.info_outline, size: 15, color: Colors.black54),
                  SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      'Pilih satu jawaban · Pembahasan ditampilkan setelah jawaban dikirim',
                      style: TextStyle(fontSize: 12, color: Colors.black54),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: PageView.builder(
            controller: _pageController,
            itemCount: total,
            onPageChanged: (p) => setState(() => _page = p),
            itemBuilder: (context, index) => _QuestionPage(
              item: _items[index],
              selected: _answers[_items[index].slotId],
              onSelect: (choice) =>
                  setState(() => _answers[_items[index].slotId] = choice),
            ),
          ),
        ),
        _buildNavBar(total),
      ],
    );
  }

  Widget _buildNavBar(int total) {
    final isLast = _page == total - 1;
    return SafeArea(
      top: false,
      child: Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
        child: Row(
          children: [
            OutlinedButton.icon(
              onPressed: _page > 0 ? () => _goTo(_page - 1) : null,
              icon: const Icon(Icons.arrow_back_ios_new, size: 16),
              label: const Text('Sebelumnya'),
              style: OutlinedButton.styleFrom(
                foregroundColor: kUnitPurple,
                shape: const StadiumBorder(),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: isLast
                  ? ElevatedButton.icon(
                      key: const Key('practice-submit'),
                      onPressed: _submitting ? null : _confirmSubmit,
                      icon: const Icon(Icons.send_rounded, size: 18),
                      label: const Text('Kirim jawaban'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: kCorrectColor,
                        foregroundColor: Colors.white,
                        shape: const StadiumBorder(),
                      ),
                    )
                  : ElevatedButton.icon(
                      onPressed: () => _goTo(_page + 1),
                      icon: const Icon(Icons.arrow_forward, size: 18),
                      label: Text('Lanjut ke soal ${_page + 2}'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: kUnitPurple,
                        foregroundColor: Colors.white,
                        shape: const StadiumBorder(),
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuestionPage extends StatelessWidget {
  final PracticeItem item;
  final String? selected;
  final ValueChanged<String> onSelect;

  const _QuestionPage({required this.item, required this.selected, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
      children: [
        Row(
          children: [
            Text('Pertanyaan #${item.number}',
                style: const TextStyle(
                    fontWeight: FontWeight.bold, fontSize: 16, color: kUnitPurple)),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: kUnitPurple.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                'Segmen ${item.segmentIndex} · ${formatTimeRange(item.startSec, item.endSec)}',
                style: const TextStyle(fontSize: 12, color: kUnitPurple),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: unitCardDecoration(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (item.stimulus != null && item.stimulus!.trim().isNotEmpty) ...[
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF3EDF7),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(item.stimulus!, style: logicTextStyle(fontSize: 14)),
                ),
              ],
              Text(item.stem, style: logicTextStyle(fontSize: 16)),
            ],
          ),
        ),
        const SizedBox(height: 16),
        ...kOptionIds.where(item.options.containsKey).map((id) {
          final isSelected = selected == id;
          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => onSelect(id),
                child: Ink(
                  padding: const EdgeInsets.all(14),
                  decoration: unitCardDecoration(
                    color: isSelected ? kUnitPurple.withValues(alpha: 0.08) : Colors.white,
                    borderColor: isSelected ? kUnitPurple : null,
                  ),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 16,
                        backgroundColor:
                            isSelected ? kUnitPurple : kUnitPurple.withValues(alpha: 0.1),
                        child: Text(id,
                            style: TextStyle(
                                fontWeight: FontWeight.bold,
                                color: isSelected ? Colors.white : kUnitPurple)),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(item.options[id]!, style: logicTextStyle(fontSize: 15)),
                      ),
                      if (isSelected)
                        const Icon(Icons.check_circle, color: kUnitPurple),
                    ],
                  ),
                ),
              ),
            ),
          );
        }),
      ],
    );
  }
}
