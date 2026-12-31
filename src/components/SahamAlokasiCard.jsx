import { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Calendar,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mempersingkat nominal besar menjadi format ringkas (M, jt, rb)
const rpSingkat = (n) => {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${Math.round(num / 1_000)}rb`;
  }
  return String(Math.round(num));
};

const PALETTE = ['#8C6D56', '#4F7A5E', '#D98A3C', '#4D7C8A', '#C8AD96'];

const RANGE_OPTIONS = [
  { id: 7, label: '7H', desc: '7 Hari' },
  { id: 14, label: '14H', desc: '14 Hari' },
  { id: 30, label: '30H', desc: '30 Hari' },
];

// Memformat tanggal ISO YYYY-MM-DD menjadi label singkat Indonesia (mis. "30 Des")
const formatShortDate = (raw) => {
  const s = String(raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return String(raw || '');
  const dt = new Date(`${s}T00:00:00`);
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
};

/**
 * Kartu ringkasan portofolio saham: filter pasar (Semua/IDX/US), grafik donut
 * alokasi emiten, top gainer/loser, serta sparkline tren harian (7H/14H/30H) interaktif.
 */
export default function SahamAlokasiCard({
  saham,
  riwayatSahamMingguan = [],
  totalRealizedPL = 0,
  kursUSD = 16000,
}) {
  const [pasarFilter, setPasarFilter] = useState('SEMUA'); // 'SEMUA' | 'IDX' | 'US'
  const [rangeDays, setRangeDays] = useState(14);
  const [showSparkDetail, setShowSparkDetail] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(null);

  const rawItems = useMemo(() => {
    if (Array.isArray(saham?.list)) return saham.list;
    if (Array.isArray(saham?.items)) return saham.items;
    return [];
  }, [saham]);

  const { globalIdxPct, globalUsPct, idxRatio, usRatio } = useMemo(() => {
    let sumIdx = 0;
    let sumUs = 0;

    for (const it of rawItems) {
      const isUSD =
        String(it?.mataUang || '').toUpperCase() === 'USD' ||
        String(it?.pasar || '').toUpperCase() === 'US';
      const mult = isUSD ? Number(kursUSD) || 16000 : 1;
      const qty = Number(it?.qty) || 0;
      const avg = Number(it?.hargaAvg ?? it?.avgPrice ?? 0);
      const hargaNow = Number(it?.hargaSekarang ?? it?.harga ?? avg);
      const nilai = Number(it?.nilai ?? it?.nilaiIDR) || qty * hargaNow * mult;

      if (isUSD) sumUs += nilai;
      else sumIdx += nilai;
    }

    const sumAll = sumIdx + sumUs;
    const iRatio = sumAll > 0 ? sumIdx / sumAll : 0;
    const uRatio = sumAll > 0 ? sumUs / sumAll : 0;
    const iPct = sumAll > 0 ? Math.round(iRatio * 100) : 0;
    const uPct = sumAll > 0 ? Math.max(0, 100 - iPct) : 0;

    return {
      globalIdxPct: iPct,
      globalUsPct: uPct,
      idxRatio: iRatio,
      usRatio: uRatio,
    };
  }, [rawItems, kursUSD]);

  const items = useMemo(() => {
    return rawItems.filter((it) => {
      const pasar = String(
        it?.pasar || (it?.mataUang === 'USD' ? 'US' : 'IDX'),
      ).toUpperCase();
      if (pasarFilter === 'IDX') return pasar === 'IDX';
      if (pasarFilter === 'US') return pasar === 'US';
      return true;
    });
  }, [rawItems, pasarFilter]);

  const { totalNilai, totalModal, segments, topMover, worstMover } =
    useMemo(() => {
      const mapped = items.map((it) => {
        const isUSD =
          String(it?.mataUang || '').toUpperCase() === 'USD' ||
          String(it?.pasar || '').toUpperCase() === 'US';
        const mult = isUSD ? Number(kursUSD) || 16000 : 1;
        const qty = Number(it?.qty) || 0;
        const avg = Number(it?.hargaAvg ?? it?.avgPrice ?? 0);
        const hargaNow = Number(it?.hargaSekarang ?? it?.harga ?? avg);
        const nilai =
          Number(it?.nilai ?? it?.nilaiIDR) || qty * hargaNow * mult;
        const modal = qty * avg * mult;
        const pl =
          it?.pl != null && !Number.isNaN(Number(it.pl))
            ? Number(it.pl)
            : nilai - modal;
        const pct = modal > 0 ? (pl / modal) * 100 : 0;

        const labelTicker =
          String(it?.ticker || '')
            .replace(/^IDX:/i, '')
            .trim() || 'SAHAM';

        return { ticker: labelTicker, nilai, modal, pl, pct };
      });

      const nilaiSum = mapped.reduce((acc, x) => acc + x.nilai, 0);
      const modalSum = mapped.reduce((acc, x) => acc + x.modal, 0);

      const sortedByPL = [...mapped].sort((a, b) => b.pl - a.pl);
      const best = sortedByPL[0] || null;
      const worst =
        sortedByPL.length > 0 ? sortedByPL[sortedByPL.length - 1] : null;

      const byNilai = [...mapped].sort((a, b) => b.nilai - a.nilai);
      const top = byNilai.slice(0, 4);
      const restNilai = byNilai.slice(4).reduce((acc, x) => acc + x.nilai, 0);
      const grouped =
        restNilai > 0 ? [...top, { ticker: 'Lainnya', nilai: restNilai }] : top;

      const segs = grouped.map((g, i) => ({
        ...g,
        color: PALETTE[i % PALETTE.length],
        pct: nilaiSum > 0 ? Math.round((g.nilai / nilaiSum) * 100) : 0,
      }));

      return {
        totalNilai: nilaiSum,
        totalModal: modalSum,
        segments: segs,
        topMover: best,
        worstMover: worst,
      };
    }, [items, kursUSD]);

  const totalPL = totalNilai - totalModal;
  const pctPL = totalModal > 0 ? (totalPL / totalModal) * 100 : 0;
  const isGain = totalPL >= 0;

  // Donut SVG geometry (segmented with gap)
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const gap = segments.length > 1 ? 6 : 0;

  const donutSlices = segments.reduce((acc, seg) => {
    const ratio = totalNilai > 0 ? seg.nilai / totalNilai : 0;
    const dashLen = Math.max(0, ratio * circumference - gap);
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].endOffset : 0;
    acc.push({
      ...seg,
      dashLen,
      offset: -prevEnd,
      endOffset: prevEnd + ratio * circumference,
    });
    return acc;
  }, []);

  // Sparkline & detail titik harian mengikuti filter pasar & rentang 7H/14H/30H
  const { sparkPoints, sparkLabels, sparkDelta, sparkEntries, hasTrendData } =
    useMemo(() => {
      const rows = Array.isArray(riwayatSahamMingguan)
        ? riwayatSahamMingguan
        : [];
      const ratio =
        pasarFilter === 'IDX' ? idxRatio : pasarFilter === 'US' ? usRatio : 1;

      // Ekstrak seluruh snapshot harian unik dari riwayat mingguan
      const dailyMap = new Map();
      for (const r of rows) {
        const harian = Array.isArray(r?.harian) ? r.harian : [];
        if (harian.length > 0) {
          for (const h of harian) {
            const tgl = String(h?.tanggal || '').slice(0, 10);
            let val = Number(h?.nilaiAkhir) || 0;
            if (!tgl || val <= 0) continue;
            if (pasarFilter === 'IDX' && h?.nilaiIDX != null) {
              val = Number(h.nilaiIDX) || 0;
            } else if (pasarFilter === 'US' && h?.nilaiUS != null) {
              val = Number(h.nilaiUS) || 0;
            } else if (pasarFilter !== 'SEMUA') {
              val = val * ratio;
            }
            dailyMap.set(tgl, {
              tanggal: tgl,
              label: formatShortDate(tgl),
              nilai: val,
            });
          }
        } else {
          const tgl = String(r?.tanggal || r?.key || '').slice(0, 10);
          let val = Number(r?.nilaiAkhir) || 0;
          if (!tgl || val <= 0) continue;
          if (pasarFilter === 'IDX' && r?.nilaiIDX != null) {
            val = Number(r.nilaiIDX) || 0;
          } else if (pasarFilter === 'US' && r?.nilaiUS != null) {
            val = Number(r.nilaiUS) || 0;
          } else if (pasarFilter !== 'SEMUA') {
            val = val * ratio;
          }
          dailyMap.set(tgl, {
            tanggal: tgl,
            label: formatShortDate(tgl),
            nilai: val,
          });
        }
      }

      const allDaily = Array.from(dailyMap.values()).sort((a, b) =>
        a.tanggal.localeCompare(b.tanggal),
      );
      const sliced = allDaily.slice(-rangeDays);

      // Jangan buat data dummy saat belum ada minimal 2 snapshot harian riil
      if (sliced.length < 2 || totalNilai <= 0) {
        return {
          sparkPoints: [],
          sparkLabels: [],
          sparkDelta: 0,
          sparkEntries: sliced.map((e) => ({ ...e, delta: 0 })),
          hasTrendData: false,
        };
      }

      const withDelta = sliced.map((e, i) => ({
        ...e,
        delta: i === 0 ? 0 : e.nilai - sliced[i - 1].nilai,
      }));

      const pts = withDelta.map((e) => e.nilai);
      const lbls = withDelta.map((e) => e.label);

      return {
        sparkPoints: pts,
        sparkLabels: lbls,
        sparkDelta: pts[pts.length - 1] - pts[0],
        sparkEntries: withDelta,
        hasTrendData: true,
      };
    }, [
      riwayatSahamMingguan,
      pasarFilter,
      idxRatio,
      usRatio,
      totalNilai,
      rangeDays,
    ]);

  const sparkPath = useMemo(() => {
    if (sparkPoints.length === 0) {
      return { line: '', area: '', coords: [], last: null, peak: null, peakIdx: -1 };
    }
    const w = 320;
    const h = 64;
    const min = Math.min(...sparkPoints);
    const max = Math.max(...sparkPoints);
    const span = max - min || 1;

    const coords = sparkPoints.map((v, idx) => {
      const x =
        sparkPoints.length > 1 ? (idx / (sparkPoints.length - 1)) * w : w / 2;
      const y = h - 10 - ((v - min) / span) * (h - 22);
      return { x, y, idx, val: v };
    });

    const line = coords
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
      )
      .join(' ');
    const area = `${line} L ${w} ${h} L 0 ${h} Z`;
    const last = coords[coords.length - 1];
    const peakIdx = max > 0 ? sparkPoints.indexOf(max) : -1;
    const peak =
      peakIdx >= 0 && peakIdx !== sparkPoints.length - 1
        ? coords[peakIdx]
        : null;
    return { line, area, coords, last, peak, peakIdx };
  }, [sparkPoints]);

  const activePoint =
    selectedIdx !== null &&
    selectedIdx >= 0 &&
    selectedIdx < sparkPath.coords.length &&
    selectedIdx < sparkEntries.length
      ? {
          idx: selectedIdx,
          entry: sparkEntries[selectedIdx],
          coord: sparkPath.coords[selectedIdx],
          isPeak: selectedIdx === sparkPath.peakIdx,
          isLast: selectedIdx === sparkEntries.length - 1,
        }
      : null;

  const handleChartClick = (e) => {
    if (sparkPath.coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (sparkPath.coords.length - 1));
    setSelectedIdx((prev) => (prev === idx ? null : idx));
  };

  const tooltipLeftPct = activePoint
    ? Math.max(20, Math.min(80, (activePoint.coord.x / 320) * 100))
    : 50;

  const activeRange =
    RANGE_OPTIONS.find((r) => r.id === rangeDays) || RANGE_OPTIONS[1];

  const isDeltaGain = sparkDelta >= 0;
  const sparkStroke = isGain ? '#4F7A5E' : '#B85C4F';

  return (
    <div className="bg-white border border-[#EDE6DF] rounded-[24px] p-4 shadow-xs space-y-3.5">
      <style>{`
        @keyframes donutSweep {
          from { stroke-dashoffset: ${circumference}; }
        }
        @keyframes sparkDraw {
          from { stroke-dashoffset: 600; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes pulseRing {
          0% { transform: scale(0.85); opacity: 0.85; }
          70% { transform: scale(1.9); opacity: 0; }
          100% { transform: scale(1.9); opacity: 0; }
        }
        .m3-donut-seg {
          animation: donutSweep 0.8s cubic-bezier(0.2, 0, 0, 1) both;
        }
        .m3-spark-line {
          stroke-dasharray: 600;
          animation: sparkDraw 1s cubic-bezier(0.2, 0, 0, 1) forwards;
        }
        .m3-pulse-dot {
          transform-box: fill-box;
          transform-origin: center;
          animation: pulseRing 2.1s ease-out infinite;
        }
      `}</style>

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-[#F3ECE5] text-[#8C6D56]">
            RINGKASAN PORTOFOLIO
          </span>
          <h3 className="text-base font-bold text-[#3D3129]">
            Alokasi & Tren Saham
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                isGain
                  ? 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
                  : 'bg-[#B85C4F]/15 text-[#B85C4F]'
              }`}
            >
              {isGain ? '+' : ''}
              {pctPL.toFixed(1).replace('.', ',')}% ({isGain ? '+' : ''}
              {rp(totalPL)})
            </span>
            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FAF8F5] border border-[#EDE6DF] text-[#8A7E75] tabular-nums">
              Realized {Number(totalRealizedPL) >= 0 ? '+' : ''}
              {rpSingkat(totalRealizedPL)}
            </span>
          </div>
        </div>

        <div className="text-right space-y-1.5">
          <div className="inline-flex p-0.5 rounded-full bg-[#F3ECE5] border border-[#EDE6DF]">
            {[
              { id: 'SEMUA', label: 'Semua' },
              { id: 'IDX', label: 'IDX' },
              { id: 'US', label: 'US' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPasarFilter(tab.id);
                  setSelectedIdx(null);
                }}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition ${
                  pasarFilter === tab.id
                    ? 'bg-[#8C6D56] text-white'
                    : 'text-[#3D3129]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-lg font-bold text-[#3D3129] tabular-nums">
            {rp(totalNilai)}
          </div>
        </div>
      </div>

      {/* Donut + Legend */}
      <div className="grid grid-cols-[120px_1fr] items-center gap-3">
        <div className="relative w-[120px] h-[120px] flex items-center justify-center">
          <svg
            key={`${pasarFilter}-${items.length}`}
            viewBox="0 0 120 120"
            className="w-full h-full -rotate-90"
          >
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#F3ECE5"
              strokeWidth="13"
            />
            {donutSlices.map((s, idx) => (
              <circle
                key={`${s.ticker}-${idx}`}
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth="13"
                strokeLinecap="round"
                strokeDasharray={`${s.dashLen} ${circumference}`}
                strokeDashoffset={s.offset}
                className="m3-donut-seg"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-[10px] text-[#8A7E75]">
              {items.length} Emiten
            </span>
            <span className="text-xs font-bold text-[#3D3129] tabular-nums">
              Rp {rpSingkat(totalNilai)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          {segments.map((seg) => (
            <div key={seg.ticker} className="flex items-start gap-1.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <div className="min-w-0">
                <div className="font-bold text-[#3D3129] truncate tabular-nums">
                  {seg.ticker} • {seg.pct}%
                </div>
                <div className="text-[11px] text-[#8A7E75] tabular-nums">
                  Rp {rpSingkat(seg.nilai)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Top Gainer / Top Loser Chips */}
      {(topMover || worstMover) && (
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          {topMover && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4F7A5E]/10 text-[#4F7A5E] font-semibold tabular-nums">
              <TrendingUp className="w-3 h-3" />
              Top: {topMover.ticker} ({topMover.pct >= 0 ? '+' : ''}
              {topMover.pct.toFixed(1).replace('.', ',')}%)
            </span>
          )}
          {worstMover && worstMover.pl < 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#B85C4F]/10 text-[#B85C4F] font-semibold tabular-nums">
              <TrendingDown className="w-3 h-3" />
              Tertinggal: {worstMover.ticker} (
              {worstMover.pct.toFixed(1).replace('.', ',')}%)
            </span>
          )}
        </div>
      )}

      {/* Sparkline + Meta Pills */}
      <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={!hasTrendData}
            onClick={() => hasTrendData && setShowSparkDetail((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-[#3D3129] disabled:opacity-80"
          >
            <span>
              Tren Nilai (
              {pasarFilter === 'SEMUA' ? 'Semua' : pasarFilter} •{' '}
              {activeRange.desc})
            </span>
            {hasTrendData && (
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#8C6D56] transition-transform ${
                  showSparkDetail ? 'rotate-180' : ''
                }`}
              />
            )}
          </button>
          {hasTrendData ? (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                isDeltaGain
                  ? 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
                  : 'bg-[#B85C4F]/15 text-[#B85C4F]'
              }`}
            >
              Δ {isDeltaGain ? '+' : ''}
              {rp(sparkDelta)}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EFE7DF] text-[#8A7E75] shrink-0">
              Belum ada tren
            </span>
          )}
        </div>

        {hasTrendData ? (
          <>
            {/* Pilihan rentang 7H / 14H / 30H */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#8A7E75]">
                {sparkEntries.length} data harian terakhir
              </span>
              <div className="inline-flex p-0.5 rounded-full bg-[#F3ECE5] border border-[#EDE6DF]">
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRangeDays(opt.id);
                      setSelectedIdx(null);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition ${
                      rangeDays === opt.id
                        ? 'bg-[#8C6D56] text-white'
                        : 'text-[#3D3129]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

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
                        <span className="px-1.5 py-0 rounded-full bg-[#4F7A5E] text-white text-[9px] font-bold">
                          Puncak
                        </span>
                      )}
                      {activePoint.isLast && (
                        <span className="px-1.5 py-0 rounded-full bg-[#8C6D56] text-white text-[9px] font-bold">
                          Terbaru
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold tabular-nums mt-0.5">
                      {rp(activePoint.entry.nilai)}
                    </div>
                    {activePoint.idx > 0 && (
                      <div className="text-[9px] text-white/70 tabular-nums">
                        {activePoint.entry.delta > 0
                          ? `+${rpSingkat(activePoint.entry.delta)}`
                          : activePoint.entry.delta < 0
                            ? `-${rpSingkat(Math.abs(activePoint.entry.delta))}`
                            : 'Tetap'}
                        {' vs sebelumnya'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <svg
                key={`spark-${pasarFilter}-${rangeDays}-${sparkPoints.join('-')}`}
                viewBox="0 0 320 64"
                onClick={handleChartClick}
                className="w-full h-16 overflow-visible cursor-pointer touch-manipulation"
                role="img"
                aria-label="Grafik tren nilai portofolio saham"
              >
                <defs>
                  <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sparkStroke} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={sparkStroke} stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path d={sparkPath.area} fill="url(#sparkGrad)" />
                <path
                  d={sparkPath.line}
                  fill="none"
                  stroke={sparkStroke}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="m3-spark-line"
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
                    fill="#4F7A5E"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                )}
                {sparkPath.last && (
                  <>
                    <circle
                      cx={sparkPath.last.x}
                      cy={sparkPath.last.y}
                      r="7"
                      fill={sparkStroke}
                      className="m3-pulse-dot"
                    />
                    <circle
                      cx={sparkPath.last.x}
                      cy={sparkPath.last.y}
                      r="4"
                      fill={sparkStroke}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                  </>
                )}
                {activePoint && !activePoint.isPeak && !activePoint.isLast && (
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
                Ketuk titik pada grafik untuk melihat nilai portofolio per hari
              </div>
            )}

            <div className="flex items-center justify-between text-[10px] text-[#8A7E75] tabular-nums px-0.5">
              <span>{sparkLabels[0]}</span>
              <span>{sparkLabels[Math.floor((sparkLabels.length - 1) / 2)]}</span>
              <span>{sparkLabels[sparkLabels.length - 1]}</span>
            </div>

            {showSparkDetail && (
              <div className="pt-2 border-t border-[#EDE6DF] space-y-1 text-[11px]">
                {sparkEntries.map((entry, i) => {
                  const up = entry.delta > 0;
                  const down = entry.delta < 0;
                  return (
                    <div
                      key={`${entry.label}-${i}`}
                      className="flex items-center justify-between tabular-nums"
                    >
                      <span className="text-[#8A7E75]">{entry.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#3D3129]">
                          {rp(entry.nilai)}
                        </span>
                        <span
                          className={`font-bold ${
                            up
                              ? 'text-[#4F7A5E]'
                              : down
                                ? 'text-[#B85C4F]'
                                : 'text-[#8A7E75]'
                          }`}
                        >
                          {i === 0
                            ? 'Awal'
                            : `${up ? '+' : ''}${rpSingkat(entry.delta)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="py-5 px-3 text-center rounded-xl bg-white/70 border border-dashed border-[#E5DAD0]">
            <p className="text-[11px] font-medium text-[#8A7E75]">
              {items.length === 0
                ? 'Belum ada posisi saham. Tambahkan pembelian pertama untuk mulai memantau grafik tren.'
                : 'Grafik tren akan muncul setelah minimal 2 hari snapshot tercatat.'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 text-[10px] text-[#3D3129]">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] text-[#4F7A5E] font-semibold">
            <TrendingUp className="w-3 h-3" />
            P/L: {isGain ? '+' : ''}
            {pctPL.toFixed(1).replace('.', ',')}%
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] font-semibold tabular-nums">
            <Calendar className="w-3 h-3 text-[#8C6D56]" />
            Modal: Rp {rpSingkat(totalModal)}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#EDE6DF] font-semibold tabular-nums">
            <CheckCircle2 className="w-3 h-3 text-[#8C6D56]" />
            Pasar: {globalIdxPct}% IDX • {globalUsPct}% US
          </span>
        </div>
      </div>
    </div>
  );
}
