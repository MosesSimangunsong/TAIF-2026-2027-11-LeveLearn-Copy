"""Statistik deskriptif dan uji-t berpasangan tanpa dependensi luar.

Distribusi t dihitung lewat fungsi beta tak lengkap teregulasi
(pecahan berlanjut, Numerical Recipes §6.4).
"""
import math


def rerata(xs):
    return sum(xs) / len(xs)


def median(xs):
    s = sorted(xs)
    n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def simpangan_baku(xs):
    """Simpangan baku sampel (pembagi n - 1)."""
    if len(xs) < 2:
        return None
    m = rerata(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / (len(xs) - 1))


def kuantil(xs, p):
    """Kuantil dengan interpolasi linear (metode 7, sama dengan bawaan R/NumPy)."""
    s = sorted(xs)
    h = (len(s) - 1) * p
    lo = math.floor(h)
    hi = min(lo + 1, len(s) - 1)
    return s[lo] + (h - lo) * (s[hi] - s[lo])


def ringkas(xs):
    if not xs:
        return {"n": 0}
    sd = simpangan_baku(xs)
    return {
        "n": len(xs),
        "rerata": round(rerata(xs), 2),
        "median": round(median(xs), 2),
        "sd": None if sd is None else round(sd, 2),
        "min": round(min(xs), 2),
        "q1": round(kuantil(xs, 0.25), 2),
        "q3": round(kuantil(xs, 0.75), 2),
        "maks": round(max(xs), 2),
    }


def _betacf(a, b, x):
    tiny = 1e-300
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    d = 1.0 / (d if abs(d) > tiny else tiny)
    h = d
    for m in range(1, 300):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        d = 1.0 / (d if abs(d) > tiny else tiny)
        c = 1.0 + aa / c
        c = c if abs(c) > tiny else tiny
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        d = 1.0 / (d if abs(d) > tiny else tiny)
        c = 1.0 + aa / c
        c = c if abs(c) > tiny else tiny
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < 1e-15:
            break
    return h


def beta_tak_lengkap(a, b, x):
    """I_x(a, b) teregulasi."""
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    ln_bt = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x)
    bt = math.exp(ln_bt)
    if x < (a + 1) / (a + b + 2):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1 - x) / b


def t_cdf(t, df):
    x = df / (df + t * t)
    ekor = 0.5 * beta_tak_lengkap(df / 2, 0.5, x)
    return 1 - ekor if t >= 0 else ekor


def t_ppf(p, df):
    """Invers CDF t dengan bisection (cukup presisi untuk tabel laporan)."""
    lo, hi = -1000.0, 1000.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if t_cdf(mid, df) < p:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def uji_t_berpasangan(selisih, alpha=0.05):
    """Uji-t satu sampel pada selisih (akhir - awal) terhadap 0, dua sisi.

    Mengembalikan None bila n < 2 atau semua selisih sama (sd = 0).
    """
    n = len(selisih)
    sd = simpangan_baku(selisih)
    if n < 2 or not sd:
        return None
    m = rerata(selisih)
    se = sd / math.sqrt(n)
    df = n - 1
    t = m / se
    p = 2 * (1 - t_cdf(abs(t), df))
    tk = t_ppf(1 - alpha / 2, df)
    return {
        "n": n,
        "df": df,
        "rerata_perubahan": round(m, 2),
        "t": round(t, 3),
        "p_dua_sisi": round(p, 4),
        "ik95_bawah": round(m - tk * se, 2),
        "ik95_atas": round(m + tk * se, 2),
        "dz_cohen": round(m / sd, 2),
    }
