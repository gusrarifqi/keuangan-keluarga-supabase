import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  RefreshCw,
  ArrowLeftRight,
  CheckCircle2,
  Coins,
} from 'lucide-react';
import { apiGet, DEFAULT_KURS_USD } from '../api';

const FALLBACK_RATES_IDR = {
  USD: DEFAULT_KURS_USD,
  SGD: 11900,
  EUR: 17300,
  JPY: 105,
  SAR: DEFAULT_KURS_USD / 3.75,
  CNY: 2220,
  GBP: 20400,
  AUD: 10500,
};

const META = {
  USD: { nama: 'Dolar AS', bendera: '🇺🇸' },
  SGD: { nama: 'Dolar Singapura', bendera: '🇸🇬' },
  EUR: { nama: 'Euro', bendera: '🇪🇺' },
  JPY: { nama: 'Yen Jepang', bendera: '🇯🇵' },
  SAR: { nama: 'Riyal Arab Saudi', bendera: '🇸🇦' },
  CNY: { nama: 'Yuan Tiongkok', bendera: '🇨🇳' },
  GBP: { nama: 'Pound Sterling', bendera: '🇬🇧' },
  AUD: { nama: 'Dolar Australia', bendera: '🇦🇺' },
};

// Memformat angka menjadi string Rupiah dengan 2 angka desimal
const rp = (n) =>
  'Rp ' +
  (Number(n) || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * Halaman kurs mata uang: menampilkan kurs live vs IDR, kalkulator konversi,
 * dan tombol untuk menyimpan kurs USD aktif bagi valuasi saham US.
 */
export default function KursPage({
  kursUSD = DEFAULT_KURS_USD,
  onApplyKursUSD,
  onBack,
}) {
  const [ratesIDR, setRatesIDR] = useState(FALLBACK_RATES_IDR);
  const [metaInfo, setMetaInfo] = useState({ date: '-', source: 'fallback' });
  const [loading, setLoading] = useState(false);
  const [savingKurs, setSavingKurs] = useState(false);

  const [nominal, setNominal] = useState('100');
  const [fromCurr, setFromCurr] = useState('USD');
  const [toCurr, setToCurr] = useState('IDR');
  const [appliedToast, setAppliedToast] = useState(false);

  // Mengambil kurs terbaru dari API (Edge Function sync-kurs / fallback)
  async function loadKurs() {
    setLoading(true);
    try {
      const res = await apiGet('kurs');
      if (res?.ratesIDR && typeof res.ratesIDR === 'object') {
        const merged = { ...FALLBACK_RATES_IDR, ...res.ratesIDR };
        if (!merged.USD && kursUSD) merged.USD = Number(kursUSD);
        setRatesIDR(merged);
        setMetaInfo({
          date: res.date || '-',
          source: res.source || 'fallback',
        });
      } else {
        setMetaInfo({ date: '-', source: 'fallback' });
      }
    } catch {
      setRatesIDR((prev) => ({ ...prev, USD: Number(kursUSD) || prev.USD }));
      setMetaInfo({ date: '-', source: 'fallback' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadKurs();
  }, []);

  const codes = useMemo(() => ['IDR', ...Object.keys(META)], []);

  const converted = useMemo(() => {
    const amt = Number(nominal);
    if (!Number.isFinite(amt) || amt <= 0) return 0;

    const fromInIDR = fromCurr === 'IDR' ? 1 : Number(ratesIDR[fromCurr]) || 1;
    const toInIDR = toCurr === 'IDR' ? 1 : Number(ratesIDR[toCurr]) || 1;

    const amountInIDR = amt * fromInIDR;
    return amountInIDR / toInIDR;
  }, [nominal, fromCurr, toCurr, ratesIDR]);

  // Menukar posisi mata uang asal dan tujuan di kalkulator konversi
  function swapCurrencies() {
    setFromCurr(toCurr);
    setToCurr(fromCurr);
  }

  // Menyimpan kurs USD terbaru sebagai acuan valuasi saham US di aplikasi
  async function handlePakaiKursUSD() {
    const usdRate =
      Number(ratesIDR.USD) || Number(kursUSD) || DEFAULT_KURS_USD;
    setSavingKurs(true);
    try {
      await onApplyKursUSD?.(usdRate);
      setAppliedToast(true);
      setTimeout(() => setAppliedToast(false), 2000);
    } catch (err) {
      alert(err?.message || 'Gagal menyimpan kurs USD.');
    } finally {
      setSavingKurs(false);
    }
  }

  const usdAktif = Number(ratesIDR.USD) || Number(kursUSD) || DEFAULT_KURS_USD;
  const isSameAsAppUSD =
    Math.round(usdAktif * 100) ===
    Math.round((Number(kursUSD) || DEFAULT_KURS_USD) * 100);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 bg-white border border-[#EDE6DF] text-[#3D3129] px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali
          </button>
          <h2 className="text-sm font-bold text-[#3D3129]">Kurs Mata Uang</h2>
        </div>

        <button
          type="button"
          onClick={loadKurs}
          disabled={loading}
          className="inline-flex items-center gap-1 bg-white border border-[#EDE6DF] text-[#3D3129] px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#8C6D56] ${loading ? 'animate-spin' : ''}`}
          />
          Sync
        </button>
      </div>

      {/* Ringkasan Kurs USD untuk Saham US */}
      <div className="bg-white border border-[#EDE6DF] rounded-[24px] p-4 shadow-xs space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] text-[#8A7E75]">
              Kurs USD Aktif (Saham US)
            </div>
            <div className="text-2xl font-bold text-[#3D3129] mt-0.5 tabular-nums">
              {rp(kursUSD)}
            </div>
            <div className="text-[10px] text-[#8A7E75] mt-0.5">
              Update: {metaInfo.date} • Sumber: {metaInfo.source}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePakaiKursUSD}
            disabled={savingKurs}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${
              appliedToast || isSameAsAppUSD
                ? 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
                : 'bg-[#8C6D56] text-white'
            }`}
          >
            {savingKurs ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {savingKurs
              ? 'Menyimpan...'
              : appliedToast
                ? 'Tersimpan'
                : isSameAsAppUSD
                  ? 'Sudah Dipakai'
                  : `Pakai ${rpSingkatSafe(usdAktif)}`}
          </button>
        </div>
      </div>

      {/* Kalkulator Konversi */}
      <div className="bg-white border border-[#EDE6DF] rounded-[24px] p-4 shadow-xs space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#3D3129]">
          <Coins className="w-4 h-4 text-[#8C6D56]" />
          <span>Kalkulator Konversi</span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
          <select
            value={fromCurr}
            onChange={(e) => setFromCurr(e.target.value)}
            className="h-10 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] px-2.5 font-semibold text-[#3D3129] outline-none"
          >
            {codes.map((c) => (
              <option key={c} value={c}>
                {META[c]?.bendera ? `${META[c].bendera} ` : '🇮🇩 '}
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={swapCurrencies}
            className="w-9 h-9 rounded-full bg-[#F3ECE5] text-[#8C6D56] flex items-center justify-center active:scale-95 transition"
            title="Tukar arah"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            value={toCurr}
            onChange={(e) => setToCurr(e.target.value)}
            className="h-10 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] px-2.5 font-semibold text-[#3D3129] outline-none"
          >
            {codes.map((c) => (
              <option key={c} value={c}>
                {META[c]?.bendera ? `${META[c].bendera} ` : '🇮🇩 '}
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-[10px] text-[#8A7E75] block mb-1">
              Nominal
            </label>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={nominal}
              onChange={(e) => setNominal(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] px-3 font-semibold text-[#3D3129] tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-[#8A7E75] block mb-1">
              Hasil
            </label>
            <div className="h-10 rounded-xl border border-[#EDE6DF] bg-[#F3ECE5]/60 px-3 flex items-center font-bold text-[#3D3129] tabular-nums truncate">
              {toCurr === 'IDR'
                ? rp(converted)
                : `${converted.toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${toCurr}`}
            </div>
          </div>
        </div>
      </div>

      {/* Watchlist Kurs terhadap IDR */}
      <div className="bg-white border border-[#EDE6DF] rounded-[24px] p-4 shadow-xs space-y-2">
        <div className="text-xs font-bold text-[#3D3129]">
          Daftar Kurs vs IDR
        </div>
        <div className="divide-y divide-[#F3ECE6]">
          {Object.keys(META).map((code) => {
            const rate = Number(ratesIDR[code]) || FALLBACK_RATES_IDR[code];
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setFromCurr(code);
                  setToCurr('IDR');
                }}
                className="w-full py-2.5 flex items-center justify-between text-left hover:bg-[#FAF8F5] px-1 rounded-xl transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-lg">{META[code].bendera}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#3D3129]">
                      {code}
                    </div>
                    <div className="text-[10px] text-[#8A7E75] truncate">
                      {META[code].nama}
                    </div>
                  </div>
                </div>
                <div className="text-xs font-bold text-[#3D3129] tabular-nums shrink-0">
                  {rp(rate)}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Mempersingkat nilai kurs USD menjadi format ribuan (mis. "18,4rb")
function rpSingkatSafe(n) {
  const num = Number(n) || 0;
  return `${(num / 1000).toFixed(1).replace('.', ',')}rb`;
}
