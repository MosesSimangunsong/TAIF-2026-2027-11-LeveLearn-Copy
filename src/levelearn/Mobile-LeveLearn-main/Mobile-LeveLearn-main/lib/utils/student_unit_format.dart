/// Format waktu video: `mm:ss`, atau `h:mm:ss` bila ≥ 1 jam.
/// Detik dibulatkan ke bawah agar label "awal segmen" tidak melewati awal sebenarnya.
String formatTimestamp(double seconds) {
  final total = seconds.isNaN || seconds < 0 ? 0 : seconds.floor();
  final h = total ~/ 3600;
  final m = (total % 3600) ~/ 60;
  final s = total % 60;
  final mm = m.toString().padLeft(2, '0');
  final ss = s.toString().padLeft(2, '0');
  return h > 0 ? '$h:$mm:$ss' : '$mm:$ss';
}

/// `mm:ss–mm:ss` (en dash).
String formatTimeRange(double startSec, double endSec) =>
    '${formatTimestamp(startSec)}–${formatTimestamp(endSec)}';

/// Durasi ringkas untuk kartu unit, misal "24 menit".
String formatDurationMinutes(double seconds) {
  if (seconds <= 0) return '-';
  final minutes = (seconds / 60).round();
  if (minutes < 1) return '< 1 menit';
  return '$minutes menit';
}

/// Label tampilan MaterialGroup (ADR-0017 §2).
String materialGroupLabel(String group) {
  switch (group) {
    case 'FORMULA_INTERPRETASI':
      return 'Formula dan interpretasi';
    case 'EKUIVALENSI_TABLEAUX':
      return 'Ekuivalensi dan semantic tableaux';
    case 'DEDUKSI_GENTZEN':
      return 'Deduksi Gentzen';
    case 'DEDUKSI_HILBERT':
      return 'Deduksi Hilbert';
    case 'RESOLUSI':
      return 'Resolusi proposisi';
    case 'BDD':
      return 'Binary Decision Diagram';
    default:
      return group;
  }
}

/// Fallback font untuk simbol logika (¬ ∧ ∨ → ↔ ⊢) yang tidak tersedia
/// di font utama aplikasi; Flutter memakai font sistem berikut bila glyph tidak ada.
const List<String> kLogicFontFallback = [
  'Roboto',
  'Noto Sans',
  'Noto Sans Math',
  'Noto Sans Symbols',
  'Noto Sans Symbols 2',
  'Segoe UI Symbol',
  'Cambria Math',
];
