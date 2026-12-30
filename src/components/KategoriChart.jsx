import { useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { PieChart as PieChartIcon, ChevronDown } from 'lucide-react';

const PALETTE = [
  '#6E5340',
  '#B85C4F',
  '#4F7A5E',
  '#D97706',
  '#8C6D56',
  '#5B7B9A',
  '#9C6B8B',
  '#A38A6F',
];

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mengubah format YYYY-MM menjadi label bulan singkat (mis. "Des 2026")
const formatBulanLabel = (ym) => {
  if (!ym || !ym.includes('-')) return ym || 'Semua';
  const bulan = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const [y, m] = ym.split('-').map(Number);
  return `${bulan[(m - 1) % 12]} ${y}`;
};

/**
 * Progress bar horizontal dengan animasi lebar saat komponen muncul atau nilai berubah.
 */
function AnimatedBar({ pct, color, delayMs = 0 }) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    setWidth(0);
    const raf = requestAnimationFrame(() => {
      const timer = setTimeout(() => {
        setWidth(Math.max(0, Math.min(100, pct)));
      }, 40 + delayMs);
      return () => clearTimeout(timer);
    });
    return () => cancelAnimationFrame(raf);
  }, [pct, delayMs]);

  return (
    <div className="h-2 w-full rounded-full bg-[#F3ECE5] overflow-hidden">
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${width}%`, backgroundColor: color }}
      />
    </div>
  );
}

/**
 * Menampilkan grafik donut dan daftar persentase pengeluaran per kategori
 * yang dapat difilter berdasarkan bulan.
 */
export default function KategoriChart({
  txList = [],
  initialBulan = '',
  hideSaldo = false,
}) {
  const bulanOptions = useMemo(() => {
    const set = new Set();
    if (initialBulan) set.add(initialBulan);
    (txList || []).forEach((t) => {
      if (t?.tipe !== 'KELUAR') return;
      const tgl = String(t.tglIso || t.tgl || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(tgl)) set.add(tgl);
    });
    return Array.from(set).sort().reverse();
  }, [txList, initialBulan]);

  const [bulanDipilih, setBulanDipilih] = useState(
    initialBulan || bulanOptions[0] || '',
  );
  const [activeIndex, setActiveIndex] = useState(null);

  useEffect(() => {
    if (initialBulan) setBulanDipilih(initialBulan);
  }, [initialBulan]);

  const { items, total } = useMemo(() => {
    const map = new Map();
    (txList || []).forEach((t) => {
      if (t?.tipe !== 'KELUAR') return;
      const tgl = String(t.tglIso || t.tgl || '');
      if (bulanDipilih && !tgl.startsWith(bulanDipilih)) return;
      const kat = String(t.kategori || t.ket || 'Lainnya').trim() || 'Lainnya';
      const nom = Number(t.nominal) || 0;
      map.set(kat, (map.get(kat) || 0) + nom);
    });

    const sorted = Array.from(map.entries())
      .map(([name, value], idx) => ({
        name,
        value,
        color: PALETTE[idx % PALETTE.length],
      }))
      .sort((a, b) => b.value - a.value);

    const sum = sorted.reduce((acc, d) => acc + d.value, 0);
    return {
      items: sorted.map((d) => ({
        ...d,
        pct: sum > 0 ? (d.value / sum) * 100 : 0,
      })),
      total: sum,
    };
  }, [txList, bulanDipilih]);

  const fokus =
    activeIndex !== null && items[activeIndex] ? items[activeIndex] : null;

  return (
    <section className="bg-white border border-[#EDE6DF] rounded-3xl p-4 shadow-xs">
      {/* HEADER */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
            <PieChartIcon className="w-4 h-4 text-[#8C6D56]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#2E241E] truncate">
              Pengeluaran per Kategori
            </h2>
            <p className="text-[11px] text-[#8A7E75] truncate">
              Total:{' '}
              <span className="font-semibold text-[#3D3129]">
                {hideSaldo ? 'Rp •••••••' : rp(total)}
              </span>
            </p>
          </div>
        </div>

        {bulanOptions.length > 0 && (
          <div className="relative shrink-0">
            <select
              value={bulanDipilih}
              onChange={(e) => {
                setActiveIndex(null);
                setBulanDipilih(e.target.value);
              }}
              className="appearance-none bg-[#FAF8F5] border border-[#EDE6DF] text-[#735844] text-[11px] font-semibold pl-2.5 pr-7 py-1.5 rounded-xl focus:outline-none"
            >
              {bulanOptions.map((ym) => (
                <option key={ym} value={ym}>
                  {formatBulanLabel(ym)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#8A7E75] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-center text-xs text-[#8A7E75] py-9 bg-[#FAF8F5] rounded-2xl border border-dashed border-[#E5DAD0]">
          Belum ada pengeluaran di periode ini.
        </div>
      ) : (
        <div className="space-y-4">
          {/* DONUT CHART + CENTER LABEL */}
          <div className="relative h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  key={bulanDipilih}
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={76}
                  paddingAngle={3}
                  cornerRadius={6}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  isAnimationActive
                  animationBegin={80}
                  animationDuration={750}
                  animationEasing="ease-out"
                  onMouseEnter={(_, idx) => setActiveIndex(idx)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onClick={(_, idx) =>
                    setActiveIndex((prev) => (prev === idx ? null : idx))
                  }
                >
                  {items.map((entry, idx) => {
                    const isDimmed =
                      activeIndex !== null && activeIndex !== idx;
                    return (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                        opacity={isDimmed ? 0.42 : 1}
                        className="cursor-pointer transition-opacity duration-300"
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(val, name) => [
                    hideSaldo ? 'Rp •••••••' : rp(val),
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #EDE6DF',
                    boxShadow: '0 8px 20px rgba(61,49,41,0.08)',
                    fontSize: '12px',
                    backgroundColor: '#fff',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-10">
              <span className="text-[10px] font-medium text-[#8A7E75] truncate max-w-full">
                {fokus ? fokus.name : 'Terbesar'}
              </span>
              <span className="text-xs font-extrabold text-[#2E241E] mt-0.5 tabular-nums">
                {fokus
                  ? `${fokus.pct.toFixed(0)}%`
                  : `${items[0].pct.toFixed(0)}%`}
              </span>
            </div>
          </div>

          {/* DAFTAR KATEGORI DENGAN PROGRESS BAR ANIMASI */}
          <div className="space-y-2.5">
            {items.slice(0, 6).map((item, idx) => {
              const isActive = activeIndex === idx;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev === idx ? null : idx))
                  }
                  className={`w-full text-left p-2 rounded-2xl transition-colors ${
                    isActive
                      ? 'bg-[#FAF8F5] ring-1 ring-[#E5DAD0]'
                      : 'hover:bg-[#FAF8F5]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-semibold text-[#3D3129] truncate">
                        {item.name}
                      </span>
                      <span className="text-[10px] text-[#9A8E85] tabular-nums shrink-0">
                        {item.pct.toFixed(0)}%
                      </span>
                    </div>
                    <span className="font-bold text-[#2E241E] tabular-nums shrink-0">
                      {hideSaldo ? 'Rp •••••' : rp(item.value)}
                    </span>
                  </div>
                  <AnimatedBar
                    pct={item.pct}
                    color={item.color}
                    delayMs={idx * 60}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
