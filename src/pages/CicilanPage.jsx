import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Check,
  CalendarClock,
  Wallet,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

const BULAN_SHORT = [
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

// Mengambil nominal cicilan per bulan dari properti yang tersedia
const getNominalBulanan = (c) => Number(c?.perBulan ?? c?.cicilanPerBulan) || 0;

// Mengekstrak tahun & indeks bulan mulai cicilan (fallback ke bulan berjalan)
const parseStartYm = (item) => {
  const raw = String(
    item?.tanggalMulai ||
      item?.tglMulai ||
      item?.mulai ||
      item?.bulanMulai ||
      '',
  ).trim();
  const match = raw.match(/(\d{4})-(\d{2})/);
  if (match) {
    return { year: Number(match[1]), monthIndex: Number(match[2]) - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
};

// Membangun daftar chip jadwal tenor beserta status lunas/bulan berjalan
const buildScheduleChips = (item) => {
  const tenor = Math.max(0, Number(item?.tenor) || 0);
  if (!tenor) return [];

  const paidFromApi = Array.isArray(item?.bulanTerbayar)
    ? new Set(item.bulanTerbayar.map((x) => String(x).slice(0, 7)))
    : null;

  const terbayarCount = Math.min(
    tenor,
    Math.max(0, Number(item?.terbayar) || 0),
  );
  const hasStartField = Boolean(
    item?.tanggalMulai || item?.tglMulai || item?.mulai || item?.bulanMulai,
  );
  const { year, monthIndex } = parseStartYm(item);
  const nowKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const chips = [];
  for (let i = 0; i < tenor; i++) {
    const dt = new Date(year, monthIndex + i, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = hasStartField
      ? `${BULAN_SHORT[dt.getMonth()]} ${String(dt.getFullYear()).slice(-2)}`
      : `Ke-${i + 1}`;

    const isPaid = paidFromApi ? paidFromApi.has(ym) : i < terbayarCount;
    const isCurrent = hasStartField && ym === nowKey && !isPaid;

    chips.push({ key: `${ym}-${i}`, ym, label, isPaid, isCurrent });
  }
  return chips;
};

// Menentukan dompet default saat membuka modal pembayaran cicilan
const getSuggestedWallet = (c, dompetList = []) => {
  const kode = String(
    c?.dompetWajib || c?.dompetDefault || c?.dompet || '',
  ).trim();
  if (kode && dompetList.some((w) => String(w.kode) === kode)) {
    return kode;
  }
  return dompetList[0]?.kode || kode || '';
};

const INITIAL_FORM = {
  nama: '',
  perBulan: '',
  tenor: '12',
  terbayar: '0',
  totalUtang: '',
  jatuhTempo: '15',
  dompet: '',
  pemilik: 'Berdua',
};

/**
 * Halaman pengelolaan cicilan & utang: ringkasan sisa utang, jadwal termin,
 * tambah/hapus cicilan, serta fitur bayar normal & bom bayar beberapa bulan.
 */
export default function CicilanPage({
  cicilan,
  dompetList = [],
  aktorAktif = 'Suami',
  onPay,
  onAdd,
  onDelete,
  onBack,
}) {
  const addFormRef = useRef(null);
  const payFormRef = useRef(null);

  const list = cicilan?.list || [];
  const totalSisa = Number(cicilan?.totalSisaUtang) || 0;
  const kewajiban = Number(cicilan?.kewajibanBulanIni) || 0;
  const aktif = Number(cicilan?.jumlahAktif) || list.length;

  const [mountedBars, setMountedBars] = useState(false);
  const [expanded, setExpanded] = useState({});

  // Modal Bayar & Bom Bayar Cicilan
  const [payingItem, setPayingItem] = useState(null);
  const [payDompet, setPayDompet] = useState('');
  const [payNominal, setPayNominal] = useState('');
  const [payJumlahBulan, setPayJumlahBulan] = useState(1);
  const [payPeriode, setPayPeriode] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Modal Tambah Cicilan
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const { totalTenor, totalTerbayar, overallPct } = useMemo(() => {
    let tenorSum = 0;
    let paidSum = 0;
    list.forEach((c) => {
      const t = Number(c.tenor) || 0;
      const p = Math.min(t, Math.max(0, Number(c.terbayar) || 0));
      tenorSum += t;
      paidSum += p;
    });
    const pct = tenorSum > 0 ? Math.round((paidSum / tenorSum) * 100) : 0;
    return { totalTenor: tenorSum, totalTerbayar: paidSum, overallPct: pct };
  }, [list]);

  useEffect(() => {
    setMountedBars(false);
    const t = setTimeout(() => setMountedBars(true), 50);
    return () => clearTimeout(t);
  }, [list.length, totalSisa]);

  const maxBulanBayar = useMemo(() => {
    if (!payingItem) return 1;
    const tenor = Math.max(1, Number(payingItem.tenor) || 1);
    const terbayar = Math.max(0, Number(payingItem.terbayar) || 0);
    return Math.max(1, tenor - terbayar);
  }, [payingItem]);

  // Membuka modal tambah cicilan dengan nilai awal default
  const openAddModal = () => {
    setForm({
      ...INITIAL_FORM,
      dompet: dompetList[0]?.kode || '',
      pemilik: aktorAktif === 'Istri' ? 'Istri' : 'Berdua',
    });
    setOpenAdd(true);
  };

  // Memvalidasi lalu menyimpan data cicilan baru
  const handleSubmitAdd = async (e) => {
    e?.preventDefault?.();
    if (!onAdd || submittingAdd) return false;

    const nama = form.nama.trim();
    const perBulan = Number(form.perBulan) || 0;
    const tenor = Number(form.tenor) || 0;
    const terbayar = Math.max(0, Number(form.terbayar) || 0);
    const totalUtang = Number(form.totalUtang) || perBulan * tenor;
    const jatuhTempo = Math.min(31, Math.max(1, Number(form.jatuhTempo) || 1));

    if (!nama || perBulan <= 0 || tenor <= 0) {
      alert('Isi nama cicilan, nominal per bulan, dan tenor dengan benar.');
      return false;
    }

    setSubmittingAdd(true);
    try {
      await onAdd({
        nama,
        perBulan,
        tenor,
        terbayar,
        totalUtang,
        jatuhTempo,
        dompet: form.dompet,
        pemilik: form.pemilik,
      });
      return true;
    } catch (err) {
      alert('Gagal menyimpan cicilan: ' + (err?.message || err));
      return false;
    } finally {
      setSubmittingAdd(false);
    }
  };

  // Menjalankan validasi native form tambah cicilan sebelum submit via tombol geser
  const handleSlideAdd = async () => {
    const formEl = addFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSubmitAdd();
  };

  // Menghapus cicilan (dipindah ke Riwayat Hapus) setelah konfirmasi
  const handleDeleteClick = async (item) => {
    if (!onDelete || !item?.id || deletingId) return;
    const label = item.nama || item.judul || 'Cicilan';
    const ok = window.confirm(
      `Hapus cicilan "${label}"?\nData akan dipindahkan ke Riwayat Hapus.`,
    );
    if (!ok) return;

    setDeletingId(item.id);
    try {
      await onDelete(item);
    } catch (err) {
      alert('Gagal menghapus cicilan: ' + (err?.message || err));
    } finally {
      setDeletingId('');
    }
  };

  // Membuka modal pembayaran cicilan dan menyiapkan periode & nominal default
  const openPayModal = (c) => {
    const chips = buildScheduleChips(c);
    const nextUnpaid = chips.find((ch) => !ch.isPaid);
    const nowYm = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const nominalBulanan = getNominalBulanan(c);

    setPayingItem(c);
    setPayDompet(getSuggestedWallet(c, dompetList));
    setPayJumlahBulan(1);
    setPayNominal(
      String(nominalBulanan || Number(c.sisaUtang ?? c.sisa) || ''),
    );
    setPayPeriode(nextUnpaid?.ym || nowYm);
  };

  // Memperbarui jumlah bulan yang dibayar (bom bayar) dan menghitung ulang total nominal
  const handleChangeJumlahBulan = (nextCount) => {
    const clamped = Math.min(
      maxBulanBayar,
      Math.max(1, Number(nextCount) || 1),
    );
    setPayJumlahBulan(clamped);
    const perBulan = getNominalBulanan(payingItem);
    if (perBulan > 0) {
      setPayNominal(String(perBulan * clamped));
    }
  };

  const selectedDompetObj = useMemo(
    () => dompetList.find((w) => String(w.kode) === String(payDompet)),
    [dompetList, payDompet],
  );

  const nominalNum = Number(payNominal) || 0;
  const saldoKurang =
    selectedDompetObj && nominalNum > Number(selectedDompetObj.saldo || 0);

  // Memvalidasi dan mengirim pembayaran cicilan ke server
  const handleConfirmPay = async (e) => {
    e?.preventDefault?.();
    if (!payingItem || !onPay || submittingPay) return false;
    if (!payDompet) {
      alert('Pilih dompet sumber terlebih dahulu.');
      return false;
    }
    if (nominalNum <= 0) {
      alert('Nominal pembayaran harus lebih dari 0.');
      return false;
    }

    setSubmittingPay(true);
    try {
      await onPay({
        cicilanId: payingItem.id,
        namaCicilan: payingItem.nama || payingItem.judul || 'Cicilan',
        dompet: payDompet,
        nominal: nominalNum,
        jumlahBulan: payJumlahBulan,
        periode: payPeriode,
        aktor: aktorAktif,
      });
      return true;
    } catch (err) {
      alert('Gagal membayar cicilan: ' + (err?.message || err));
      return false;
    } finally {
      setSubmittingPay(false);
    }
  };

  // Menjalankan validasi native form bayar cicilan sebelum submit via tombol geser
  const handleSlidePay = async () => {
    const formEl = payFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleConfirmPay();
  };

  // Membuka atau menutup rincian jadwal termin pada kartu cicilan tertentu
  const toggleExpand = (key, defaultOpen) => {
    setExpanded((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? !defaultOpen : !prev[key],
    }));
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#EDE6DF] text-xs font-semibold active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali
          </button>
          <h2 className="text-sm font-bold text-[#3D3129]">Cicilan & Utang</h2>
        </div>

        {onAdd && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#8C6D56] text-white text-xs font-semibold active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah
          </button>
        )}
      </div>

      {/* Ringkasan Utama */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs text-[#8A7E75]">Total Sisa Utang</div>
            <div className="text-2xl font-bold text-[#B85C4F] mt-0.5 tabular-nums">
              {rp(totalSisa)}
            </div>
          </div>
          {totalTenor > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-[#F3ECE5] text-[#8C6D56] text-[10px] font-bold tabular-nums">
              {overallPct}% lunas
            </span>
          )}
        </div>

        {totalTenor > 0 && (
          <div className="space-y-1">
            <div className="w-full h-2 bg-[#F3ECE6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#4F7A5E] rounded-full transition-all duration-700 ease-out"
                style={{
                  width: mountedBars ? `${Math.max(3, overallPct)}%` : '0%',
                }}
              />
            </div>
            <div className="text-[10px] text-[#8A7E75] flex justify-between tabular-nums">
              <span>
                Sudah terbayar {totalTerbayar} dari {totalTenor} termin
              </span>
              <span>Sisa {Math.max(0, totalTenor - totalTerbayar)} termin</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EDE6DF]">
          <div>
            <div className="text-[11px] text-[#8A7E75]">
              Kewajiban Bulan Ini
            </div>
            <div className="text-sm font-semibold text-[#3D3129] tabular-nums">
              {rp(kewajiban)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8A7E75]">Cicilan Aktif</div>
            <div className="text-sm font-semibold text-[#3D3129]">
              {aktif} item
            </div>
          </div>
        </div>
      </div>

      {/* Daftar Cicilan */}
      <div className="space-y-2.5">
        {list.length === 0 ? (
          <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75]">
            Tidak ada cicilan aktif.
          </div>
        ) : (
          list.map((c, i) => {
            const key = c.id || `cicilan-${i}`;
            const tenor = Number(c.tenor) || 0;
            const terbayar = Math.min(
              tenor,
              Math.max(0, Number(c.terbayar) || 0),
            );
            const sisaTenor = Math.max(0, tenor - terbayar);
            const sisaNilai = Number(c.sisaUtang ?? c.sisa ?? 0);
            const nominalBulanan = getNominalBulanan(c);
            const pct = tenor > 0 ? Math.round((terbayar / tenor) * 100) : 0;
            const isLunas = tenor > 0 && terbayar >= tenor && sisaNilai <= 0;

            const chips = buildScheduleChips(c);
            const paidLabels = chips
              .filter((ch) => ch.isPaid)
              .map((ch) => ch.label);
            const defaultOpen = tenor > 0 && tenor <= 12;
            const isOpen =
              expanded[key] === undefined ? defaultOpen : expanded[key];

            return (
              <div
                key={key}
                style={{ animationDelay: `${Math.min(i * 60, 240)}ms` }}
                className="tab-fade-in bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isLunas ? 'bg-[#4F7A5E]/15' : 'bg-[#F3ECE5]'
                      }`}
                    >
                      <CreditCard
                        className={`w-4 h-4 ${isLunas ? 'text-[#4F7A5E]' : 'text-[#8C6D56]'}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-[#3D3129] truncate">
                          {c.nama || c.judul || 'Cicilan'}
                        </span>
                        {isLunas && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#4F7A5E]/15 text-[#4F7A5E] text-[9px] font-bold shrink-0">
                            LUNAS
                          </span>
                        )}
                        {c.sudahBayarBulanIni && !isLunas && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#4F7A5E]/12 text-[#3B5E47] text-[9px] font-bold shrink-0">
                            Sudah Bayar Bln Ini
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8A7E75] tabular-nums">
                        {tenor > 0
                          ? `Sudah bayar ${terbayar}/${tenor} bln • Sisa ${sisaTenor} bln`
                          : c.status || 'Aktif'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 shrink-0">
                    <div className="text-right">
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          isLunas ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
                        }`}
                      >
                        {rp(sisaNilai)}
                      </div>
                      <div className="text-[10px] text-[#8A7E75]">
                        {isLunas ? 'Lunas' : 'Sisa'}
                      </div>
                    </div>
                    {onDelete && c.id && (
                      <button
                        type="button"
                        disabled={deletingId === c.id}
                        onClick={() => handleDeleteClick(c)}
                        className="p-1.5 rounded-lg bg-[#FAF8F5] border border-[#EDE6DF] text-[#B85C4F] hover:bg-[#B85C4F]/10 active:scale-90 transition disabled:opacity-50"
                        title="Hapus cicilan"
                        aria-label="Hapus cicilan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {tenor > 0 && (
                  <div className="w-full h-2 bg-[#F3ECE6] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${
                        isLunas ? 'bg-[#4F7A5E]' : 'bg-[#8C6D56]'
                      }`}
                      style={{
                        width: mountedBars ? `${Math.max(3, pct)}%` : '0%',
                        transitionDelay: `${Math.min(i * 60, 240)}ms`,
                      }}
                    />
                  </div>
                )}

                {chips.length > 0 && (
                  <div className="pt-2 border-t border-[#F3ECE6] space-y-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(key, defaultOpen)}
                      className="w-full flex items-center justify-between text-left text-[11px] text-[#8A7E75] hover:text-[#3D3129] transition"
                    >
                      <span className="truncate pr-2">
                        {paidLabels.length > 0
                          ? `Sudah bayar: ${paidLabels.slice(0, 4).join(', ')}${
                              paidLabels.length > 4
                                ? ` +${paidLabels.length - 4} bln`
                                : ''
                            }`
                          : 'Belum ada bulan yang tercatat lunas'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#8C6D56] shrink-0">
                        {isOpen ? 'Tutup' : 'Rincian'}
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="space-y-1.5 tab-fade-in">
                        <div className="flex flex-wrap gap-1.5">
                          {chips.map((ch) => (
                            <span
                              key={ch.key}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                                ch.isPaid
                                  ? 'bg-[#4F7A5E]/12 text-[#3B5E47] border-[#4F7A5E]/25'
                                  : ch.isCurrent
                                    ? 'bg-[#FFF8EC] text-[#B45309] border-[#D97706]/40'
                                    : 'bg-[#FAF8F5] text-[#8A7E75] border-[#EDE6DF]'
                              }`}
                            >
                              {ch.isPaid && <Check className="w-3 h-3" />}
                              {ch.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-[#EDE6DF] flex items-center justify-between gap-2">
                  <div className="text-[11px] text-[#8A7E75] min-w-0">
                    <div className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-[#8C6D56]" />
                      {c.jatuhTempo || c.tanggalJatuhTempo
                        ? `Jatuh tempo: Tgl ${c.jatuhTempo || c.tanggalJatuhTempo}`
                        : 'Angsuran per bulan'}
                    </div>
                    {nominalBulanan > 0 && (
                      <div className="font-semibold text-[#3D3129] tabular-nums">
                        {rp(nominalBulanan)}/bln
                      </div>
                    )}
                  </div>

                  {!isLunas && onPay && (
                    <button
                      type="button"
                      onClick={() => openPayModal(c)}
                      className="px-3.5 py-2 rounded-xl bg-[#8C6D56] text-white text-xs font-semibold active:scale-95 transition shrink-0"
                    >
                      Bayar Cicilan
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Tambah Cicilan */}
      {openAdd && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setOpenAdd(false)}
        >
          <form
            ref={addFormRef}
            onSubmit={handleSubmitAdd}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Tambah Cicilan
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Catat cicilan baru ke sheet Cicilan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenAdd(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] text-[#8A7E75] block mb-1">
                  Nama Cicilan
                </label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nama: e.target.value }))
                  }
                  placeholder="Contoh: Pinjaman BNI / Cicilan HP"
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Cicilan / Bulan
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.perBulan}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, perBulan: e.target.value }))
                    }
                    placeholder="500000"
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Tenor (Bulan)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.tenor}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, tenor: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Terbayar
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.terbayar}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, terbayar: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Tgl Tempo
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={form.jatuhTempo}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, jatuhTempo: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Pemilik
                  </label>
                  <select
                    value={form.pemilik}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, pemilik: e.target.value }))
                    }
                    className="w-full h-10 px-2 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  >
                    <option value="Berdua">Berdua</option>
                    <option value="Suami">Suami</option>
                    <option value="Istri">Istri</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Dompet Saran
                  </label>
                  <select
                    value={form.dompet}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, dompet: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  >
                    {dompetList.map((w) => (
                      <option key={w.kode} value={w.kode}>
                        {w.nama} ({w.kode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Total Utang (Opsional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.totalUtang}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, totalUtang: e.target.value }))
                    }
                    placeholder="Otomatis"
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label="Geser untuk simpan cicilan"
                loadingLabel="Menyimpan..."
                doneLabel="Success"
                loading={submittingAdd}
                onConfirm={handleSlideAdd}
                onAfterSuccess={() => {
                  setOpenAdd(false);
                  setForm(INITIAL_FORM);
                }}
              />
              <button
                type="button"
                onClick={() => setOpenAdd(false)}
                className="w-full h-9 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129]"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Bayar & Bom Bayar Cicilan */}
      {payingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setPayingItem(null)}
        >
          <form
            ref={payFormRef}
            onSubmit={handleConfirmPay}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3.5 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Bayar Cicilan
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  {payingItem.nama || payingItem.judul || 'Cicilan'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingItem(null)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] text-[#8A7E75] flex items-center gap-1 mb-1">
                  <Wallet className="w-3.5 h-3.5 text-[#8C6D56]" />
                  Dompet Sumber
                </label>
                <select
                  value={payDompet}
                  onChange={(e) => setPayDompet(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                >
                  {dompetList.map((w) => (
                    <option key={w.kode} value={w.kode}>
                      {w.nama} ({w.kode}) — {rp(w.saldo)}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[#8A7E75] mt-1">
                  Bebas pilih dompet mana saja yang sedang ada saldonya.
                </p>
              </div>

              {/* Bom Bayar */}
              <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-[#3D3129]">
                      Jumlah Bulan Dibayar
                    </div>
                    <div className="text-[10px] text-[#8A7E75]">
                      Sisa tenor: {maxBulanBayar} bulan
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={payJumlahBulan <= 1}
                      onClick={() =>
                        handleChangeJumlahBulan(payJumlahBulan - 1)
                      }
                      className="w-8 h-8 rounded-xl bg-white border border-[#EDE6DF] font-bold text-[#3D3129] disabled:opacity-40 active:scale-90 transition"
                    >
                      -
                    </button>
                    <span className="min-w-[36px] text-center text-sm font-bold text-[#8C6D56] tabular-nums">
                      {payJumlahBulan}x
                    </span>
                    <button
                      type="button"
                      disabled={payJumlahBulan >= maxBulanBayar}
                      onClick={() =>
                        handleChangeJumlahBulan(payJumlahBulan + 1)
                      }
                      className="w-8 h-8 rounded-xl bg-white border border-[#EDE6DF] font-bold text-[#3D3129] disabled:opacity-40 active:scale-90 transition"
                    >
                      +
                    </button>
                  </div>
                </div>

                {maxBulanBayar > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 6]
                      .filter((n) => n <= maxBulanBayar)
                      .map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handleChangeJumlahBulan(n)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition ${
                            payJumlahBulan === n
                              ? 'bg-[#8C6D56] text-white border-[#8C6D56]'
                              : 'bg-white text-[#8A7E75] border-[#EDE6DF]'
                          }`}
                        >
                          {n === 1 ? '1 bln' : `Bom ${n} bln`}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Periode Mulai
                  </label>
                  <input
                    type="text"
                    value={payPeriode}
                    onChange={(e) => setPayPeriode(e.target.value)}
                    placeholder="2026-12"
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#8A7E75] block mb-1">
                    Total Nominal Bayar
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={payNominal}
                    onChange={(e) => setPayNominal(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                </div>
              </div>

              {saldoKurang && (
                <div className="p-2.5 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/30 text-[11px] text-[#B85C4F]">
                  Saldo {selectedDompetObj.kode} ({rp(selectedDompetObj.saldo)})
                  lebih kecil dari nominal bayar.
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label={
                  payJumlahBulan > 1
                    ? `Geser untuk bom bayar ${payJumlahBulan}x`
                    : 'Geser untuk konfirmasi bayar'
                }
                loadingLabel="Memproses..."
                doneLabel="Paid"
                disabled={saldoKurang}
                loading={submittingPay}
                onConfirm={handleSlidePay}
                onAfterSuccess={() => setPayingItem(null)}
              />
              <button
                type="button"
                onClick={() => setPayingItem(null)}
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
