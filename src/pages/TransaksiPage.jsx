import { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  Pencil,
  Trash2,
  RotateCcw,
  Receipt,
  CheckCheck,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Loader2,
  Check,
  CheckSquare,
} from 'lucide-react';
import TxDetailModal from '../components/TxDetailModal';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mengubah tanggal ISO (YYYY-MM-DD) menjadi format lengkap (mis. "Senin, 28 Des 2026")
const formatTanggalLabel = (iso) => {
  if (!iso) return 'Tanpa Tanggal';
  const clean = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return iso;
  const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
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
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${hari[dt.getDay()]}, ${d} ${bulan[m - 1]} ${y}`;
};

// Mengubah format YYYY-MM menjadi label singkat opsi filter bulan
const formatBulanOption = (ym) => {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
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
  return `${bulan[m - 1]} ${y}`;
};

// Mendukung input YYYY-MM-DD maupun DD/MM/YYYY
const parseDateInput = (val) => {
  const s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return '';
};

// Menghitung jumlah rincian item belanja yang terlampir pada transaksi
const countTxItems = (t) => {
  if (!t) return 0;
  const raw =
    t.details ??
    t.items ??
    t.detailItems ??
    t.detailBelanja ??
    t.rincian ??
    t.itemList ??
    t.itemsJson ??
    t.items_json ??
    null;

  let list = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      list = JSON.parse(raw);
    } catch {
      return 0;
    }
  }
  return Array.isArray(list) ? list.length : 0;
};

// Mengecek apakah transaksi sudah ditandai dibaca oleh aktor aktif
const isSudahDibaca = (t, aktor) => {
  const sb = t?.statusBaca || {};
  return aktor === 'Istri'
    ? Boolean(sb.Istri ?? sb.istri)
    : Boolean(sb.Suami ?? sb.suami);
};

const QUICK_TYPES = [
  { id: '', label: 'Semua' },
  { id: 'KELUAR', label: 'Keluar' },
  { id: 'MASUK', label: 'Masuk' },
  { id: 'TRANSFER', label: 'Transfer' },
];

/**
 * Halaman riwayat transaksi dengan pencarian, filter multi-kriteria,
 * ringkasan arus kas bersih, pengelompokan accordion per hari, dan aksi baca semua.
 */
export default function TransaksiPage({
  txList = [],
  dompetList = [],
  aktorAktif = 'Suami',
  actorOptions = ['Suami', 'Istri', 'Anak', 'Berdua'],
  deletingTxId = null,
  onSelectTx,
  onMarkAllRead,
  onEdit,
  onDelete,
  onDeleteBatch,
}) {
  const [fSearch, setFSearch] = useState('');
  const [fAktor, setFAktor] = useState('');
  const [fDompet, setFDompet] = useState('');
  const [fTipe, setFTipe] = useState('');
  const [fBulan, setFBulan] = useState('');
  const [fDari, setFDari] = useState('');
  const [fSampai, setFSampai] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [limit, setLimit] = useState(7);
  const [closedDates, setClosedDates] = useState({});
  const [selectedTx, setSelectedTx] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deletingBatch, setDeletingBatch] = useState(false);

  const walletNameMap = useMemo(() => {
    const map = {};
    (dompetList || []).forEach((w) => {
      const k = String(w?.kode || '').trim().toLowerCase();
      if (k) {
        map[k] = String(w?.nama || w?.nama_dompet || k.toUpperCase()).trim();
      }
    });
    return map;
  }, [dompetList]);

  // Menggabungkan pasangan transfer (TF-...-OUT & TF-...-IN) menjadi 1 baris ringkas
  const normalizedTxList = useMemo(() => {
    const formatWalletName = (kodeOrText) => {
      const clean = String(kodeOrText || '').trim();
      if (!clean) return '-';
      const key = clean.toLowerCase();
      if (walletNameMap[key]) return walletNameMap[key];
      const baseKey = key.replace(/_[a-z0-9]+$/, '');
      if (walletNameMap[baseKey]) return walletNameMap[baseKey];
      return clean.toUpperCase();
    };

    const groups = new Map();
    const result = [];

    txList.forEach((t) => {
      const idStr = String(t?.id || '').trim();
      const idUpper = idStr.toUpperCase();
      const ketLower = String(t?.ket || '').toLowerCase();
      const isTf =
        idUpper.startsWith('TF-') ||
        String(t?.tipe || '').toUpperCase() === 'TRANSFER' ||
        ketLower.startsWith('transfer ke ') ||
        ketLower.startsWith('transfer dari ');

      if (!isTf || !idUpper.startsWith('TF-')) {
        result.push(t);
        return;
      }

      const baseId = idUpper.replace(/-(OUT|IN)$/i, '');
      if (!groups.has(baseId)) {
        const entry = {
          baseId,
          out: null,
          in: null,
          firstIndex: result.length,
        };
        groups.set(baseId, entry);
        result.push(entry);
      }
      const entry = groups.get(baseId);
      const tipeUpper = String(t?.tipe || '').toUpperCase();
      if (idUpper.endsWith('-OUT') || tipeUpper === 'KELUAR') {
        entry.out = t;
      } else if (idUpper.endsWith('-IN') || tipeUpper === 'MASUK') {
        entry.in = t;
      } else if (!entry.out) {
        entry.out = t;
      } else {
        entry.in = t;
      }
    });

    return result.map((item) => {
      if (!item || !item.baseId) return item;
      const outTx = item.out;
      const inTx = item.in;
      const primary = outTx || inTx;

      const outDompetRaw =
        outTx?.dompet ||
        (String(inTx?.ket || '').match(/transfer dari\s+(.+)$/i)?.[1] ?? '');
      const inDompetRaw =
        inTx?.dompet ||
        (String(outTx?.ket || '').match(/transfer ke\s+(.+)$/i)?.[1] ?? '');

      const asalLabel = formatWalletName(outDompetRaw);
      const tujuanLabel = formatWalletName(inDompetRaw);

      return {
        ...primary,
        tipe: 'TRANSFER',
        ket: `TF ${asalLabel} → ${tujuanLabel}`,
        dompet: String(outDompetRaw || primary?.dompet || '').toUpperCase(),
        dompetTujuan: String(inDompetRaw || '').toUpperCase(),
        dompetLabel: `${asalLabel} → ${tujuanLabel}`,
        kategori: primary?.kategori || 'Transfer',
        isMergedTransfer: Boolean(outTx && inTx),
      };
    });
  }, [txList, walletNameMap]);

  const bulanOptions = useMemo(() => {
    const set = new Set();
    normalizedTxList.forEach((t) => {
      const tglIso = String(t.tglIso || t.tgl || '').slice(0, 10);
      const ym = String(t.bulan || tglIso.slice(0, 7)).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }, [normalizedTxList]);

  // Mereset seluruh input pencarian dan filter transaksi ke kondisi awal
  const resetFilter = () => {
    setFSearch('');
    setFAktor('');
    setFDompet('');
    setFTipe('');
    setFBulan('');
    setFDari('');
    setFSampai('');
    setLimit(7);
  };

  const hasActiveFilter = Boolean(
    fAktor || fDompet || fTipe || fBulan || fDari || fSampai,
  );

  const filtered = useMemo(() => {
    const dariIso = parseDateInput(fDari);
    const sampaiIso = parseDateInput(fSampai);

    return normalizedTxList.filter((t) => {
      const idStr = String(t.id || '').toUpperCase();
      const isTf = idStr.startsWith('TF-') || t.tipe === 'TRANSFER';
      const jenisTx = isTf ? 'TRANSFER' : String(t.tipe || '').toUpperCase();
      const tglIso = String(t.tglIso || t.tgl || '').slice(0, 10);
      const bulanTx = String(t.bulan || tglIso.slice(0, 7));

      if (
        fAktor &&
        String(t.aktor || '').toLowerCase() !== fAktor.toLowerCase()
      )
        return false;

      if (fDompet) {
        const d1 = String(t.dompet || '').toLowerCase();
        const d2 = String(t.dompetTujuan || '').toLowerCase();
        if (d1 !== fDompet.toLowerCase() && d2 !== fDompet.toLowerCase())
          return false;
      }

      if (fTipe && jenisTx !== fTipe) return false;
      if (fBulan && !bulanTx.startsWith(fBulan)) return false;
      if (dariIso && tglIso && tglIso < dariIso) return false;
      if (sampaiIso && tglIso && tglIso > sampaiIso) return false;

      if (fSearch) {
        const hay =
          `${t.ket || ''} ${t.dompetLabel || t.dompet || ''} ${t.kategori || ''} ${t.aktor || ''}`.toLowerCase();
        if (!hay.includes(fSearch.toLowerCase())) return false;
      }

      return true;
    });
  }, [normalizedTxList, fSearch, fAktor, fDompet, fTipe, fBulan, fDari, fSampai]);

  const unreadFilteredIds = useMemo(() => {
    return filtered
      .filter((t) => {
        const isTf = String(t.id || '')
          .toUpperCase()
          .startsWith('TF-');
        return !isTf && t?.id && !isSudahDibaca(t, aktorAktif);
      })
      .map((t) => String(t.id));
  }, [filtered, aktorAktif]);

  const { totalMasuk, totalKeluar, netCashflow } = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    filtered.forEach((t) => {
      const isTf = String(t.id || '')
        .toUpperCase()
        .startsWith('TF-');
      if (isTf) return;
      if (t.tipe === 'MASUK') masuk += Number(t.nominal) || 0;
      else if (t.tipe === 'KELUAR') keluar += Number(t.nominal) || 0;
    });
    return {
      totalMasuk: masuk,
      totalKeluar: keluar,
      netCashflow: masuk - keluar,
    };
  }, [filtered]);

  const groupedByDate = useMemo(() => {
    const slice = filtered.slice(0, limit);
    const map = {};
    slice.forEach((t) => {
      const key = String(t.tglIso || t.tgl || 'Tanpa Tanggal').slice(0, 10);
      if (!map[key]) {
        map[key] = { date: key, items: [], masuk: 0, keluar: 0 };
      }
      map[key].items.push(t);
      const isTf = String(t.id || '')
        .toUpperCase()
        .startsWith('TF-');
      if (!isTf) {
        if (t.tipe === 'MASUK') map[key].masuk += Number(t.nominal) || 0;
        else if (t.tipe === 'KELUAR') map[key].keluar += Number(t.nominal) || 0;
      }
    });
    return Object.values(map).sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [filtered, limit]);

  // Membuka atau menutup daftar transaksi pada tanggal tertentu
  const toggleDate = (dateKey) => {
    setClosedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }));
  };

  // Membuka modal detail transaksi lewat callback parent atau state lokal
  const openDetail = (t) => {
    if (onSelectTx) onSelectTx(t);
    else setSelectedTx(t);
  };

  // Menandai seluruh transaksi belum terbaca yang sedang tampil sebagai sudah dibaca
  const handleBacaSemua = async () => {
    if (!onMarkAllRead || unreadFilteredIds.length === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead(unreadFilteredIds);
    } finally {
      setMarkingAll(false);
    }
  };

  const visibleItems = useMemo(
    () => filtered.slice(0, limit).filter((t) => Boolean(t?.id)),
    [filtered, limit],
  );
  const allVisibleSelected =
    visibleItems.length > 0 &&
    visibleItems.every((t) => selectedIds.has(String(t.id)));

  const toggleSelectId = (id) => {
    const key = String(id || '');
    if (!key) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleItems.map((t) => String(t.id))));
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleHapusTerpilih = async () => {
    if (selectedIds.size === 0 || deletingBatch) return;
    const targets = normalizedTxList.filter((t) =>
      selectedIds.has(String(t?.id || '')),
    );
    if (targets.length === 0) return;

    setDeletingBatch(true);
    try {
      if (onDeleteBatch) {
        const ok = await onDeleteBatch(targets);
        if (ok) exitSelectMode();
      } else if (onDelete) {
        for (const t of targets) {
          await onDelete(t);
        }
        exitSelectMode();
      }
    } finally {
      setDeletingBatch(false);
    }
  };

  const controlClass =
    'w-full min-w-0 h-10 text-xs px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] outline-none box-border transition focus:border-[#8C6D56]';

  return (
    <div className="space-y-3">
      {/* Bar Pencarian + Quick Filter Pills + Panel Filter */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-3 space-y-2.5 shadow-xs overflow-hidden">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#8A7E75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={fSearch}
              onChange={(e) => {
                setFSearch(e.target.value);
                setLimit(7);
              }}
              placeholder="Cari keterangan, kategori, dompet..."
              className="w-full min-w-0 h-10 text-xs pl-8 pr-8 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] outline-none transition focus:border-[#8C6D56]"
            />
            {fSearch && (
              <button
                type="button"
                onClick={() => setFSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A7E75] hover:text-[#3D3129]"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilter((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-semibold border transition-all duration-200 active:scale-95 shrink-0 ${
              showFilter || hasActiveFilter
                ? 'bg-[#8C6D56] text-white border-[#8C6D56] shadow-xs'
                : 'bg-[#FAF8F5] text-[#3D3129] border-[#EDE6DF] hover:border-[#D8CBBF]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filter
          </button>
        </div>

        {/* Quick Filter Chips + Toggle Mode Pilih */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar min-w-0">
            {QUICK_TYPES.map((opt) => {
              const active = fTipe === opt.id;
              return (
                <button
                  key={opt.id || 'all'}
                  type="button"
                  onClick={() => {
                    setFTipe(opt.id);
                    setLimit(7);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-all duration-200 active:scale-95 ${
                    active
                      ? 'bg-[#3D3129] text-white border-[#3D3129]'
                      : 'bg-[#FAF8F5] text-[#6E5340] border-[#EDE6DF] hover:bg-[#F3ECE5]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {filtered.length > 0 && (onDeleteBatch || onDelete) && (
            <button
              type="button"
              onClick={() => {
                if (selectMode) exitSelectMode();
                else setSelectMode(true);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 transition-all duration-200 active:scale-95 ${
                selectMode
                  ? 'bg-[#B85C4F] text-white border-[#B85C4F]'
                  : 'bg-[#FAF8F5] text-[#735844] border-[#EDE6DF] hover:bg-[#F3ECE5]'
              }`}
            >
              <CheckSquare className="w-3 h-3" />
              {selectMode ? 'Batal' : 'Pilih'}
            </button>
          )}
        </div>

        {/* Panel Filter Lengkap */}
        {showFilter && (
          <div className="pt-2.5 border-t border-[#F3ECE6] space-y-2.5 tab-fade-in">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={fAktor}
                onChange={(e) => {
                  setFAktor(e.target.value);
                  setLimit(7);
                }}
                className={controlClass}
              >
                <option value="">Semua Aktor</option>
                {actorOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <select
                value={fTipe}
                onChange={(e) => {
                  setFTipe(e.target.value);
                  setLimit(7);
                }}
                className={controlClass}
              >
                <option value="">Semua Jenis</option>
                <option value="KELUAR">Pengeluaran</option>
                <option value="MASUK">Pemasukan</option>
                <option value="TRANSFER">Transfer</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={fDompet}
                onChange={(e) => {
                  setFDompet(e.target.value);
                  setLimit(7);
                }}
                className={controlClass}
              >
                <option value="">Semua Dompet</option>
                {dompetList.map((w) => (
                  <option key={w.kode} value={w.kode}>
                    {w.nama} ({w.kode})
                  </option>
                ))}
              </select>

              <select
                value={fBulan}
                onChange={(e) => {
                  setFBulan(e.target.value);
                  setFDari('');
                  setFSampai('');
                  setLimit(7);
                }}
                aria-label="Filter Bulan"
                className={controlClass}
              >
                <option value="">Semua Bulan</option>
                {bulanOptions.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatBulanOption(ym)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="relative min-w-0">
                <label className="text-[10px] text-[#8A7E75] block mb-1">
                  Dari Tanggal
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={fDari}
                  onChange={(e) => {
                    setFDari(e.target.value);
                    setFBulan('');
                    setLimit(7);
                  }}
                  placeholder="2026-12-01"
                  className={`${controlClass} pr-7`}
                />
                {fDari && (
                  <button
                    type="button"
                    onClick={() => setFDari('')}
                    className="absolute right-2 bottom-2.5 text-[#8A7E75]"
                    aria-label="Hapus Dari Tanggal"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="relative min-w-0">
                <label className="text-[10px] text-[#8A7E75] block mb-1">
                  Sampai Tanggal
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={fSampai}
                  onChange={(e) => {
                    setFSampai(e.target.value);
                    setFBulan('');
                    setLimit(7);
                  }}
                  placeholder="2026-12-31"
                  className={`${controlClass} pr-7`}
                />
                {fSampai && (
                  <button
                    type="button"
                    onClick={() => setFSampai('')}
                    className="absolute right-2 bottom-2.5 text-[#8A7E75]"
                    aria-label="Hapus Sampai Tanggal"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {(hasActiveFilter || fSearch) && (
              <button
                type="button"
                onClick={resetFilter}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-[#F3ECE5] text-[#8C6D56] text-xs font-semibold active:scale-[0.98] transition"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* Hero Ringkasan Cashflow */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#8A7E75]">
              Arus Kas Bersih ({filtered.length} transaksi)
            </div>
            <div
              className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                netCashflow >= 0 ? 'text-[#3D3129]' : 'text-[#B85C4F]'
              }`}
            >
              {netCashflow > 0 ? '+' : ''}
              {rp(netCashflow)}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#EDE6DF] text-[10px] font-semibold text-[#6E5340]">
            {fBulan ? formatBulanOption(fBulan) : 'Semua Periode'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F3ECE6]">
          <div className="rounded-xl bg-[#4F7A5E]/8 px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#4F7A5E]">
              Masuk
            </span>
            <span className="text-xs font-bold text-[#4F7A5E] tabular-nums">
              +{rp(totalMasuk)}
            </span>
          </div>
          <div className="rounded-xl bg-[#B85C4F]/8 px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#B85C4F]">
              Keluar
            </span>
            <span className="text-xs font-bold text-[#B85C4F] tabular-nums">
              -{rp(totalKeluar)}
            </span>
          </div>
        </div>
      </div>

      {/* Toolbar Aksi Hapus Terpilih */}
      {selectMode && (
        <div className="tab-fade-in bg-white border border-[#B85C4F]/35 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="text-xs font-bold text-[#735844] hover:underline shrink-0"
            >
              {allVisibleSelected ? 'Kosongkan' : 'Pilih Semua'}
            </button>
            <span className="text-[11px] text-[#8A7E75] truncate">
              {selectedIds.size} dipilih
            </span>
          </div>
          <button
            type="button"
            disabled={selectedIds.size === 0 || deletingBatch}
            onClick={handleHapusTerpilih}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#B85C4F] text-white text-xs font-bold active:scale-95 transition disabled:opacity-45 shrink-0"
          >
            {deletingBatch ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            Hapus{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
          </button>
        </div>
      )}

      {/* Tombol Baca Semua */}
      {!selectMode && onMarkAllRead && unreadFilteredIds.length > 0 && (
        <button
          type="button"
          onClick={handleBacaSemua}
          disabled={markingAll}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#FFF8EC] border border-[#D97706]/35 text-[#B45309] text-xs font-semibold active:scale-[0.98] transition disabled:opacity-60"
        >
          <CheckCheck className="w-4 h-4" />
          {markingAll
            ? 'Menandai dibaca...'
            : `Baca Semua (${unreadFilteredIds.length} NEW untuk ${aktorAktif})`}
        </button>
      )}

      {/* Accordion Transaksi per Hari */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-7 text-center text-xs text-[#8A7E75] tab-fade-in">
          Tidak ada transaksi yang cocok dengan filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {groupedByDate.map((group, gIdx) => {
            const isOpen = !closedDates[group.date];
            return (
              <div
                key={group.date}
                style={{ animationDelay: `${Math.min(gIdx * 45, 220)}ms` }}
                className="tab-fade-in bg-white border border-[#EDE6DF] rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Header Tanggal */}
                <button
                  type="button"
                  onClick={() => toggleDate(group.date)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border-b border-[#EDE6DF] flex items-center justify-between text-left hover:bg-[#F5F1EB] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#3D3129]">
                      {formatTanggalLabel(group.date)}
                    </div>
                    <div className="text-[10px] text-[#8A7E75] tabular-nums">
                      {group.items.length} transaksi
                      {group.masuk > 0 ? ` • +${rp(group.masuk)}` : ''}
                      {group.keluar > 0 ? ` • -${rp(group.keluar)}` : ''}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8C6D56] shrink-0 transition-transform duration-300 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Daftar Baris Transaksi */}
                <div
                  className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="divide-y divide-[#F3ECE6]">
                      {group.items.map((t, idx) => {
                        const isTf = String(t.id || '')
                          .toUpperCase()
                          .startsWith('TF-');
                        const itemCount = countTxItems(t);
                        const isNew = !isTf && !isSudahDibaca(t, aktorAktif);
                        const isMasuk = !isTf && t.tipe === 'MASUK';
                        const isChecked = selectedIds.has(String(t.id || ''));

                        return (
                          <div
                            key={t.id || idx}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              selectMode ? toggleSelectId(t.id) : openDetail(t)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (selectMode) toggleSelectId(t.id);
                                else openDetail(t);
                              }
                            }}
                            className={`group px-3.5 py-3 flex items-center justify-between gap-2.5 cursor-pointer transition-all duration-200 ${
                              selectMode && isChecked
                                ? 'bg-[#B85C4F]/10'
                                : isNew
                                  ? 'bg-[#FFF8EC]/90 hover:bg-[#FDF0D5]'
                                  : 'hover:bg-[#FAF8F5] active:scale-[0.995]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {selectMode && (
                                <span
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                                    isChecked
                                      ? 'bg-[#B85C4F] border-[#B85C4F] text-white'
                                      : 'bg-white border-[#D8CABD]'
                                  }`}
                                >
                                  {isChecked && (
                                    <Check className="w-3 h-3" strokeWidth={3} />
                                  )}
                                </span>
                              )}

                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                                  isTf
                                    ? 'bg-[#8C6D56]/12 text-[#8C6D56]'
                                    : isMasuk
                                      ? 'bg-[#4F7A5E]/12 text-[#4F7A5E]'
                                      : 'bg-[#B85C4F]/12 text-[#B85C4F]'
                                }`}
                              >
                                {isTf ? (
                                  <ArrowRightLeft className="w-4 h-4" />
                                ) : isMasuk ? (
                                  <ArrowDownLeft className="w-4 h-4" />
                                ) : (
                                  <ArrowUpRight className="w-4 h-4" />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-[#3D3129] truncate">
                                    {t.ket || t.kategori || 'Transaksi'}
                                  </span>
                                  {isNew && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-[#D97706] text-white text-[9px] font-bold tracking-wide shrink-0">
                                      NEW
                                    </span>
                                  )}
                                  {itemCount > 0 && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#8C6D56]/10 text-[#8C6D56] text-[10px] font-semibold shrink-0">
                                      <Receipt className="w-2.5 h-2.5" />
                                      {itemCount}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#8A7E75] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                  <span className="px-1.5 py-0.2 rounded bg-[#F3ECE5] text-[#8C6D56] text-[10px] font-semibold">
                                    {t.aktor || 'Berdua'}
                                  </span>
                                  <span className="font-medium text-[#6E5340]">
                                    {String(
                                      t.dompetLabel || t.dompet || '',
                                    ).toUpperCase()}
                                  </span>
                                  {t.kategori && <span>• {t.kategori}</span>}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <div
                                className={`text-sm font-bold tabular-nums mr-1 ${
                                  isTf
                                    ? 'text-[#8C6D56]'
                                    : isMasuk
                                      ? 'text-[#4F7A5E]'
                                      : 'text-[#B85C4F]'
                                }`}
                              >
                                {isTf ? '' : isMasuk ? '+' : '-'}
                                {rp(t.nominal)}
                              </div>
                              {!selectMode && (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingTxId === t.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onEdit && onEdit(t);
                                    }}
                                    className="p-1.5 rounded-lg bg-[#F3ECE5]/80 text-[#8C6D56] hover:bg-[#EAE0D5] active:scale-90 transition disabled:opacity-40"
                                    title="Edit"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingTxId === t.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDelete && onDelete(t);
                                    }}
                                    className="p-1.5 rounded-lg bg-[#B85C4F]/10 text-[#B85C4F] hover:bg-[#B85C4F]/20 active:scale-90 transition disabled:opacity-70"
                                    title="Hapus"
                                  >
                                    {deletingTxId === t.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load More (7 item per klik) */}
      {filtered.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((prev) => prev + 7)}
          className="w-full py-2.5 rounded-xl bg-white border border-[#EDE6DF] text-xs font-semibold text-[#8C6D56] hover:bg-[#FAF8F5] active:scale-[0.98] transition"
        >
          Muat Lebih Banyak ({filtered.length - limit} tersisa)
        </button>
      )}

      {!onSelectTx && (
        <TxDetailModal
          tx={selectedTx}
          onClose={() => setSelectedTx(null)}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
