import { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Calendar,
  Activity,
  ChevronDown,
} from 'lucide-react';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mempersingkat nominal besar menjadi format ringkas (M, jt, rb)
const rpSingkat = (n) => {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${Math.round(abs)}`;
};

// Mengembalikan tanggal lokal YYYY-MM-DD tanpa pergeseran zona waktu UTC
const toLocalDateIso = (dt) => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Memformat YYYY-MM-DD menjadi label singkat Indonesia (mis. "30 Des")
const formatShortDate = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const dt = new Date(`${iso}T00:00:00`);
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
};

// Mengecek apakah transaksi merupakan transfer antar dompet
const isTransferTx = (tx) => {
  const idUpper = String(tx?.id || '').toUpperCase();
  const ketLower = String(tx?.ket || '').toLowerCase();
  return (
    idUpper.startsWith('TF-') ||
    ketLower.startsWith('transfer ke ') ||
    ketLower.startsWith('transfer dari ')
  );
};

const RANGE_OPTIONS = [
  { id: 7, label: '7H', desc: '7 Hari' },
  { id: 14, label: '14H', desc: '14 Hari' },
  { id: 30, label: '30H', desc: '30 Hari' },
];

/**
 * Kartu tren pengeluaran harian bergaya sparkline (selaras dengan kartu Saham):
 * filter rentang 7H/14H/30H, perbandingan hari terakhir vs sebelumnya,
 * grafik garis animasi naik/turun per hari, dan rincian harian yang dapat dibuka.
 */
export default function TrenPengeluaranCard({ txList = [], hideSaldo = false }) {
  const [rangeDays, setRangeDays] = useState(14);
  const [showDetail, setShowDetail] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(null);

  const maskRp = (n) => (hideSaldo ? 'Rp •••••' : rp(n));
  const maskSingkat = (n) => (hideSaldo ? '•••' : `Rp ${rpSingkat(n)}`);

  const {
    entries,
    total,
    avgDaily,
    activeDays,
    maxDay,
    lastDay,
    prevDay,
    lastDelta,
    lastDeltaPct,
    hasAnyTx,
  } = useMemo(() => {
    // Kumpulkan total pengeluaran & jumlah transaksi per tanggal (tanpa transfer)
    const dailyMap = new Map();
    for (const tx of txList || []) {
      if (tx?.tipe !== 'KELUAR' || isTransferTx(tx)) continue;
      const dateIso = String(tx.tglIso || tx.tgl || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) continue;
      const prev = dailyMap.get(dateIso) || { nilai: 0, count: 0 };
      dailyMap.set(dateIso, {
        nilai: prev.nilai + (Number(tx.nominal) || 0),
        count: prev.count + 1,
      });
    }

    // Buat deret tanggal berurutan agar hari Rp 0 tetap terlihat naik/turunnya
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const list = [];
    for (let i = rangeDays - 1; i >= 0; i -= 1) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const iso = toLocalDateIso(dt);
      const info = dailyMap.get(iso) || { nilai: 0, count: 0 };
      const prevNilai = list.length > 0 ? list[list.length - 1].nilai : info.nilai;
      list.push({
        dateIso: iso,
        label: formatShortDate(iso),
        nilai: info.nilai,
        count: info.count,
        delta: list.length === 0 ? 0 : info.nilai - prevNilai,
      });
    }

    const sum = list.reduce((acc, d) => acc + d.nilai, 0);
    const active = list.filter((d) => d.nilai > 0).length;
    const peak = list.reduce(
      (best, d) => (d.nilai > best.nilai ? d : best),
      list[0] || { label: '-', nilai: 0, dateIso: '' },
    );
    const last = list[list.length - 1] || { label: '-', nilai: 0 };
    const prev = list.length >= 2 ? list[list.length - 2] : last;
    const delta = last.nilai - prev.nilai;
    const pct =
      prev.nilai > 0
        ? (delta / prev.nilai) * 100
        : last.nilai > 0
          ? 100
          : 0;

    return {
      entries: list,
      total: sum,
      avgDaily: rangeDays > 0 ? sum / rangeDays : 0,
      activeDays: active,
      maxDay: peak,
      lastDay: last,
      prevDay: prev,
      lastDelta: delta,
      lastDeltaPct: pct,
      hasAnyTx: active > 0,
    };
  }, [txList, rangeDays]);

  const sparkPath = useMemo(() => {
    const w = 320;
    const h = 64;
    if (entries.length < 2) {
      return {
        line: `M 0 ${h - 10} L ${w} ${h - 10}`,
        area: `M 0 ${h - 10} L ${w} ${h - 10} L ${w} ${h} L 0 ${h} Z`,
        coords: [],
        last: { x: w, y: h - 10 },
        peak: null,
        peakIdx: -1,
      };
    }

    const vals = entries.map((e) => e.nilai);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;

    const coords = vals.map((v, idx) => {
      const x = (idx / (vals.length - 1)) * w;
      const y = h - 10 - ((v - min) / span) * (h - 22);
      return { x, y, val: v, idx };
    });

    const line = coords
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
      )
      .join(' ');
    const area = `${line} L ${w} ${h} L 0 ${h} Z`;
    const last = coords[coords.length - 1];

    const peakIdx = max > 0 ? vals.indexOf(max) : -1;
    const peak =
      peakIdx >= 0 && peakIdx !== vals.length - 1 ? coords[peakIdx] : null;

    return { line, area, coords, last, peak, peakIdx };
  }, [entries]);

  // Menentukan titik aktif yang sedang dipilih pengguna (di-tap / di-klik)
  const activePoint =
    selectedIdx !== null &&
    selectedIdx >= 0 &&
    selectedIdx < sparkPath.coords.length &&
    selectedIdx < entries.length
      ? {
          idx: selectedIdx,
          entry: entries[selectedIdx],
          coord: sparkPath.coords[selectedIdx],
          isPeak: selectedIdx === sparkPath.peakIdx,
          isLast: selectedIdx === entries.length - 1,
        }
      : null;

  // Memilih titik terdekat saat grafik diklik/ditap (cocok untuk puncak & sentuhan HP)
  const handleChartClick = (e) => {
    if (sparkPath.coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (sparkPath.coords.length - 1));
    setSelectedIdx((prev) => (prev === idx ? null : idx));
  };

  // Mengatur posisi horizontal tooltip (%) agar tidak terpotong di tepi kiri/kanan layar
  const tooltipLeftPct = activePoint
    ? Math.max(20, Math.min(80, (activePoint.coord.x / 320) * 100))
    : 50;

  // Untuk pengeluaran: turun/tetap = hijau (hemat), naik = merah (lebih boros)
  const isNaik = lastDelta > 0;
  const isTurun = lastDelta < 0;
  const sparkStroke = isNaik ? '#B85C4F' : '#4F7A5E';
  const activeRange =
    RANGE_OPTIONS.find((r) => r.id === rangeDays) || RANGE_OPTIONS[1];
  const midLabel = entries[Math.floor((entries.length - 1) / 2)]?.label || '';

  return (
    <div
      style={{ animationDelay: '110ms' }}
      className="card-pop bg-white border border-[#EDE6DF] rounded-[24px] p-4 shadow-xs space-y-3.5"
    >
      <style>{`
        @keyframes txSparkDraw {
          from { stroke-dashoffset: 650; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes txPulseRing {
          0% { transform: scale(0.85); opacity: 0.85; }
          70% { transform: scale(1.9); opacity: 0; }
          100% { transform: scale(1.9); opacity: 0; }
        }
        .tx-spark-line {
          stroke-dasharray: 650;
          animation: txSparkDraw 0.9s cubic-bezier(0.2, 0, 0, 1) forwards;
        }
        .tx-pulse-dot {
          transform-box: fill-box;
          transform-origin: center;
          animation: txPulseRing 2.1s ease-out infinite;
        }
      `}</style>

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-[#F3ECE5] text-[#8C6D56]">
            PENGELUARAN HARIAN
          </span>
          <h2 className="text-base font-bold text-[#3D3129]">
            Tren Pengeluaran
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                isNaik
                  ? 'bg-[#B85C4F]/15 text-[#B85C4F]'
                  : 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
              }`}
            >
              {isNaik ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              {prevDay.nilai === 0 && lastDay.nilai > 0
                ? 'Naik dari Rp 0'
                : `${isNaik ? '+' : ''}${lastDeltaPct.toFixed(1).replace('.', ',')}% vs kemarin`}
            </span>
            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FAF8F5] border border-[#EDE6DF] text-[#8A7E75] tabular-nums">
              Hari ini {maskSingkat(lastDay.nilai)}
            </span>
          </div>
        </div>

        <div className="text-right space-y-1.5 shrink-0">
          <div className="inline-flex p-0.5 rounded-full bg-[#F3ECE5] border border-[#EDE6DF]">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRangeDays(opt.id);
                  setSelectedIdx(null);
                }}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition ${
                  rangeDays === opt.id
                    ? 'bg-[#8C6D56] text-white'
                    : 'text-[#3D3129]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="text-lg font-bold text-[#3D3129] tabular-nums">
            {maskRp(total)}
          </div>
        </div>
      </div>

      {/* Sparkline + Meta Pills */}
      <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowDetail((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-[#3D3129]"
          >
            <span>Tren Harian ({activeRange.desc})</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#8C6D56] transition-transform ${
                showDetail ? 'rotate-180' : ''
              }`}
            />
          </button>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
              isNaik
                ? 'bg-[#B85C4F]/15 text-[#B85C4F]'
                : isTurun
                  ? 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
                  : 'bg-[#EDE6DF] text-[#8A7E75]'
            }`}
          >
            Δ {isNaik ? '+' : isTurun ? '-' : ''}
            {hideSaldo ? '•••' : rp(Math.abs(lastDelta))}
          </span>
        </div>

        {!hasAnyTx ? (
          <div className="text-center text-xs text-[#8A7E75] py-7">
            Belum ada data pengeluaran dalam {activeRange.desc.toLowerCase()} terakhir.
          </div>
        ) : (
          <>
            <div className="relative pt-12">
              {activePoint && (
                <div
                  className="absolute top-0 z-10 -translate-x-1/2 pointer-events-none"
                  style={{ left: `${tooltipLeftPct}%` }}
                >
                  <div className="bg-[#2E241E] text-white rounded-xl px-2.5 py-1.5 shadow-lg whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-white/80">
                      <span>{activePoint.entry.label}</span>
                      {activePoint.isPeak && (
                        <span className="px-1.5 py-0 rounded-full bg-[#B85C4F] text-white text-[9px] font-bold">
                          Puncak
                        </span>
                      )}
                      {activePoint.isLast && (
                        <span className="px-1.5 py-0 rounded-full bg-[#8C6D56] text-white text-[9px] font-bold">
                          Hari ini
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">
                      {maskRp(activePoint.entry.nilai)}
                    </div>
                    <div className="text-[9px] text-white/70 tabular-nums">
                      {activePoint.entry.count > 0
                        ? `${activePoint.entry.count} tx`
                        : 'Tidak ada tx'}
                      {activePoint.idx > 0 && !hideSaldo && (
                        <>
                          {' • '}
                          {activePoint.entry.delta > 0
                            ? `+${rpSingkat(activePoint.entry.delta)}`
                            : activePoint.entry.delta < 0
                              ? rpSingkat(activePoint.entry.delta)
                              : 'Tetap'}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <svg
                key={`tx-spark-${rangeDays}-${entries.map((e) => e.nilai).join('-')}`}
                viewBox="0 0 320 64"
                onClick={handleChartClick}
                className="w-full h-16 overflow-visible cursor-pointer touch-manipulation"
                role="img"
                aria-label="Grafik tren pengeluaran harian"
              >
                <defs>
                  <linearGradient
                    id="pengeluaranSparkGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={sparkStroke} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={sparkStroke} stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path d={sparkPath.area} fill="url(#pengeluaranSparkGrad)" />
                <path
                  d={sparkPath.line}
                  fill="none"
                  stroke={sparkStroke}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="tx-spark-line"
                />
                {activePoint && (
                  <line
                    x1={activePoint.coord.x}
                    y1={0}
                    x2={activePoint.coord.x}
                    y2={64}
                    stroke="#8C6D56"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.65"
                  />
                )}
                {sparkPath.peak && (
                  <circle
                    cx={sparkPath.peak.x}
                    cy={sparkPath.peak.y}
                    r={activePoint?.idx === sparkPath.peakIdx ? 5.5 : 3.5}
                    fill="#B85C4F"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={sparkPath.last.x}
                  cy={sparkPath.last.y}
                  r="7"
                  fill={sparkStroke}
                  className="tx-pulse-dot"
                />
                <circle
                  cx={sparkPath.last.x}
                  cy={sparkPath.last.y}
                  r="4"
                  fill={sparkStroke}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                {activePoint &&
                  !activePoint.isPeak &&
                  !activePoint.isLast && (
                    <circle
                      cx={activePoint.coord.x}
                      cy={activePoint.coord.y}
                      r="5"
                      fill={sparkStroke}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                  )}
              </svg>
            </div>

            {!activePoint && (
              <div className="text-[10px] text-[#9A8E85] text-center">
                Ketuk titik pada grafik untuk melihat nominal per hari
              </div>
            )}

            <div className="flex items-center justify-between text-[10px] text-[#8A7E75] tabular-nums px-0.5">
              <span>{entries[0]?.label}</span>
              <span>{midLabel}</span>
              <span>{entries[entries.length - 1]?.label}</span>
            </div>
          </>
        )}

        {showDetail && (
          <div className="pt-2 border-t border-[#EDE6DF] space-y-1.5 text-[11px] max-h-56 overflow-y-auto pr-0.5">
            {[...entries].reverse().map((entry, idx, arr) => {
              const up = entry.delta > 0;
              const down = entry.delta < 0;
              const isEarliest = idx === arr.length - 1;
              return (
                <div
                  key={entry.dateIso}
                  className="flex items-center justify-between gap-2 tabular-nums"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[#3D3129] font-medium">
                      {entry.label}
                    </span>
                    {entry.count > 0 && (
                      <span className="text-[10px] text-[#8A7E75]">
                        ({entry.count} tx)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-[#3D3129]">
                      {maskRp(entry.nilai)}
                    </span>
                    <span
                      className={`font-bold text-[10px] min-w-[52px] text-right ${
                        isEarliest
                          ? 'text-[#8A7E75]'
                          : up
                            ? 'text-[#B85C4F]'
                            : down
                              ? 'text-[#4F7A5E]'
                              : 'text-[#8A7E75]'
                      }`}
                    >
                      {isEarliest
                        ? 'Awal'
                        : hideSaldo
                          ? '•••'
                          : entry.delta === 0
                            ? '0'
                            : `${up ? '+' : ''}${rpSingkat(entry.delta)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 text-[10px] text-[#3D3129]">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] font-semibold tabular-nums">
            <Activity className="w-3 h-3 text-[#8C6D56]" />
            Rata-rata: {hideSaldo ? '•••' : `${maskSingkat(avgDaily)}/hr`}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] text-[#B85C4F] font-semibold tabular-nums">
            <TrendingUp className="w-3 h-3" />
            Puncak:{' '}
            {hideSaldo
              ? '•••'
              : `${maskSingkat(maxDay.nilai)}${maxDay.nilai > 0 ? ` (${maxDay.label})` : ''}`}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] font-semibold tabular-nums">
            <Calendar className="w-3 h-3 text-[#8C6D56]" />
            Aktif: {activeDays}/{rangeDays} hr
          </span>
        </div>

        {!hideSaldo && prevDay && lastDay && (
          <div className="text-[10px] text-[#8A7E75] px-0.5 tabular-nums">
            Kemarin ({prevDay.label}): {rp(prevDay.nilai)} → Hari ini (
            {lastDay.label}): {rp(lastDay.nilai)}
          </div>
        )}
      </div>
    </div>
  );
}
