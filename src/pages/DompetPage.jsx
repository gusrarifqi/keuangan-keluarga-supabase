import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Search,
  Eye,
  EyeOff,
  X,
  Wifi,
} from 'lucide-react';
import WalletLogo, { resolveWalletTheme } from '../components/WalletLogo';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mengambil saldo akhir dompet dari berbagai kemungkinan nama properti
function getSaldoItem(item) {
  const raw =
    item?.saldo ??
    item?.Saldo_akhir ??
    item?.saldoAkhir ??
    item?.Saldo_Awal ??
    0;
  const num = Number(String(raw).replace(',', '.'));
  return Number.isFinite(num) ? num : 0;
}

// Mengambil saldo awal dompet sebagai angka valid
function getSaldoAwalItem(item) {
  const raw = item?.Saldo_Awal ?? item?.saldoAwal ?? 0;
  const num = Number(String(raw).replace(',', '.'));
  return Number.isFinite(num) ? num : 0;
}

// Menentukan kategori dompet (Bank, E-Wallet, atau Tunai) dari field jenis atau namanya
function resolveJenis(item) {
  const explicit = String(item?.jenis || '')
    .trim()
    .toLowerCase();
  if (explicit === 'e-wallet' || explicit === 'ewallet') return 'E-Wallet';
  if (explicit === 'tunai' || explicit === 'cash') return 'Tunai';
  if (explicit === 'bank') return 'Bank';

  const text = `${item?.kode || ''} ${item?.nama || ''}`.toLowerCase();
  if (/(cash|tunai|riyal|dompet\s*fisik|uang\s*saku)/.test(text))
    return 'Tunai';
  if (/(gopay|ovo|dana|shopeepay|linkaja|sakuku|ewallet|e-wallet)/.test(text)) {
    return 'E-Wallet';
  }
  return 'Bank';
}

// Menentukan mata uang dompet (IDR/SAR/USD/SGD) berdasarkan field atau kata kunci nama
function resolveCurrency(item) {
  const explicit = String(item?.mataUang || item?.currency || '')
    .trim()
    .toUpperCase();
  if (explicit) return explicit;
  const text = `${item?.kode || ''} ${item?.nama || ''}`.toLowerCase();
  if (text.includes('sar') || text.includes('riyal')) return 'SAR';
  if (text.includes('usd')) return 'USD';
  if (text.includes('sgd')) return 'SGD';
  return 'IDR';
}

// Memformat nomor rekening agar hanya menampilkan 4 digit terakhir
function formatMaskedRekening(raw) {
  const digits = String(raw || '').replace(/\s+/g, '');
  if (!digits) return '';
  return `•••• •••• ${digits.slice(-4)}`;
}

// Memformat nominal saldo sesuai mata uang dan status sembunyikan saldo
function formatMoneyByCurrency(amount, currency, hideSaldo) {
  if (hideSaldo) return `${currency === 'IDR' ? 'Rp' : currency} ••••••`;
  if (currency === 'IDR') return rp(amount);
  return `${currency} ${Number(amount || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Halaman pengelolaan dompet & rekening: ringkasan per jenis (Bank/E-Wallet/Tunai),
 * pencarian/filter, kartu interaktif yang bisa diperluas, dan modal tambah/edit/hapus.
 */
export default function DompetPage({
  dompetList = [],
  totalSaldoBank = 0,
  hideSaldo = false,
  onToggleHideSaldo,
  onRefreshDashboard,
  onSave,
  onUpdate,
  onDelete,
}) {
  const formRef = useRef(null);

  const [query, setQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState('ALL');
  const [expandedKey, setExpandedKey] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingKey, setDeletingKey] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    kode: '',
    nama: '',
    jenis: 'Bank',
    nomorRekening: '',
    saldo: '',
    saldoAwal: '0',
    catatan: '',
    logoUrl: '',
  });

  const normalizedList = useMemo(() => {
    return (dompetList || []).map((item, idx) => ({
      ...item,
      _key: String(item?.id || item?.kode || `dompet-${idx}`),
      _kode: String(item?.kode || '')
        .trim()
        .toUpperCase(),
      _nama: String(item?.nama || item?.Nama_Dompet || item?.kode || '').trim(),
      _nomorRekening: String(
        item?.nomorRekening || item?.nomor_rekening || '',
      ).trim(),
      _jenis: resolveJenis(item),
      _currency: resolveCurrency(item),
      _saldo: getSaldoItem(item),
      _saldoAwal: getSaldoAwalItem(item),
    }));
  }, [dompetList]);

  const breakdown = useMemo(() => {
    const sums = { Bank: 0, 'E-Wallet': 0, Tunai: 0 };
    const counts = { Bank: 0, 'E-Wallet': 0, Tunai: 0 };

    for (const d of normalizedList) {
      sums[d._jenis] = (sums[d._jenis] || 0) + d._saldo;
      counts[d._jenis] = (counts[d._jenis] || 0) + 1;
    }

    const totalFromItems = sums.Bank + sums['E-Wallet'] + sums.Tunai;
    const total =
      normalizedList.length > 0 ? totalFromItems : Number(totalSaldoBank) || 0;

    return { sums, counts, total };
  }, [normalizedList, totalSaldoBank]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalizedList.filter((item) => {
      if (filterJenis !== 'ALL' && item._jenis !== filterJenis) return false;
      if (!q) return true;
      const hay =
        `${item._kode} ${item._nama} ${item._jenis} ${item._currency} ${item._nomorRekening} ${item?.catatan || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [normalizedList, query, filterJenis]);

  // Membuka atau menutup detail kartu dompet yang diklik
  const toggleCard = (key) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  // Membuka modal tambah dompet baru dengan form kosong
  const openAdd = () => {
    setErrorMsg('');
    setEditingItem(null);
    setForm({
      kode: '',
      nama: '',
      jenis: 'Bank',
      nomorRekening: '',
      saldo: '',
      saldoAwal: '0',
      catatan: '',
      logoUrl: '',
    });
    setModalOpen(true);
  };

  // Membuka modal edit untuk dompet yang dipilih
  const openEdit = (e, item) => {
    e.stopPropagation();
    setErrorMsg('');
    setEditingItem(item);
    setForm({
      kode: item._kode,
      nama: item._nama,
      jenis: item._jenis,
      nomorRekening: item._nomorRekening || '',
      saldo: String(item._saldo),
      saldoAwal: String(item._saldoAwal ?? 0),
      catatan: item?.catatan || '',
      logoUrl: String(item?.logoUrl || item?.iconUrl || item?.logo || ''),
    });
    setModalOpen(true);
  };

  // Memvalidasi lalu menyimpan data dompet baru atau hasil edit
  const handleSubmit = async (e) => {
    e?.preventDefault();
    const kodeClean = (editingItem ? editingItem._kode : form.kode)
      .trim()
      .toUpperCase();
    const namaClean = String(form.nama || '').trim();
    if (!kodeClean || !namaClean) return false;

    const logoClean = String(form.logoUrl || '').trim();
    const nomorRekeningClean = String(form.nomorRekening || '').trim();
    const saldoNum = Number(form.saldo) || 0;
    const saldoAwalNum = Number(form.saldoAwal);

    const payload = {
      ...(editingItem?.id ? { id: editingItem.id } : {}),
      kode: kodeClean,
      kodeLama: editingItem?._kode || kodeClean,
      nama: namaClean,
      Nama_Dompet: namaClean,
      jenis: form.jenis || 'Bank',
      nomorRekening: nomorRekeningClean,
      saldo: saldoNum,
      saldoAkhir: saldoNum,
      saldoAwal: Number.isFinite(saldoAwalNum)
        ? saldoAwalNum
        : (editingItem?._saldoAwal ?? 0),
      Saldo_Awal: Number.isFinite(saldoAwalNum)
        ? saldoAwalNum
        : (editingItem?._saldoAwal ?? 0),
      catatan: String(form.catatan || '').trim(),
      logoUrl: logoClean,
    };

    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = editingItem
        ? await onUpdate?.(payload)
        : await onSave?.(payload);

      if (res && typeof res === 'object' && res.dompet) {
        onRefreshDashboard?.(res);
      } else {
        await onRefreshDashboard?.();
      }
      return true;
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal menyimpan perubahan dompet.');
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  // Menjalankan validasi native form dompet sebelum submit via tombol geser
  const handleSlideConfirm = async () => {
    const formEl = formRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSubmit();
  };

  // Menghapus dompet setelah konfirmasi user
  const handleDelete = async (e, item) => {
    e.stopPropagation();
    const label = item._nama || item._kode || 'Dompet';
    if (!confirm(`Hapus dompet "${label}"?`)) return;

    setDeletingKey(item._key);
    try {
      const res = await onDelete?.({
        ...item,
        kode: item._kode,
        sumber: 'Dompet',
      });
      if (expandedKey === item._key) setExpandedKey(null);
      if (res && typeof res === 'object' && res.dompet) {
        onRefreshDashboard?.(res);
      } else {
        await onRefreshDashboard?.();
      }
    } catch (err) {
      alert('Gagal menghapus dompet: ' + (err?.message || err));
    } finally {
      setDeletingKey(null);
    }
  };

  const filterTabs = [
    { id: 'ALL', label: `Semua (${normalizedList.length})` },
    { id: 'Bank', label: `Bank (${breakdown.counts.Bank})` },
    { id: 'E-Wallet', label: `E-Wallet (${breakdown.counts['E-Wallet']})` },
    { id: 'Tunai', label: `Tunai (${breakdown.counts.Tunai})` },
  ];

  return (
    <div className="space-y-4">
      {/* HEADER */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#2E241E] truncate">
              Dompet & Rekening
            </h2>
            <p className="text-[11px] text-[#8A7E75]">
              Klik kartu untuk menggeser & buka detail
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#6E5340] text-white text-xs font-semibold shadow-sm active:scale-95 transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah
        </button>
      </div>

      {/* HERO SUMMARY + BREAKDOWN */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4B392C] via-[#6E5340] to-[#8C6D56] p-4 text-white shadow-md shadow-[#6E5340]/15 space-y-3">
        <div className="pointer-events-none absolute -top-8 -right-8 w-28 h-28 rounded-full bg-white/10 blur-2xl" />
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] text-white/75 font-medium">
              Total Saldo Terkumpul
            </div>
            <div className="text-2xl font-extrabold tracking-tight mt-0.5 tabular-nums">
              {hideSaldo ? 'Rp •••••••' : rp(breakdown.total)}
            </div>
          </div>
          {onToggleHideSaldo && (
            <button
              type="button"
              onClick={onToggleHideSaldo}
              className="p-2 rounded-xl bg-white/15 border border-white/20 text-white active:scale-90 transition"
              title={hideSaldo ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
            >
              {hideSaldo ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-[11px]">
          <div className="rounded-2xl bg-white/10 px-2.5 py-2">
            <div className="text-white/70 text-[10px]">Bank</div>
            <div className="font-bold tabular-nums truncate">
              {hideSaldo ? '••••' : rp(breakdown.sums.Bank)}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-2.5 py-2">
            <div className="text-white/70 text-[10px]">E-Wallet</div>
            <div className="font-bold tabular-nums truncate">
              {hideSaldo ? '••••' : rp(breakdown.sums['E-Wallet'])}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-2.5 py-2">
            <div className="text-white/70 text-[10px]">Tunai</div>
            <div className="font-bold tabular-nums truncate">
              {hideSaldo ? '••••' : rp(breakdown.sums.Tunai)}
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER CHIPS */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#9A8E85] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode, nama bank, atau e-wallet..."
            className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-white border border-[#EDE6DF] text-xs text-[#2E241E] placeholder:text-[#A69A91] focus:outline-none focus:border-[#8C6D56]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {filterTabs.map((tab) => {
            const active = filterJenis === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterJenis(tab.id);
                  setExpandedKey(null);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition border ${
                  active
                    ? 'bg-[#6E5340] text-white border-[#6E5340]'
                    : 'bg-white text-[#735844] border-[#EDE6DF] hover:bg-[#FAF8F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* STACKED WALLET CARDS */}
      {filteredList.length === 0 ? (
        <div className="bg-white border border-dashed border-[#E5DAD0] rounded-3xl p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-[#F3ECE5] mx-auto flex items-center justify-center">
            <Wallet className="w-5 h-5 text-[#8C6D56]" />
          </div>
          <div className="text-sm font-bold text-[#2E241E]">
            Belum ada dompet cocok
          </div>
          <p className="text-xs text-[#8A7E75]">
            Coba ubah kata kunci atau tambahkan dompet baru.
          </p>
        </div>
      ) : (
        <div className="pt-1 pb-24 space-y-2.5">
          {filteredList.map((item, idx) => {
            const theme = resolveWalletTheme(item);
            const isExpanded = expandedKey === item._key;
            const share =
              breakdown.total > 0
                ? Math.max(
                    0,
                    Math.min(100, (item._saldo / breakdown.total) * 100),
                  )
                : 0;

            return (
              <div
                key={item._key}
                style={{ zIndex: isExpanded ? 40 : idx + 1 }}
                className="relative transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleCard(item._key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleCard(item._key);
                    }
                  }}
                  className={`w-full text-left rounded-[26px] bg-gradient-to-br ${theme.bg} text-white shadow-[0_12px_28px_rgba(24,20,18,0.18)] border border-white/20 overflow-hidden cursor-pointer select-none transition-shadow ${
                    isExpanded
                      ? 'ring-2 ring-white/50 shadow-[0_20px_38px_rgba(24,20,18,0.28)]'
                      : ''
                  }`}
                >
                  <div className="px-4 pt-3.5 pb-3.5 flex items-center justify-between gap-3 border-b border-white/25">
                    <div className="flex items-center gap-3 min-w-0">
                      <WalletLogo
                        item={item}
                        jenis={item._jenis}
                        theme={theme}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold tracking-tight truncate">
                            {item._nama || item._kode}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-black/20 text-white/90 shrink-0">
                            {item._kode || theme.badge}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-white/85 truncate">
                          {item._jenis} · {item._currency}
                          {item?.catatan ? ` · ${item.catatan}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2">
                      <div>
                        <div className="text-[9px] font-semibold uppercase tracking-widest text-white/70">
                          SALDO
                        </div>
                        <div className="text-sm font-extrabold tabular-nums">
                          {formatMoneyByCurrency(
                            item._saldo,
                            item._currency,
                            hideSaldo,
                          )}
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-white/80 transition-transform duration-300 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div
                    className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isExpanded
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-4 pb-4 pt-3 space-y-3 bg-black/10">
                        <div className="flex items-center justify-between text-[11px] text-white/80">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-7 h-5 rounded bg-white/25 border border-white/30 inline-block" />
                            <Wifi className="w-3.5 h-3.5 rotate-90 opacity-80" />
                          </span>
                          <span className="font-mono tracking-widest tabular-nums">
                            {formatMaskedRekening(item._nomorRekening) ||
                              'Belum ada no. rekening'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="rounded-2xl bg-white/12 px-3 py-2">
                            <div className="text-[10px] text-white/70">
                              Saldo Awal
                            </div>
                            <div className="font-bold tabular-nums">
                              {formatMoneyByCurrency(
                                item._saldoAwal,
                                item._currency,
                                hideSaldo,
                              )}
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white/12 px-3 py-2">
                            <div className="text-[10px] text-white/70">
                              Porsi Portofolio
                            </div>
                            <div className="font-bold tabular-nums">
                              {share.toFixed(1)}%
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[10px] text-white/75">
                            Klik kartu lagi untuk menutup
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => openEdit(e, item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-semibold active:scale-95 transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={deletingKey === item._key}
                              onClick={(e) => handleDelete(e, item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/25 hover:bg-black/35 text-white text-[11px] font-semibold active:scale-95 transition disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingKey === item._key ? '...' : 'Hapus'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL TAMBAH / EDIT */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end justify-center"
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
        >
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-t-3xl p-5 space-y-3.5 border-t border-[#EDE6DF] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#2E241E]">
                {editingItem ? 'Edit Dompet' : 'Tambah Dompet'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF]"
              >
                <X className="w-4 h-4 text-[#735844]" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-[#FDF2F0] border border-[#F3D8D3] text-[11px] font-semibold text-[#B85C4F]">
                {errorMsg}
              </div>
            )}

            {/* PREVIEW OTOMATIS LOGO & WARNA KARTU */}
            {(() => {
              const previewItem = {
                kode: form.kode || 'DOMPET',
                nama: form.nama || form.kode || 'Nama Dompet',
                logoUrl: form.logoUrl || '',
              };
              const previewTheme = resolveWalletTheme(previewItem);
              return (
                <div
                  className={`rounded-2xl bg-gradient-to-br ${previewTheme.bg} p-3 text-white flex items-center justify-between gap-3 shadow-sm transition-all duration-300`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <WalletLogo
                      item={previewItem}
                      jenis={form.jenis}
                      theme={previewTheme}
                      className="w-[56px] h-10"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {form.nama || 'Nama Dompet'}
                      </div>
                      <div className="text-[10px] text-white/80 truncate">
                        {form.kode
                          ? String(form.kode).toUpperCase()
                          : 'KODE'}{' '}
                        · {form.jenis}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white/95 shrink-0">
                    {form.logoUrl
                      ? 'Logo kustom'
                      : previewTheme.isPreset
                        ? 'Logo otomatis'
                        : 'Fallback'}
                  </span>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                  Kode
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingItem)}
                  value={form.kode}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, kode: e.target.value }))
                  }
                  placeholder="BCA / GOPAY"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs uppercase disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                  Jenis
                </label>
                <select
                  value={form.jenis}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, jenis: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs"
                >
                  <option value="Bank">Bank</option>
                  <option value="E-Wallet">E-Wallet</option>
                  <option value="Tunai">Tunai</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                Nama Dompet
              </label>
              <input
                type="text"
                required
                value={form.nama}
                onChange={(e) =>
                  setForm((p) => ({ ...p, nama: e.target.value }))
                }
                placeholder="BCA Tahapan / GoPay Keluarga"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                Nomor Rekening (Opsional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.nomorRekening}
                onChange={(e) =>
                  setForm((p) => ({ ...p, nomorRekening: e.target.value }))
                }
                placeholder="Contoh: 1234567890"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-mono"
              />
              <p className="text-[10px] text-[#8A7E75] mt-1">
                {form.nomorRekening.trim()
                  ? `Tampil di kartu: ${formatMaskedRekening(form.nomorRekening)}`
                  : 'Di kartu hanya 4 digit terakhir yang ditampilkan.'}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                Saldo Saat Ini (Rp)
              </label>
              <input
                type="number"
                step="any"
                value={form.saldo}
                onChange={(e) =>
                  setForm((p) => ({ ...p, saldo: e.target.value }))
                }
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                URL Logo (Opsional)
              </label>
              <input
                type="url"
                value={form.logoUrl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, logoUrl: e.target.value }))
                }
                placeholder="https://.../logo-bank.png"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#735844] mb-1">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={form.catatan}
                onChange={(e) =>
                  setForm((p) => ({ ...p, catatan: e.target.value }))
                }
                placeholder="Rekening utama / dana darurat"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs"
              />
            </div>

            <SlideToSaveButton
              label={
                editingItem
                  ? 'Geser untuk simpan perubahan'
                  : 'Geser untuk simpan dompet'
              }
              loadingLabel="Menyimpan..."
              doneLabel={editingItem ? 'Updated' : 'Success'}
              loading={submitting}
              onConfirm={handleSlideConfirm}
              onAfterSuccess={() => setModalOpen(false)}
            />
          </form>
        </div>
      )}
    </div>
  );
}
