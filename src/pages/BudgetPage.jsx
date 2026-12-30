import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Plus, Trash2, Pencil, X, PieChart } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

const KATEGORI_OPSI = [
  'Makan & Minum',
  'Belanja Bulanan',
  'Belanja Sembako',
  'Transportasi',
  'Tagihan & Rutin',
  'Belanja Fashion',
  'Perawatan Diri',
  'Hiburan',
  'Kesehatan',
  'Biaya Admin & Bank',
  'Lain-lain',
];

/**
 * Halaman pengelolaan budget bulanan per kategori beserta progres realisasi
 * pengeluaran bulan berjalan.
 */
export default function BudgetPage({
  txList = [],
  bulanKey,
  budgetList: externalList,
  onChangeBudgetList,
  onSaveBudget,
  onDeleteBudget,
  onBack,
}) {
  const [internalList, setInternalList] = useState(
    Array.isArray(externalList) ? externalList : [],
  );
  const [loading, setLoading] = useState(externalList === undefined);
  const [error, setError] = useState('');

  const [openModal, setOpenModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({ kategori: KATEGORI_OPSI[0], limit: '' });
  const [saving, setSaving] = useState(false);
  const [deletingKat, setDeletingKat] = useState('');

  const budgetList = externalList !== undefined ? externalList : internalList;

  // Memperbarui daftar budget lokal dan meneruskannya ke parent bila callback tersedia
  const setBudgetList = (next) => {
    const arr = Array.isArray(next) ? next : [];
    setInternalList(arr);
    onChangeBudgetList?.(arr);
  };

  // Hanya fetch jika externalList benar-benar tidak dikirim dari App.jsx
  useEffect(() => {
    if (externalList !== undefined) {
      setLoading(false);
      return;
    }

    let active = true;
    async function loadBudget() {
      setLoading(true);
      setError('');
      try {
        const data = await apiGet('budget');
        if (active) setBudgetList(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setError(err?.message || 'Gagal memuat budget.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBudget();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalList]);

  // Hitung realisasi pengeluaran bulan ini per kategori (tanpa transfer)
  const pakaiPerKat = useMemo(() => {
    const map = {};
    txList.forEach((t) => {
      const idStr = String(t.id || '').toUpperCase();
      if (idStr.startsWith('TF-') || t.tipe !== 'KELUAR') return;
      const tgl = String(t.bulan || t.tglIso || '');
      if (bulanKey && !tgl.startsWith(bulanKey)) return;
      const kat = String(t.kategori || 'Lain-lain').trim();
      map[kat] = (map[kat] || 0) + (Number(t.nominal) || 0);
    });
    return map;
  }, [txList, bulanKey]);

  const totalLimit = useMemo(
    () => budgetList.reduce((s, b) => s + (Number(b.limit) || 0), 0),
    [budgetList],
  );

  const totalPakai = useMemo(
    () => budgetList.reduce((s, b) => s + (pakaiPerKat[b.kategori] || 0), 0),
    [budgetList, pakaiPerKat],
  );

  const totalSisa = totalLimit - totalPakai;
  const totalPct =
    totalLimit > 0
      ? Math.min(100, Math.round((totalPakai / totalLimit) * 100))
      : 0;

  // Membuka modal tambah budget baru dengan form kosong
  function openAddModal() {
    setIsEditing(false);
    setForm({ kategori: KATEGORI_OPSI[0], limit: '' });
    setOpenModal(true);
  }

  // Membuka modal edit untuk kategori budget yang dipilih
  function handleEdit(b) {
    setIsEditing(true);
    setForm({ kategori: b.kategori, limit: String(Number(b.limit) || '') });
    setOpenModal(true);
  }

  // Menyimpan atau memperbarui batas budget kategori
  async function handleSimpan(e) {
    e?.preventDefault();
    if (saving) return false;

    const katClean = String(form.kategori || '').trim();
    const limitNum = Number(form.limit) || 0;
    if (!katClean || limitNum <= 0) {
      alert('Masukkan kategori dan nominal limit yang valid (lebih dari 0).');
      return false;
    }

    setSaving(true);
    try {
      const payload = { kategori: katClean, limit: limitNum };
      if (onSaveBudget) {
        const updated = await onSaveBudget(payload);
        if (Array.isArray(updated)) setBudgetList(updated);
      } else {
        const updated = await apiPost('simpanBudget', payload);
        setBudgetList(Array.isArray(updated) ? updated : []);
      }
      return true;
    } catch (err) {
      alert('Gagal menyimpan budget: ' + (err?.message || err));
      throw err;
    } finally {
      setSaving(false);
    }
  }

  // Menghapus batas budget untuk kategori tertentu setelah konfirmasi
  async function handleHapus(kategori) {
    if (!kategori || deletingKat) return;
    if (!confirm(`Hapus budget untuk "${kategori}"?`)) return;

    setDeletingKat(kategori);
    try {
      if (onDeleteBudget) {
        const updated = await onDeleteBudget(kategori);
        if (Array.isArray(updated)) setBudgetList(updated);
      } else {
        const updated = await apiPost('hapusBudget', { kategori });
        setBudgetList(Array.isArray(updated) ? updated : []);
      }
    } catch (err) {
      alert('Gagal menghapus budget: ' + (err?.message || err));
    } finally {
      setDeletingKat('');
    }
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#EDE6DF] text-xs font-semibold text-[#3D3129] active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali
          </button>
          <h2 className="text-sm font-bold text-[#3D3129]">Budget Bulanan</h2>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#8C6D56] text-white text-xs font-semibold active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Atur
        </button>
      </div>

      {/* Ringkasan Card Putih (seragam dengan menu lain) */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#8A7E75]">
              Sisa Budget ({bulanKey || 'Bulan Ini'})
            </div>
            <div
              className={`text-2xl font-bold mt-0.5 tabular-nums ${
                totalSisa < 0 ? 'text-[#B85C4F]' : 'text-[#3D3129]'
              }`}
            >
              {totalSisa >= 0 ? rp(totalSisa) : `- ${rp(Math.abs(totalSisa))}`}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums ${
              totalPct >= 100
                ? 'bg-[#B85C4F]/15 text-[#B85C4F]'
                : totalPct >= 75
                  ? 'bg-[#FFF8EC] text-[#B45309]'
                  : 'bg-[#F3ECE5] text-[#8C6D56]'
            }`}
          >
            {totalPct}%
          </span>
        </div>

        <div className="w-full h-2 bg-[#F3ECE6] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              totalPct >= 100
                ? 'bg-[#B85C4F]'
                : totalPct >= 75
                  ? 'bg-[#D97706]'
                  : 'bg-[#4F7A5E]'
            }`}
            style={{ width: `${totalPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F3ECE6] text-[11px]">
          <div className="text-[#8A7E75]">
            Total Limit:{' '}
            <strong className="text-[#3D3129] tabular-nums">
              {rp(totalLimit)}
            </strong>
          </div>
          <div className="text-right text-[#8A7E75]">
            Terpakai:{' '}
            <strong className="text-[#3D3129] tabular-nums">
              {rp(totalPakai)}
            </strong>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/30 text-xs text-[#B85C4F]">
          {error}
        </div>
      )}

      {/* Daftar Budget per Kategori */}
      {loading ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75]">
          Memuat budget...
        </div>
      ) : budgetList.length === 0 ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75] space-y-1.5">
          <PieChart className="w-7 h-7 text-[#C8AD96] mx-auto" />
          <div>
            Belum ada batas budget. Klik <strong>Atur</strong> untuk mulai.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {budgetList.map((b) => {
            const pakai = pakaiPerKat[b.kategori] || 0;
            const limit = Number(b.limit) || 0;
            const sisa = limit - pakai;
            const pct = limit > 0 ? Math.round((pakai / limit) * 100) : 0;
            const over = pct >= 100 && limit > 0;
            const isDeleting = deletingKat === b.kategori;

            const barColor = over
              ? 'bg-[#B85C4F]'
              : pct >= 75
                ? 'bg-[#D97706]'
                : 'bg-[#4F7A5E]';

            return (
              <div
                key={b.kategori}
                className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#3D3129] truncate">
                      {b.kategori}
                    </div>
                    <div className="text-[11px] text-[#8A7E75] tabular-nums mt-0.5">
                      {rp(pakai)} / {rp(limit)} ({pct}%)
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      over
                        ? 'bg-[#B85C4F]/15 text-[#B85C4F]'
                        : pct >= 75
                          ? 'bg-[#FFF8EC] text-[#B45309]'
                          : 'bg-[#F3ECE5] text-[#8C6D56]'
                    }`}
                  >
                    {over ? `Over ${rp(Math.abs(sisa))}` : `Sisa ${rp(sisa)}`}
                  </span>
                </div>

                <div className="w-full h-1.5 bg-[#F3ECE6] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${barColor} rounded-full transition-all duration-500`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F3ECE6]">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => handleEdit(b)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129] active:scale-95 transition disabled:opacity-50"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#8C6D56]" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => handleHapus(b.kategori)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-xs font-semibold text-[#B85C4F] active:scale-95 transition disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isDeleting ? 'Menghapus...' : 'Hapus'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Budget */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setOpenModal(false)}
        >
          <form
            onSubmit={handleSimpan}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  {isEditing ? 'Edit Budget Kategori' : 'Atur Budget Kategori'}
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Batas pengeluaran bulanan (virtual, tidak memotong saldo)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Kategori <span className="text-[#B85C4F]">*</span>
                </label>
                <select
                  value={form.kategori}
                  disabled={isEditing}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, kategori: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] disabled:opacity-75"
                >
                  {KATEGORI_OPSI.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[#8A7E75] mt-1">
                  Pilih kategori pengeluaran yang ingin dibatasi.
                </p>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Batas Limit per Bulan (Rp){' '}
                  <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  required
                  value={form.limit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, limit: e.target.value }))
                  }
                  placeholder="Contoh: 1500000"
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                />
                <p className="text-[10px] text-[#8A7E75] mt-1">
                  Masukkan angka penuh tanpa titik atau simbol Rp.
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label={isEditing ? 'Geser untuk update budget' : 'Geser untuk simpan budget'}
                loadingLabel="Menyimpan..."
                doneLabel={isEditing ? 'Updated' : 'Success'}
                tone="brown"
                loading={saving}
                disabled={!String(form.kategori || '').trim() || (Number(form.limit) || 0) <= 0}
                onConfirm={() => handleSimpan()}
                onAfterSuccess={() => {
                  setOpenModal(false);
                  setForm({ kategori: KATEGORI_OPSI[0], limit: '' });
                }}
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => setOpenModal(false)}
                className="w-full h-9 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#8A7E75] disabled:opacity-50"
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
