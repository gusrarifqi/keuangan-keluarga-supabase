import { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Calendar,
} from 'lucide-react';

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

const formatShortJt = (v) => {
  const num = Number(v) || 0;
  if (Math.abs(num) >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)}rb`;
  }
  return String(Math.round(num));
};

const formatTglId = (iso) => {
  if (!iso) return '-';
  const dt = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
};

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  const hasDiff = !d.isFirstWeek && d.wowDiff !== 0;
  const isUp = d.wowDiff > 0;

  return (
    <div className="bg-white/95 backdrop-blur-sm border border-[#EDE6DF] rounded-2xl shadow-lg px-3 py-2 text-xs space-y-0.5">
      <div className="text-[10px] font-semibold text-[#8A7E75]">{d.label}</div>
      <div className="text-sm font-extrabold text-[#2E241E] tabular-nums">
        {rp(d.nilaiAkhir)}
      </div>
      {hasDiff ? (
        <div
          className={`text-[10px] font-bold tabular-nums ${
            isUp ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
          }`}
        >
          {isUp ? '+' : '-'}
          {rp(Math.abs(d.wowDiff))} ({isUp ? '+' : ''}
          {d.wowPct.toFixed(2).replace('.', ',')}%) vs mg lalu
        </div>
      ) : (
        <div className="text-[10px] text-[#9A8E85]">
          {d.isFirstWeek ? 'Titik awal tercatat' : 'Sama seperti mg lalu'}
        </div>
      )}
    </div>
  );
}

export default function SahamMingguanCard({ riwayatSahamMingguan = [] }) {
  const [chartMode, setChartMode] = useState('bar'); // 'bar' | 'area'
  const [selectedKey, setSelectedKey] = useState(null);

  const enriched = useMemo(() => {
    const list = Array.isArray(riwayatSahamMingguan)
      ? riwayatSahamMingguan
      : [];
    return list.map((w, idx) => {
      const nilaiAkhir = Number(w?.nilaiAkhir) || 0;
      const isFirstWeek = idx === 0;
      const prevNilai = isFirstWeek
        ? nilaiAkhir
        : Number(list[idx - 1]?.nilaiAkhir) || nilaiAkhir;
      const wowDiff = isFirstWeek ? 0 : nilaiAkhir - prevNilai;
      const wowPct =
        !isFirstWeek && prevNilai > 0 ? (wowDiff / prevNilai) * 100 : 0;

      const harian = Array.isArray(w?.harian) ? w.harian : [];
      const firstDayVal = harian.length
        ? Number(harian[0].nilaiAwal || harian[0].nilaiAkhir) || nilaiAkhir
        : prevNilai;
      const lastDayVal = harian.length
        ? Number(harian[harian.length - 1].nilaiAkhir) || nilaiAkhir
        : nilaiAkhir;
      const weekIntraDiff = lastDayVal - firstDayVal;
      const weekIntraPct =
        firstDayVal > 0 ? (weekIntraDiff / firstDayVal) * 100 : 0;

      return {
        ...w,
        nilaiAkhir,
        isFirstWeek,
        wowDiff,
        wowPct,
        weekIntraDiff,
        weekIntraPct,
        harian,
      };
    });
  }, [riwayatSahamMingguan]);

  const stats = useMemo(() => {
    if (enriched.length === 0) {
      return { latest: null, max: 0, min: 0, avg: 0, yMin: 0, yMax: 1 };
    }
    const vals = enriched.map((d) => d.nilaiAkhir);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
    const pad = Math.max((max - min) * 0.25, max * 0.04, 1);
    return {
      latest: enriched[enriched.length - 1],
      max,
      min,
      avg,
      yMin: Math.max(0, min - pad),
      yMax: max + pad * 0.6,
    };
  }, [enriched]);

  const activeWeek = useMemo(() => {
    if (enriched.length === 0) return null;
    if (selectedKey) {
      const found = enriched.find((w) => w.key === selectedKey);
      if (found) return found;
    }
    return enriched[enriched.length - 1];
  }, [enriched, selectedKey]);

  const dayRange = useMemo(() => {
    const harian = activeWeek?.harian || [];
    if (harian.length === 0) return { min: 0, max: 1 };
    const vals = harian.map((h) => Number(h.nilaiAkhir) || 0);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return { min, max: max === min ? min + 1 : max };
  }, [activeWeek]);

  const latestDiff = stats.latest?.wowDiff || 0;
  const latestPct = stats.latest?.wowPct || 0;
  const latestIsUp = latestDiff >= 0;

  return (
    <div className="bg-white border border-[#EDE6DF] rounded-3xl p-4 shadow-xs space-y-3.5">
      {/* Header + Mode Switch */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-[#8C6D56]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#2E241E] truncate">
              Perkembangan Mingguan
            </h3>
            <p className="text-[11px] text-[#8A7E75] truncate">
              {enriched.length > 0
                ? `${enriched.length} minggu terakhir • ketuk untuk detail`
                : 'Belum ada riwayat mingguan'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-xl bg-[#F3ECE5] border border-[#EDE6DF] shrink-0">
          <button
            type="button"
            onClick={() => setChartMode('bar')}
            className={`p-1.5 rounded-lg transition active:scale-95 ${
              chartMode === 'bar'
                ? 'bg-white text-[#735844] shadow-xs'
                : 'text-[#9A8E85]'
            }`}
            title="Grafik Batang"
            aria-label="Grafik Batang"
          >
            <BarChart3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChartMode('area')}
            className={`p-1.5 rounded-lg transition active:scale-95 ${
              chartMode === 'area'
                ? 'bg-white text-[#735844] shadow-xs'
                : 'text-[#9A8E85]'
            }`}
            title="Grafik Tren"
            aria-label="Grafik Tren"
          >
            <TrendingUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {enriched.length === 0 ? (
        <div className="text-center text-xs text-[#8A7E75] py-10 bg-[#FAF8F5] rounded-2xl border border-dashed border-[#E5DAD0]">
          Belum ada riwayat mingguan saham.
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF] p-2.5">
              <div className="text-[10px] text-[#8A7E75] font-medium">
                Mg Terakhir
              </div>
              <div className="text-xs font-extrabold text-[#2E241E] mt-0.5 tabular-nums truncate">
                {formatShortJt(stats.latest?.nilaiAkhir)}
              </div>
              {stats.latest && !stats.latest.isFirstWeek && (
                <div
                  className={`text-[9px] font-bold mt-0.5 tabular-nums ${
                    latestIsUp ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
                  }`}
                >
                  {latestIsUp ? '+' : ''}
                  {latestPct.toFixed(1).replace('.', ',')}% WoW
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF] p-2.5">
              <div className="text-[10px] text-[#8A7E75] font-medium">
                Tertinggi
              </div>
              <div className="text-xs font-extrabold text-[#4F7A5E] mt-0.5 tabular-nums truncate">
                {formatShortJt(stats.max)}
              </div>
              <div className="text-[9px] text-[#9A8E85] mt-0.5">Puncak</div>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF] p-2.5">
              <div className="text-[10px] text-[#8A7E75] font-medium">
                Terendah
              </div>
              <div className="text-xs font-extrabold text-[#B85C4F] mt-0.5 tabular-nums truncate">
                {formatShortJt(stats.min)}
              </div>
              <div className="text-[9px] text-[#9A8E85] mt-0.5">Dasar</div>
            </div>
          </div>

          {/* Chart */}
          <div className="h-48 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'bar' ? (
                <BarChart
                  data={enriched}
                  margin={{ top: 10, right: 6, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="sahamBarActive"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#6E5340" />
                      <stop offset="100%" stopColor="#9B7E67" />
                    </linearGradient>
                    <linearGradient
                      id="sahamBarIdle"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#CBB19B" />
                      <stop offset="100%" stopColor="#E6D6C8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="4 4"
                    stroke="#EFE9E2"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#8A7E75' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[stats.yMin, stats.yMax]}
                    tickFormatter={formatShortJt}
                    tick={{ fontSize: 10, fill: '#8A7E75' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine
                    y={stats.avg}
                    stroke="#C8AD96"
                    strokeDasharray="3 3"
                  />
                  <Tooltip
                    content={<CustomTooltip />}
                    cursor={{ fill: '#FAF8F5', radius: 10 }}
                  />
                  <Bar
                    dataKey="nilaiAkhir"
                    radius={[10, 10, 4, 4]}
                    maxBarSize={38}
                    onClick={(data) => {
                      if (data?.key) setSelectedKey(data.key);
                    }}
                    cursor="pointer"
                  >
                    {enriched.map((entry) => {
                      const isActive = activeWeek?.key === entry.key;
                      return (
                        <Cell
                          key={entry.key}
                          fill={
                            isActive
                              ? 'url(#sahamBarActive)'
                              : 'url(#sahamBarIdle)'
                          }
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              ) : (
                <AreaChart
                  data={enriched}
                  margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                  onClick={(state) => {
                    const key = state?.activePayload?.[0]?.payload?.key;
                    if (key) setSelectedKey(key);
                  }}
                >
                  <defs>
                    <linearGradient
                      id="sahamAreaGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#8C6D56"
                        stopOpacity={0.32}
                      />
                      <stop
                        offset="95%"
                        stopColor="#8C6D56"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="4 4"
                    stroke="#EFE9E2"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#8A7E75' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[stats.yMin, stats.yMax]}
                    tickFormatter={formatShortJt}
                    tick={{ fontSize: 10, fill: '#8A7E75' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine
                    y={stats.avg}
                    stroke="#C8AD96"
                    strokeDasharray="3 3"
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="nilaiAkhir"
                    stroke="#735844"
                    strokeWidth={2.5}
                    fill="url(#sahamAreaGrad)"
                    dot={(props) => {
                      const { cx, cy, payload } = props;
                      const isActive = activeWeek?.key === payload?.key;
                      return (
                        <circle
                          key={payload?.key}
                          cx={cx}
                          cy={cy}
                          r={isActive ? 5.5 : 3.5}
                          fill={isActive ? '#6E5340' : '#B5967E'}
                          stroke="#fff"
                          strokeWidth={2}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedKey(payload?.key)}
                        />
                      );
                    }}
                    activeDot={{
                      r: 6,
                      fill: '#6E5340',
                      stroke: '#fff',
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Pill Selector Minggu */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
            {enriched.map((w) => {
              const isActive = activeWeek?.key === w.key;
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => setSelectedKey(w.key)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition active:scale-95 ${
                    isActive
                      ? 'bg-[#735844] border-[#735844] text-white shadow-xs'
                      : 'bg-[#FAF8F5] border-[#EDE6DF] text-[#735844] hover:bg-[#F3ECE5]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          {/* Detail Harian Minggu Terpilih */}
          {activeWeek && activeWeek.harian?.length > 0 && (
            <div
              key={activeWeek.key}
              className="tab-fade-in pt-3 border-t border-dashed border-[#EDE6DF] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E241E]">
                  <Calendar className="w-3.5 h-3.5 text-[#8C6D56]" />
                  <span>Rincian {activeWeek.label}</span>
                </div>
                {activeWeek.weekIntraDiff !== 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      activeWeek.weekIntraDiff > 0
                        ? 'bg-[#4F7A5E]/12 text-[#4F7A5E]'
                        : 'bg-[#B85C4F]/12 text-[#B85C4F]'
                    }`}
                  >
                    {activeWeek.weekIntraDiff > 0 ? '+' : '-'}
                    {rp(Math.abs(activeWeek.weekIntraDiff))} (
                    {activeWeek.weekIntraDiff > 0 ? '+' : ''}
                    {activeWeek.weekIntraPct.toFixed(2).replace('.', ',')}%)
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                {activeWeek.harian.map((h) => {
                  const selisih = Number(h.selisih) || 0;
                  const nilaiAwal = Number(h.nilaiAwal) || 0;
                  const nilaiAkhir = Number(h.nilaiAkhir) || 0;
                  const pct =
                    !h.isFirstDay && nilaiAwal > 0
                      ? (selisih / nilaiAwal) * 100
                      : 0;
                  const naik = selisih > 0;
                  const turun = selisih < 0;
                  const barWidth = Math.max(
                    12,
                    Math.round(
                      ((nilaiAkhir - dayRange.min) /
                        (dayRange.max - dayRange.min)) *
                        100,
                    ),
                  );

                  return (
                    <div
                      key={h.tanggal}
                      className="rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF]/90 px-3 py-2 flex items-center gap-2.5"
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                          naik
                            ? 'bg-[#4F7A5E]/12 text-[#4F7A5E]'
                            : turun
                              ? 'bg-[#B85C4F]/12 text-[#B85C4F]'
                              : 'bg-[#EFE7DF] text-[#8A7E75]'
                        }`}
                      >
                        {naik ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : turun ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#3D3129] truncate">
                            {formatTglId(h.tanggal)}
                          </span>
                          <span className="text-[11px] font-bold text-[#3D3129] tabular-nums shrink-0">
                            {rp(nilaiAkhir)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="h-1.5 flex-1 rounded-full bg-[#EAE0D7] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                naik
                                  ? 'bg-[#4F7A5E]'
                                  : turun
                                    ? 'bg-[#B85C4F]'
                                    : 'bg-[#B5967E]'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-bold tabular-nums shrink-0 ${
                              naik
                                ? 'text-[#4F7A5E]'
                                : turun
                                  ? 'text-[#B85C4F]'
                                  : 'text-[#8A7E75]'
                            }`}
                          >
                            {h.isFirstDay
                              ? 'Awal'
                              : selisih === 0
                                ? '0%'
                                : `${naik ? '+' : ''}${pct
                                    .toFixed(2)
                                    .replace('.', ',')}%`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
