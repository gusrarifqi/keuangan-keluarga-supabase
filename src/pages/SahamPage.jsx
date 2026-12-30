import { useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  ChevronLeft,
  Plus,
  Trash2,
  X,
  TrendingUp,
  ArrowUpRight,
  History,
  RefreshCw,
} from 'lucide-react';
import { apiPost } from '../api';
import SahamAlokasiCard from '../components/SahamAlokasiCard';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Memformat waktu sinkronisasi terakhir ke format lokal WIB
const formatWaktuSync = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const tgl = dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  });
  const jam = dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
  return `${tgl}, ${jam} WIB`;
};

/**
 * Halaman portofolio saham IDX & US: ringkasan P/L, grafik alokasi & tren mingguan,
 * sinkronisasi harga live, beli/average down, jual sebagian/semua, dan riwayat transaksi.
 */
export default function SahamPage({
  saham,
  riwayatSahamMingguan = [],
  logTransaksiSaham = [],
  kursUSD = 16000,
  syncing: syncingProp,
  syncMsg: syncMsgProp,
  lastSyncAt = null,
  onSync,
  onBack,
  onRefreshDashboard,
  onSave,
  onSell,
  onDelete,
}) {
  const buyFormRef = useRef(null);
  const sellFormRef = useRef(null);
  const localSyncTimerRef = useRef(null);

  const s = saham || { list: [], totalModal: 0, totalPL: 0, totalNilai: 0 };
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localSyncing, setLocalSyncing] = useState(false);
  const [localSyncMsg, setLocalSyncMsg] = useState(null);
  const [deletingKey, setDeletingKey] = useState(null);

  const syncing = onSync ? Boolean(syncingProp) : localSyncing;
  const syncMsg = onSync ? syncMsgProp : localSyncMsg;

  // Modal Jual Saham
  const [sellItem, setSellItem] = useState(null);
  const [sellForm, setSellForm] = useState({ qty: '', harga: '' });
  const [selling, setSelling] = useState(false);

  const [form, setForm] = useState({
    pasar: 'IDX',
    ticker: '',
    qty: '',
    harga: '',
    sekuritas: 'AJAIB',
    pemilik: 'Suami',
  });

  const isUS = form.pasar === 'US';
  const plPctNum =
    s.totalModal > 0
      ? Number(((s.totalPL / s.totalModal) * 100).toFixed(2))
      : 0;
  const plPct = plPctNum.toFixed(2);
  const plSign = s.totalPL >= 0 ? '+' : '';
  const isProfit = Number(s.totalPL) >= 0;

  const totalRealizedPL = logTransaksiSaham
    .filter((tx) => tx.tipe === 'JUAL')
    .reduce((sum, tx) => sum + (Number(tx.realizedPL) || 0), 0);

  const sahamSuami = (s.list || []).filter(
    (item) => String(item.pemilik || 'Suami').toLowerCase() === 'suami',
  );
  const sahamIstri = (s.list || []).filter(
    (item) => String(item.pemilik || '').toLowerCase() === 'istri',
  );
  const sahamLainnya = (s.list || []).filter((item) => {
    const p = String(item.pemilik || 'Suami').toLowerCase();
    return p !== 'suami' && p !== 'istri';
  });

  // Menyinkronkan harga saham live melalui Edge Function `sync-saham`
  async function handleSyncSaham() {
    if (syncing) return;
    if (onSync) {
      await onSync();
      return;
    }
    if (localSyncTimerRef.current) {
      clearTimeout(localSyncTimerRef.current);
      localSyncTimerRef.current = null;
    }
    setLocalSyncing(true);
    setLocalSyncMsg(null);
    try {
      const res = await apiPost('syncHargaSaham');
      if (res?.dashboard && onRefreshDashboard) {
        onRefreshDashboard(res.dashboard);
      }
      const count = Number(res?.sync?.updatedCount ?? 0);
      const totalSymbols = Number(res?.sync?.totalSymbols ?? 0);
      if ((totalSymbols > 0 || (s.list || []).length > 0) && count === 0) {
        const detail =
          res?.sync?.updateErrors?.[0] ||
          (res?.sync?.failedQuotes?.[0]
            ? `${res.sync.failedQuotes[0].symbol}: ${res.sync.failedQuotes[0].reason}`
            : '') ||
          res?.sync?.message ||
          '';
        setLocalSyncMsg({
          ok: false,
          text: detail
            ? `Harga saham belum berubah (${detail})`
            : 'Harga saham belum berubah (0 posisi terupdate). Redeploy sync-saham untuk melihat detail error.',
        });
      } else {
        setLocalSyncMsg({
          ok: true,
          text: `Harga saham diperbarui (${count} posisi)`,
        });
        localSyncTimerRef.current = setTimeout(
          () => setLocalSyncMsg(null),
          3500,
        );
      }
    } catch (err) {
      setLocalSyncMsg({
        ok: false,
        text: err?.message || 'Gagal memperbarui harga saham.',
      });
    } finally {
      setLocalSyncing(false);
    }
  }

  // Membuka modal jual saham dan mengisi qty serta harga default dari posisi terpilih
  function openSellModal(item) {
    setSellItem(item);
    setSellForm({
      qty: String(item.qty || ''),
      harga: String(Number(item.hargaSekarang || item.hargaAvg || 0) || ''),
    });
  }

  // Memvalidasi dan menyimpan transaksi beli / average down saham
  async function handleSimpan(e) {
    e?.preventDefault?.();
    if (saving) return false;
    if (
      !form.ticker.trim() ||
      Number(form.qty) <= 0 ||
      Number(form.harga) <= 0
    ) {
      alert('Lengkapi kode saham, jumlah, dan harga dengan benar.');
      return false;
    }

    const payload = {
      pasar: form.pasar,
      ticker: form.ticker.trim().toUpperCase(),
      qty: Number(form.qty),
      harga: Number(form.harga),
      sekuritas: form.sekuritas,
      pemilik: form.pemilik,
    };

    setSaving(true);
    try {
      if (onSave) {
        await onSave(payload);
      } else {
        const dash = await apiPost('simpanSaham', payload);
        if (onRefreshDashboard) onRefreshDashboard(dash);
      }
      return true;
    } catch (err) {
      alert('Gagal menyimpan saham: ' + err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Menjalankan validasi native form beli saham sebelum submit via tombol geser
  const handleSlideBuy = async () => {
    const formEl = buyFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSimpan();
  };

  // Memvalidasi dan memproses penjualan saham (sebagian atau seluruhnya)
  async function handleJualSubmit(e) {
    e?.preventDefault?.();
    if (!sellItem || selling) return false;

    const maxQty = Number(sellItem.qty) || 0;
    const qtyNum = Number(sellForm.qty) || 0;
    const hargaNum = Number(sellForm.harga) || 0;

    if (qtyNum <= 0 || qtyNum > maxQty) {
      alert(`Qty jual harus antara 0 dan ${maxQty}.`);
      return false;
    }
    if (hargaNum <= 0) {
      alert('Masukkan harga jual yang valid.');
      return false;
    }

    const payload = {
      pasar: sellItem.mataUang === 'USD' ? 'US' : 'IDX',
      ticker: sellItem.ticker,
      sekuritas: sellItem.sekuritas || 'AJAIB',
      pemilik: sellItem.pemilik || 'Suami',
      qty: qtyNum,
      harga: hargaNum,
    };

    setSelling(true);
    try {
      if (onSell) {
        await onSell(payload);
      } else {
        const dash = await apiPost('jualSaham', payload);
        if (onRefreshDashboard) onRefreshDashboard(dash);
      }
      return true;
    } catch (err) {
      alert('Gagal menjual saham: ' + err.message);
      return false;
    } finally {
      setSelling(false);
    }
  }

  // Menjalankan validasi native form jual saham sebelum submit via tombol geser
  const handleSlideSell = async () => {
    const formEl = sellFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleJualSubmit();
  };

  // Menghapus posisi saham (dipindah ke Riwayat Hapus) setelah konfirmasi
  async function handleHapus(item) {
    const pemilik = item.pemilik || 'Suami';
    if (
      !confirm(
        `Hapus data saham ${item.ticker} [${item.sekuritas}] milik ${pemilik}?\n(Gunakan tombol Jual jika ini transaksi penjualan)`,
      )
    )
      return;

    const key = `${item.ticker}-${item.sekuritas}-${pemilik}`;
    setDeletingKey(key);
    try {
      if (onDelete) {
        await onDelete({
          ...item,
          sumber: 'Portofolio_Saham',
          pemilik,
          oleh: 'WebApp',
        });
      } else {
        const dash = await apiPost('hapusData', {
          sumber: 'Portofolio_Saham',
          ticker: item.ticker,
          sekuritas: item.sekuritas,
          pemilik,
          oleh: 'WebApp',
        });
        if (onRefreshDashboard) onRefreshDashboard(dash);
      }
    } catch (err) {
      alert('Gagal menghapus saham: ' + err.message);
    } finally {
      setDeletingKey(null);
    }
  }

  // Merender satu kartu posisi saham beserta tombol Jual dan Hapus
  const renderCardSaham = (item) => {
    const isUSD = item.mataUang === 'USD';
    const avgVal = Number(item.hargaAvg || 0);
    const nowVal = Number(item.hargaSekarang || 0);
    const qtyVal = Number(item.qty || 0);
    const modalItem = qtyVal * avgVal * (isUSD ? kursUSD : 1);
    const plVal = Number(item.pl || 0);
    const pctItem = modalItem > 0 ? (plVal / modalItem) * 100 : 0;

    const avgStr = isUSD ? `$${avgVal.toFixed(2)}` : rp(avgVal);
    const nowStr = isUSD ? `$${nowVal.toFixed(2)}` : rp(nowVal);
    const sign = plVal >= 0 ? '+' : '';
    const key = `${item.ticker}-${item.sekuritas}-${item.pemilik || 'Suami'}`;

    return (
      <div
        key={key}
        className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 shadow-xs space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#3D3129] flex items-center flex-wrap gap-1.5">
              <span>{item.ticker}</span>
              {item.sekuritas && (
                <span className="bg-[#F3ECE5] text-[#8C6D56] text-[10px] font-semibold px-2 py-0.5 rounded-full">
                  {item.sekuritas}
                </span>
              )}
              <span className="text-[11px] font-normal text-[#8A7E75]">
                ({item.qty} lbr)
              </span>
            </div>
            <div className="text-[11px] text-[#8A7E75] mt-0.5 tabular-nums">
              Avg: {avgStr} • Skrg: {nowStr}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-sm font-bold text-[#3D3129] tabular-nums">
              {rp(item.nilai)}
            </div>
            <div
              className={`text-[11px] font-semibold tabular-nums ${
                plVal >= 0 ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
              }`}
            >
              {sign}
              {rp(plVal)} ({sign}
              {pctItem.toFixed(1).replace('.', ',')}%)
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F3ECE6]">
          <button
            type="button"
            onClick={() => openSellModal(item)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#8C6D56]/10 border border-[#8C6D56]/25 text-xs font-semibold text-[#8C6D56] active:scale-95 transition"
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Jual
          </button>

          <button
            type="button"
            disabled={deletingKey === key}
            onClick={() => handleHapus(item)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-xs font-semibold text-[#B85C4F] active:scale-95 transition disabled:opacity-50"
            title="Hapus"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deletingKey === key ? 'Menghapus...' : 'Hapus'}
          </button>
        </div>
      </div>
    );
  };

  const estRealized = sellItem
    ? (Number(sellForm.harga || 0) - Number(sellItem.hargaAvg || 0)) *
      Number(sellForm.qty || 0) *
      (sellItem.mataUang === 'USD' ? kursUSD : 1)
    : 0;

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
          <h2 className="text-sm font-bold text-[#3D3129]">Portofolio Saham</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSyncSaham}
            disabled={syncing}
            className="inline-flex items-center gap-1 bg-white border border-[#EDE6DF] text-[#735844] px-2.5 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition disabled:opacity-60"
            title="Refresh harga saham live"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1 bg-[#8C6D56] text-white px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Beli
          </button>
        </div>
      </div>

      {syncMsg && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
            syncMsg.ok
              ? 'bg-[#4F7A5E]/10 border-[#4F7A5E]/30 text-[#4F7A5E]'
              : 'bg-[#B85C4F]/10 border-[#B85C4F]/30 text-[#B85C4F]'
          }`}
        >
          {syncMsg.text}
        </div>
      )}

      {/* Ringkasan Card Putih */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#8A7E75]">Total Nilai Portofolio</div>
            <div className="text-2xl font-bold text-[#3D3129] mt-0.5 tabular-nums">
              {rp(s.totalNilai)}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums ${
              isProfit
                ? 'bg-[#4F7A5E]/10 text-[#4F7A5E]'
                : 'bg-[#B85C4F]/15 text-[#B85C4F]'
            }`}
          >
            {plSign}
            {plPct}%
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F3ECE6] text-[11px] text-[#8A7E75]">
          <div>
            Modal:{' '}
            <strong className="text-[#3D3129] tabular-nums">
              {rp(s.totalModal)}
            </strong>
          </div>
          <div className="text-right tabular-nums">
            Floating P/L:{' '}
            <strong className={isProfit ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'}>
              {plSign}
              {rp(s.totalPL)}
            </strong>
          </div>
        </div>

        {(syncing || lastSyncAt) && (
          <div className="flex items-center gap-1.5 text-[10px] text-[#8A7E75] pt-0.5">
            {syncing ? (
              <>
                <RefreshCw className="w-3 h-3 animate-spin text-[#8C6D56]" />
                <span>Memperbarui harga saham live...</span>
              </>
            ) : (
              <span>Update live terakhir: {formatWaktuSync(lastSyncAt)}</span>
            )}
          </div>
        )}
      </div>

      {/* Alokasi Donut + Sparkline + Detail */}
      <SahamAlokasiCard
        saham={s}
        riwayatSahamMingguan={riwayatSahamMingguan}
        totalRealizedPL={totalRealizedPL}
        kursUSD={kursUSD}
      />

      {/* Grafik Mingguan (dari Riwayat_Saham) */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#3D3129]">
              Perkembangan Mingguan
            </h3>
            <p className="text-[11px] text-[#8A7E75]">
              Ketuk batang untuk melihat detail harian
            </p>
          </div>
          <span className="text-[10px] font-semibold bg-[#F3ECE5] text-[#8C6D56] px-2.5 py-1 rounded-full">
            Mingguan
          </span>
        </div>

        {riwayatSahamMingguan.length === 0 ? (
          <div className="text-center text-xs text-[#8A7E75] py-10">
            Belum ada riwayat mingguan saham.
          </div>
        ) : (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={riwayatSahamMingguan}
                margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
              >
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#8A7E75' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) =>
                    `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}jt`
                  }
                  tick={{ fontSize: 10, fill: '#8A7E75' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [rp(v), 'Nilai Saham']}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #EDE6DF',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="nilaiAkhir"
                  radius={[6, 6, 0, 0]}
                  onClick={(data) => setSelectedWeek(data)}
                  cursor="pointer"
                >
                  {riwayatSahamMingguan.map((entry, idx) => (
                    <Cell
                      key={entry.key || idx}
                      fill={
                        selectedWeek?.key === entry.key ? '#8C6D56' : '#C8AD96'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {selectedWeek && selectedWeek.harian && (
          <div className="mt-3 pt-3 border-t border-dashed border-[#EDE6DF]">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-bold text-[#3D3129]">
                Detail Harian — {selectedWeek.label}
              </div>
              <button
                type="button"
                onClick={() => setSelectedWeek(null)}
                className="text-[11px] font-semibold text-[#8C6D56]"
              >
                Tutup
              </button>
            </div>
            <div className="space-y-1.5">
              {selectedWeek.harian.map((h) => {
                const naik = h.selisih > 0;
                const turun = h.selisih < 0;
                const warna = naik
                  ? 'text-[#4F7A5E]'
                  : turun
                    ? 'text-[#B85C4F]'
                    : 'text-[#8A7E75]';
                const tanda = naik ? '+' : turun ? '-' : '';
                const statusText = h.isFirstDay
                  ? `Nilai awal tercatat ${rp(h.nilaiAkhir)}`
                  : naik
                    ? `Naik dari ${rp(h.nilaiAwal)} ke ${rp(h.nilaiAkhir)}`
                    : turun
                      ? `Turun dari ${rp(h.nilaiAwal)} ke ${rp(h.nilaiAkhir)}`
                      : `Tetap ${rp(h.nilaiAkhir)}`;

                return (
                  <div
                    key={h.tanggal}
                    className="flex items-center justify-between py-1.5 border-b border-[#F3ECE6] last:border-none text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#3D3129]">
                        {h.tanggal}
                      </div>
                      <div className="text-[10px] text-[#8A7E75]">
                        {statusText}
                      </div>
                    </div>
                    <div className={`font-bold tabular-nums ${warna}`}>
                      {h.isFirstDay
                        ? 'Awal'
                        : h.selisih === 0
                          ? '0'
                          : `${tanda}${rp(Math.abs(h.selisih))}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Daftar Saham Suami & Istri */}
      {sahamSuami.length === 0 && sahamIstri.length === 0 && sahamLainnya.length === 0 ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center space-y-1.5">
          <TrendingUp className="w-7 h-7 text-[#C8AD96] mx-auto" />
          <div className="text-xs text-[#8A7E75]">
            Belum ada data saham. Klik <strong>Beli</strong> untuk mulai.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {sahamSuami.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#8A7E75] px-1">Suami</div>
              {sahamSuami.map(renderCardSaham)}
            </div>
          )}
          {sahamIstri.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#8A7E75] px-1">Istri</div>
              {sahamIstri.map(renderCardSaham)}
            </div>
          )}
          {sahamLainnya.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#8A7E75] px-1">
                Keluarga Lainnya
              </div>
              {sahamLainnya.map(renderCardSaham)}
            </div>
          )}
        </div>
      )}

      {/* Riwayat Beli / Jual (dari Log_Transaksi_Saham) */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#8C6D56]" />
            <h3 className="text-sm font-bold text-[#3D3129]">
              Riwayat Beli / Jual
            </h3>
          </div>
          <span
            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full tabular-nums ${
              totalRealizedPL >= 0
                ? 'bg-[#4F7A5E]/10 text-[#4F7A5E]'
                : 'bg-[#B85C4F]/15 text-[#B85C4F]'
            }`}
          >
            Realized {totalRealizedPL >= 0 ? '+' : ''}
            {rp(totalRealizedPL)}
          </span>
        </div>

        {logTransaksiSaham.length === 0 ? (
          <div className="text-xs text-[#8A7E75] text-center py-4">
            Belum ada transaksi beli/jual tercatat.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
            {logTransaksiSaham.map((tx) => {
              const isSell = tx.tipe === 'JUAL';
              const plVal = Number(tx.realizedPL) || 0;
              return (
                <div
                  key={tx.id || `${tx.tanggal}-${tx.ticker}-${tx.tipe}`}
                  className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          isSell
                            ? 'bg-[#8C6D56]/15 text-[#8C6D56]'
                            : 'bg-[#4F7A5E]/15 text-[#4F7A5E]'
                        }`}
                      >
                        {tx.tipe}
                      </span>
                      <strong className="text-[#3D3129]">{tx.ticker}</strong>
                      <span className="text-[10px] text-[#8A7E75]">
                        {tx.qty} lbr • {tx.pemilik}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#8A7E75] mt-0.5">
                      {tx.tanggal} • @
                      {String(tx.pasar || '').toUpperCase() === 'US'
                        ? `$${Number(tx.harga || 0).toFixed(2)}`
                        : rp(tx.harga)}
                    </div>
                  </div>
                  {isSell && (
                    <div
                      className={`text-[11px] font-bold tabular-nums shrink-0 ${
                        plVal >= 0 ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
                      }`}
                    >
                      {plVal >= 0 ? '+' : ''}
                      {rp(plVal)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Beli / Avg Down Saham */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
        >
          <form
            ref={buyFormRef}
            onSubmit={handleSimpan}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Beli / Avg Down Saham
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Qty & Avg otomatis diupdate jika saham sudah ada
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Pasar <span className="text-[#B85C4F]">*</span>
                </label>
                <select
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                  value={form.pasar}
                  onChange={(e) => setForm({ ...form, pasar: e.target.value })}
                >
                  <option value="IDX">Saham Indonesia (IDX)</option>
                  <option value="US">Saham Amerika (US)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Kode Saham (Ticker) <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    isUS ? 'Contoh: AAPL / NVDA' : 'Contoh: MINA / BBCA'
                  }
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] uppercase outline-none"
                  value={form.ticker}
                  onChange={(e) => setForm({ ...form, ticker: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    {isUS ? 'Jumlah (Lembar)' : 'Jumlah (Lot)'}{' '}
                    <span className="text-[#B85C4F]">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    required
                    placeholder={isUS ? '0.5' : '10'}
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    {isUS ? 'Harga / Lbr (USD)' : 'Harga / Lbr (Rp)'}{' '}
                    <span className="text-[#B85C4F]">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    required
                    placeholder={isUS ? '220' : '250'}
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.harga}
                    onChange={(e) =>
                      setForm({ ...form, harga: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Sekuritas
                  </label>
                  <select
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={form.sekuritas}
                    onChange={(e) =>
                      setForm({ ...form, sekuritas: e.target.value })
                    }
                  >
                    <option value="AJAIB">AJAIB</option>
                    <option value="STOCKBIT">STOCKBIT</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Pemilik
                  </label>
                  <select
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={form.pemilik}
                    onChange={(e) =>
                      setForm({ ...form, pemilik: e.target.value })
                    }
                  >
                    <option value="Suami">Suami</option>
                    <option value="Istri">Istri</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label="Geser untuk simpan pembelian"
                loadingLabel="Menyimpan..."
                doneLabel="Success"
                loading={saving}
                tone="brown"
                onConfirm={handleSlideBuy}
                onAfterSuccess={() => {
                  setShowModal(false);
                  setForm((f) => ({ ...f, ticker: '', qty: '', harga: '' }));
                }}
              />
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full h-9 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129]"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Jual Saham (Sebagian / Semua) */}
      {sellItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setSellItem(null)}
        >
          <form
            ref={sellFormRef}
            onSubmit={handleJualSubmit}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Jual {sellItem.ticker}
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Posisi: {sellItem.qty} lbr • Avg {rp(sellItem.hargaAvg)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSellItem(null)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5">
              {[0.25, 0.5, 1].map((pct) => {
                const label = pct === 1 ? 'Jual Semua' : `${pct * 100}%`;
                const val =
                  pct === 1
                    ? Number(sellItem.qty) || 0
                    : Math.max(
                        1,
                        Math.floor((Number(sellItem.qty) || 0) * pct),
                      );
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() =>
                      setSellForm((f) => ({ ...f, qty: String(val) }))
                    }
                    className="flex-1 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-[11px] font-semibold text-[#3D3129] active:scale-95 transition"
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Qty Dijual <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  max={sellItem.qty}
                  required
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                  value={sellForm.qty}
                  onChange={(e) =>
                    setSellForm((f) => ({ ...f, qty: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Harga Jual <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                  value={sellForm.harga}
                  onChange={(e) =>
                    setSellForm((f) => ({ ...f, harga: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] flex items-center justify-between text-xs">
              <span className="text-[#8A7E75]">Estimasi Realized P/L</span>
              <strong
                className={`tabular-nums ${
                  estRealized >= 0 ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
                }`}
              >
                {estRealized >= 0 ? '+' : ''}
                {rp(estRealized)}
              </strong>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label="Geser untuk konfirmasi jual"
                loadingLabel="Memproses..."
                doneLabel="Paid"
                loading={selling}
                tone="sage"
                onConfirm={handleSlideSell}
                onAfterSuccess={() => {
                  setSellItem(null);
                  setSellForm({ qty: '', harga: '' });
                }}
              />
              <button
                type="button"
                onClick={() => setSellItem(null)}
                className="w-full h-9 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129]"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
