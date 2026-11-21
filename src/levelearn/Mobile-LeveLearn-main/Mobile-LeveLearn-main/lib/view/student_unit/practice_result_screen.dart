import 'package:flutter/material.dart';

import '../../model/student_unit.dart';
import '../../utils/student_unit_format.dart';
import 'student_unit_common.dart';
import 'unit_watch_screen.dart';

/// M5 — Hasil latihan: skor, tinjauan per soal, dan pembahasan
/// (alasan kunci benar + alasan tiap opsi lain salah) dengan tautan ke segmen video.
class PracticeResultScreen extends StatefulWidget {
  final int videoId;
  final String unitTitle;
  final Attempt attempt;

  const PracticeResultScreen({
    super.key,
    required this.videoId,
    required this.unitTitle,
    required this.attempt,
  });

  @override
  State<PracticeResultScreen> createState() => _PracticeResultScreenState();
}

class _PracticeResultScreenState extends State<PracticeResultScreen> {
  final Set<int> _expanded = {};
  final Map<int, GlobalKey> _keys = {};

  @override
  void initState() {
    super.initState();
    for (final item in widget.attempt.items) {
      _keys[item.slotId] = GlobalKey();
    }
  }

  void _toggle(int slotId) {
    setState(() {
      if (!_expanded.remove(slotId)) _expanded.add(slotId);
    });
  }

  void _jumpTo(AttemptItem item) {
    setState(() => _expanded.add(item.slotId));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = _keys[item.slotId]?.currentContext;
      if (ctx != null) {
        Scrollable.ensureVisible(ctx,
            duration: const Duration(milliseconds: 300), alignment: 0.05);
      }
    });
  }

  void _openSegment(SegmentRef ref) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => UnitWatchScreen(videoId: widget.videoId, startSec: ref.startSec),
      ),
    );
  }

  /// ADR-0019: poin dari percobaan pertama dan status chapter selesai.
  Widget _buildRewardBanner(PracticeReward reward) {
    final String text;
    if (reward.pointsAwarded > 0) {
      text = '+${reward.pointsAwarded} poin';
    } else if (!reward.firstAttempt) {
      text = 'Latihan ulang tidak menambah poin';
    } else {
      text = 'Belum ada poin dari latihan ini';
    }
    return Container(
      key: const Key('reward-banner'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF7E0),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFFFC94A)),
      ),
      child: Row(
        children: [
          const Icon(Icons.stars_rounded, color: Color(0xFFF2A900)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(text,
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                if (reward.chapterCompleted)
                  const Text('Chapter selesai! Semua video di chapter ini sudah dikerjakan.',
                      style: TextStyle(fontSize: 13, color: Colors.black87)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final attempt = widget.attempt;
    final wrong = attempt.total - attempt.correct;
    return Scaffold(
      backgroundColor: kUnitBackground,
      appBar: unitAppBar('Hasil Latihan'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          if (attempt.reward != null) _buildRewardBanner(attempt.reward!),
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [Color(0xFF5E2B99), kUnitPurple]),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Column(
              children: [
                const Icon(Icons.verified_rounded, color: Colors.white, size: 36),
                const SizedBox(height: 4),
                const Text('Latihan selesai',
                    style: TextStyle(color: Colors.white70, fontSize: 14)),
                const SizedBox(height: 2),
                Text(widget.unitTitle,
                    textAlign: TextAlign.center,
                    style: logicTextStyle(
                        color: Colors.white, fontSize: 15, fontWeight: FontWeight.bold)),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text('${attempt.score}',
                        key: const Key('result-score'),
                        style: const TextStyle(
                            color: Colors.white, fontSize: 48, fontWeight: FontWeight.bold)),
                    const Padding(
                      padding: EdgeInsets.only(bottom: 10, left: 4),
                      child: Text('/ 100',
                          style: TextStyle(color: Colors.white70, fontSize: 16)),
                    ),
                  ],
                ),
                Text('Benar ${attempt.correct} dari ${attempt.total} soal',
                    style: const TextStyle(color: Colors.white, fontSize: 15)),
                if (wrong > 0) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Tinjau $wrong soal yang belum tepat lewat pembahasan dan segmen video terkait.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white70, fontSize: 12),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              const Text('Tinjau jawaban',
                  style: TextStyle(
                      fontWeight: FontWeight.bold, fontSize: 16, color: kUnitPurple)),
              const Spacer(),
              Text('${attempt.items.length} soal',
                  style: const TextStyle(fontSize: 13, color: Colors.black54)),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: attempt.items.map((item) => _ReviewChip(
                  item: item,
                  onTap: () => _jumpTo(item),
                )).toList(),
          ),
          const SizedBox(height: 18),
          ...attempt.items.map((item) => Padding(
                key: _keys[item.slotId],
                padding: const EdgeInsets.only(bottom: 12),
                child: _AttemptItemCard(
                  item: item,
                  expanded: _expanded.contains(item.slotId),
                  onToggle: () => _toggle(item.slotId),
                  onOpenSegment: _openSegment,
                ),
              )),
        ],
      ),
    );
  }
}

Color _statusColor(AttemptItem item) {
  if (item.correct) return kCorrectColor;
  if (!item.answered) return Colors.grey;
  return kWrongColor;
}

String _statusLabel(AttemptItem item) {
  if (item.correct) return 'Benar';
  if (!item.answered) return 'Tidak dijawab';
  return 'Salah';
}

class _ReviewChip extends StatelessWidget {
  final AttemptItem item;
  final VoidCallback onTap;
  const _ReviewChip({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final color = _statusColor(item);
    return InkWell(
      key: Key('review-chip-${item.number}'),
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        width: 52,
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.1),
          border: Border.all(color: color),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          children: [
            Icon(
              item.correct
                  ? Icons.check_circle
                  : (item.answered ? Icons.cancel : Icons.remove_circle_outline),
              size: 16,
              color: color,
            ),
            Text('${item.number}',
                style: TextStyle(fontWeight: FontWeight.bold, color: color)),
          ],
        ),
      ),
    );
  }
}

class _AttemptItemCard extends StatelessWidget {
  final AttemptItem item;
  final bool expanded;
  final VoidCallback onToggle;
  final ValueChanged<SegmentRef> onOpenSegment;

  const _AttemptItemCard({
    required this.item,
    required this.expanded,
    required this.onToggle,
    required this.onOpenSegment,
  });

  @override
  Widget build(BuildContext context) {
    final color = _statusColor(item);
    return Container(
      decoration: unitCardDecoration(borderColor: color.withValues(alpha: 0.5)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            key: Key('attempt-item-${item.number}'),
            borderRadius: BorderRadius.circular(18),
            onTap: onToggle,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text('Soal ${item.number}',
                          style: const TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 15, color: kUnitPurple)),
                      if (item.segmentRef != null) ...[
                        const SizedBox(width: 8),
                        Text('· Segmen ${item.segmentRef!.segmentIndex}',
                            style: const TextStyle(fontSize: 13, color: Colors.black54)),
                      ],
                      const Spacer(),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: color.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(_statusLabel(item),
                            style: TextStyle(
                                color: color, fontSize: 12, fontWeight: FontWeight.bold)),
                      ),
                      Icon(expanded ? Icons.expand_less : Icons.expand_more,
                          color: Colors.black45),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(item.stem,
                      style: logicTextStyle(fontSize: 14),
                      maxLines: expanded ? null : 2,
                      overflow: expanded ? null : TextOverflow.ellipsis),
                ],
              ),
            ),
          ),
          if (expanded) _buildDetail(),
        ],
      ),
    );
  }

  Widget _buildDetail() {
    final ex = item.explanation;
    final ref = item.segmentRef;
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (item.stimulus != null && item.stimulus!.trim().isNotEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFF3EDF7),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(item.stimulus!, style: logicTextStyle(fontSize: 14)),
            ),
          ...kOptionIds.where(item.options.containsKey).map(_buildOption),
          if (!item.answered)
            const Padding(
              padding: EdgeInsets.only(top: 4),
              child: Text('Anda tidak menjawab soal ini.',
                  style: TextStyle(fontSize: 13, color: Colors.black54)),
            ),
          const SizedBox(height: 12),
          const Row(
            children: [
              Icon(Icons.lightbulb_outline, color: Color(0xFFF9A825), size: 20),
              SizedBox(width: 6),
              Text('Pembahasan',
                  style: TextStyle(
                      fontWeight: FontWeight.bold, fontSize: 15, color: kUnitPurple)),
            ],
          ),
          const SizedBox(height: 4),
          if (ex == null)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Text('Pembahasan tidak tersedia untuk soal ini.',
                  style: TextStyle(color: Colors.black54)),
            )
          else ...[
            _ExplanationSection(
              title: 'Kenapa ${item.answerKey} benar',
              initiallyExpanded: true,
              children: [
                if (ex.principle.isNotEmpty) ...[
                  _label('Prinsip'),
                  Text(ex.principle, style: logicTextStyle(fontSize: 14)),
                  const SizedBox(height: 8),
                ],
                if (ex.steps.isNotEmpty) ...[
                  _label('Langkah'),
                  ...ex.steps.map((s) => Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              width: 24,
                              child: Text('${s.order}.',
                                  style: logicTextStyle(
                                      fontSize: 14, fontWeight: FontWeight.bold)),
                            ),
                            Expanded(
                                child: Text(s.statement, style: logicTextStyle(fontSize: 14))),
                          ],
                        ),
                      )),
                  const SizedBox(height: 8),
                ],
                if (ex.conclusion.isNotEmpty) ...[
                  _label('Kesimpulan'),
                  Text(ex.conclusion, style: logicTextStyle(fontSize: 14)),
                ],
              ],
            ),
            if (ex.distractorExplanations.isNotEmpty)
              _ExplanationSection(
                title: 'Kenapa opsi lain salah',
                initiallyExpanded: true,
                children: ex.distractorExplanations
                    .map((d) => Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(Icons.close, size: 16, color: kWrongColor),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text.rich(
                                  TextSpan(children: [
                                    TextSpan(
                                      text: '${d.optionId}. ${item.options[d.optionId] ?? ''} — ',
                                      style: logicTextStyle(
                                          fontSize: 14, fontWeight: FontWeight.bold),
                                    ),
                                    TextSpan(text: d.reason),
                                  ]),
                                  style: logicTextStyle(fontSize: 14),
                                ),
                              ),
                            ],
                          ),
                        ))
                    .toList(),
              ),
          ],
          if (ref != null) ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                key: Key('open-segment-${item.number}'),
                onPressed: () => onOpenSegment(ref),
                icon: const Icon(Icons.play_circle_outline),
                label: Text(
                    'Lihat Segmen ${ref.segmentIndex} · ${formatTimeRange(ref.startSec, ref.endSec)}'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: kUnitPurple,
                  side: const BorderSide(color: kUnitPurple),
                  shape: const StadiumBorder(),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _label(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 2),
        child: Text(text,
            style: const TextStyle(
                fontSize: 12, fontWeight: FontWeight.bold, color: Colors.black54)),
      );

  Widget _buildOption(String id) {
    final isKey = id == item.answerKey;
    final isChoice = id == item.choice;
    Color border = const Color(0xFFE0E0E0);
    Color bg = Colors.white;
    String? tag;
    if (isKey) {
      border = kCorrectColor;
      bg = kCorrectColor.withValues(alpha: 0.08);
      tag = isChoice ? 'Jawaban Anda · Kunci' : 'Kunci';
    } else if (isChoice) {
      border = kWrongColor;
      bg = kWrongColor.withValues(alpha: 0.08);
      tag = 'Jawaban Anda';
    }
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: bg,
        border: Border.all(color: border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('$id. ', style: logicTextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
          Expanded(child: Text(item.options[id]!, style: logicTextStyle(fontSize: 14))),
          if (tag != null)
            Padding(
              padding: const EdgeInsets.only(left: 6),
              child: Text(tag,
                  style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: isKey ? kCorrectColor : kWrongColor)),
            ),
        ],
      ),
    );
  }
}

/// Bagian pembahasan yang bisa dibuka/tutup.
class _ExplanationSection extends StatefulWidget {
  final String title;
  final bool initiallyExpanded;
  final List<Widget> children;

  const _ExplanationSection({
    required this.title,
    required this.children,
    this.initiallyExpanded = false,
  });

  @override
  State<_ExplanationSection> createState() => _ExplanationSectionState();
}

class _ExplanationSectionState extends State<_ExplanationSection> {
  late bool _open = widget.initiallyExpanded;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(top: 8),
      decoration: BoxDecoration(
        color: const Color(0xFFFAF7FD),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE6DDF3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => setState(() => _open = !_open),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Row(
                children: [
                  Expanded(
                    child: Text(widget.title,
                        style: const TextStyle(
                            fontWeight: FontWeight.bold, color: kUnitPurple)),
                  ),
                  Icon(_open ? Icons.expand_less : Icons.expand_more,
                      color: Colors.black45, size: 20),
                ],
              ),
            ),
          ),
          if (_open)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: widget.children,
              ),
            ),
        ],
      ),
    );
  }
}
