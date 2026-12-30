import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  PiggyBank,
} from 'lucide-react';
import { apiGet, apiPost } from '../api';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/**
 * Halaman target menabung: menampilkan progres tabungan, menambah/menghapus target,
 * serta menyetor dana sekaligus mencatat transfer antar dompet.
 */
export default function TabunganPage({
  dompetList = [],
  tabunganList: externalList,
  onChangeTabunganList,
  onBack,
  onRefreshDashboard,
  onSaveGoal,
  onSetorGoal,
  onDeleteGoal,
}) {
  const addFormRef = useRef(null);
  const setorFormRef = useRef(null);

  const [internalList, setInternalList] = useState(
    Array.isArray(externalList) ? externalList : [],
  );
  const [loading, setLoading] = useState(externalList === undefined);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  // Modal Tambah Target Baru
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    nama: '',
    target: '',
    terkumpul: '0',
    targetTanggal: '',
    pemilik: 'Berdua',
  });

  // Modal Setor (+ Nabung)
  const [setorItem, setSetorItem] = useState(null);
  const [setorForm, setSetorForm] = useState({
    nominal: '',
    dompetAsal: '',
    dompetTabungan: '',
  });

  const tabunganList = externalList !== undefined ? externalList : internalList;

  // Memperbarui state daftar tabungan lokal dan meneruskannya ke parent bila tersedia
  const setTabunganList = (next) => {
    const arr = Array.isArray(next) ? next : [];
    setInternalList(arr);
    onChangeTabunganList?.(arr);
  };

  // Hanya fetch jika externalList benar-benar tidak dikirim dari App.jsx
  useEffect(() => {
    if (externalList !== undefined) {
      setLoading(false);
      return;
    }

    let active = true;
    async function loadTabungan() {
      setLoading(true);
      setError('');
      try {
        const data = await apiGet('tabungan');
        if (active) setTabunganList(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setError(err?.message || 'Gagal memuat tabungan.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadTabungan();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalList]);

  // Update default dompet jika dompetList baru termuat
  useEffect(() => {
    if (dompetList.length > 0) {
      const firstKode = dompetList[0]?.kode || '';
      const tabunganWallet =
        dompetList.find((d) =>
          String(d.nama || d.kode)
            .toLowerCase()
            .includes('tabung'),
        )?.kode ||
        dompetList[1]?.kode ||
        firstKode;

      setSetorForm((prev) => ({
        ...prev,
        dompetAsal: prev.dompetAsal || firstKode,
        dompetTabungan: prev.dompetTabungan || tabunganWallet,
      }));
    }
  }, [dompetList]);

  const totalTerkumpul = useMemo(
    () => tabunganList.reduce((s, t) => s + (Number(t.terkumpul) || 0), 0),
    [tabunganList],
  );
  const totalTarget = useMemo(
    () => tabunganList.reduce((s, t) => s + (Number(t.target) || 0), 0),
    [tabunganList],
  );
  const totalPct =
    totalTarget > 0
      ? Math.min(100, Math.round((totalTerkumpul / totalTarget) * 100))
      : 0;

  // Memvalidasi dan menyimpan target tabungan baru
  async function handleSimpanTarget(e) {
    e?.preventDefault?.();
    if (saving) return false;

    const nama = form.nama.trim();
    const targetNum = Number(form.target) || 0;
    const terkumpulNum = Math.max(0, Number(form.terkumpul) || 0);

    if (!nama || targetNum <= 0) {
      alert('Nama target dan nominal target wajib diisi (lebih dari 0).');
      return false;
    }

    setSaving(true);
    try {
      const payload = {
        nama,
        target: targetNum,
        terkumpul: terkumpulNum,
        targetTanggal: form.targetTanggal,
        pemilik: form.pemilik,
      };
      const updated = onSaveGoal
        ? await onSaveGoal(payload)
        : await apiPost('simpanTabungan', payload);

      if (Array.isArray(updated)) {
        setTabunganList(updated);
      }
      return true;
    } catch (err) {
      alert('Gagal menyimpan target: ' + (err?.message || err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Menjalankan validasi native form tambah target sebelum submit via tombol geser
  const handleSlideAdd = async () => {
    const formEl = addFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSimpanTarget();
  };

  // Memvalidasi dan mencatat setoran tabungan beserta transfer dari dompet asal
  async function handleSetor(e) {
    e?.preventDefault?.();
    if (saving || !setorItem) return false;

    const nominalNum = Number(setorForm.nominal) || 0;
    if (nominalNum <= 0) {
      alert('Masukkan nominal setoran yang valid.');
      return false;
    }
    if (!setorForm.dompetAsal || !setorForm.dompetTabungan) {
      alert('Pilih dompet asal dan dompet tabungan terlebih dahulu.');
      return false;
    }
    if (setorForm.dompetAsal === setorForm.dompetTabungan) {
      alert('Dompet asal dan dompet tujuan tidak boleh sama.');
      return false;
    }

    setSaving(true);
    try {
      const payload = {
        idTarget: setorItem.id,
        nominal: nominalNum,
        dompetAsal: setorForm.dompetAsal,
        dompetTabungan: setorForm.dompetTabungan,
      };
      const res = onSetorGoal
        ? await onSetorGoal(payload)
        : await apiPost('tambahSetoranTabungan', payload);

      if (Array.isArray(res?.tabungan)) {
        setTabunganList(res.tabungan);
      } else if (Array.isArray(res)) {
        setTabunganList(res);
      }
      if (res?.dashboard && onRefreshDashboard) {
        onRefreshDashboard(res.dashboard);
      }
      return true;
    } catch (err) {
      alert('Gagal menambahkan setoran: ' + (err?.message || err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Menjalankan validasi native form setor sebelum submit via tombol geser
  const handleSlideSetor = async () => {
    const formEl = setorFormRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSetor();
  };

  // Menghapus target tabungan (dipindah ke Riwayat Hapus) setelah konfirmasi
  async function handleHapus(item) {
    if (!item?.id || deletingId) return;
    if (!confirm(`Hapus target tabungan "${item.nama}"?`)) return;

    setDeletingId(item.id);
    try {
      const updated = onDeleteGoal
        ? await onDeleteGoal(item)
        : await apiPost('hapusTabungan', { id: item.id });

      if (Array.isArray(updated)) {
        setTabunganList(updated);
      }
    } catch (err) {
      alert('Gagal menghapus target: ' + (err?.message || err));
    } finally {
      setDeletingId('');
    }
  }

  return (
    <div className="space-y-3">
      {/* Header Sub-halaman */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 bg-white border border-[#EDE6DF] text-[#3D3129] px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali
          </button>
          <h2 className="text-sm font-bold text-[#3D3129]">Target Menabung</h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1 bg-[#8C6D56] text-white px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah
        </button>
      </div>

      {/* Ringkasan Card Putih (seragam dengan menu lain) */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#8A7E75]">Total Dana Terkumpul</div>
            <div className="text-2xl font-bold text-[#3D3129] mt-0.5 tabular-nums">
              {rp(totalTerkumpul)}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#F3ECE5] text-[#8C6D56] text-[10px] font-bold tabular-nums">
            {totalPct}%
          </span>
        </div>

        <div className="w-full h-2 bg-[#F3ECE6] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#4F7A5E] rounded-full transition-all duration-500"
            style={{ width: `${totalPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#F3ECE6] text-[11px] text-[#8A7E75]">
          <span>{tabunganList.length} target aktif</span>
          <span>
            Target:{' '}
            <strong className="text-[#3D3129] tabular-nums">
              {rp(totalTarget)}
            </strong>
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/30 text-xs text-[#B85C4F]">
          {error}
        </div>
      )}

      {/* Daftar Target Tabungan */}
      {loading ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75]">
          Memuat target tabungan...
        </div>
      ) : tabunganList.length === 0 ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center space-y-1.5">
          <PiggyBank className="w-7 h-7 text-[#C8AD96] mx-auto" />
          <div className="text-xs text-[#8A7E75]">
            Belum ada target tabungan. Klik <strong>Tambah</strong> untuk mulai.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {tabunganList.map((t) => {
            const target = Number(t.target) || 0;
            const kumpul = Number(t.terkumpul) || 0;
            const pct =
              target > 0
                ? Math.min(100, Math.round((kumpul / target) * 100))
                : 0;
            const isDone = target > 0 && kumpul >= target;
            const isDeleting = deletingId === t.id;

            return (
              <div
                key={t.id}
                className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#3D3129] truncate">
                      {t.nama}
                    </div>
                    {t.targetTanggal && (
                      <div className="text-[11px] text-[#8A7E75] mt-0.5">
                        Target: {t.targetTanggal}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F3ECE5] text-[#8C6D56]">
                      {t.pemilik || 'Berdua'}
                    </span>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleHapus(t)}
                      className="p-1.5 rounded-lg bg-[#B85C4F]/10 text-[#B85C4F] disabled:opacity-50"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-[#F3ECE6] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isDone ? 'bg-[#4F7A5E]' : 'bg-[#8C6D56]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <div className="text-[#8A7E75] tabular-nums">
                    <strong className="text-[#3D3129]">{rp(kumpul)}</strong> /{' '}
                    {rp(target)} ({pct}%)
                  </div>
                  {isDone ? (
                    <span className="inline-flex items-center gap-1 bg-[#4F7A5E]/10 text-[#4F7A5E] px-2.5 py-1 rounded-full font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Tercapai
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSetorItem(t)}
                      className="bg-[#8C6D56] text-white px-3 py-1 rounded-full font-semibold active:scale-95 transition"
                    >
                      + Nabung
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah Target Baru */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) =>
            e.target === e.currentTarget && setShowAddModal(false)
          }
        >
          <form
            ref={addFormRef}
            onSubmit={handleSimpanTarget}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Tambah Target Menabung
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Buat pos tabungan khusus untuk tujuan tertentu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Nama Target <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Dana Darurat / Liburan"
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Nominal Target (Rp){' '}
                    <span className="text-[#B85C4F]">*</span>
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    placeholder="Contoh: 10000000"
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.target}
                    onChange={(e) =>
                      setForm({ ...form, target: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Sudah Terkumpul (Rp)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="0"
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.terkumpul}
                    onChange={(e) =>
                      setForm({ ...form, terkumpul: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Target Tanggal
                  </label>
                  <input
                    type="date"
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={form.targetTanggal}
                    onChange={(e) =>
                      setForm({ ...form, targetTanggal: e.target.value })
                    }
                  />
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
                    <option value="Berdua">Berdua</option>
                    <option value="Suami">Suami</option>
                    <option value="Istri">Istri</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label="Geser untuk simpan target"
                loadingLabel="Menyimpan..."
                doneLabel="Success"
                loading={saving}
                tone="brown"
                onConfirm={handleSlideAdd}
                onAfterSuccess={() => {
                  setShowAddModal(false);
                  setForm({
                    nama: '',
                    target: '',
                    terkumpul: '0',
                    targetTanggal: '',
                    pemilik: 'Berdua',
                  });
                }}
              />
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-full h-9 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129]"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Setor (+ Nabung) */}
      {setorItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setSetorItem(null)}
        >
          <form
            ref={setorFormRef}
            onSubmit={handleSetor}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Setor Tabungan
                </h3>
                <p className="text-[11px] text-[#8A7E75]">{setorItem.nama}</p>
              </div>
              <button
                type="button"
                onClick={() => setSetorItem(null)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Nominal Setoran (Rp) <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  required
                  placeholder="Contoh: 500000"
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                  value={setorForm.nominal}
                  onChange={(e) =>
                    setSetorForm({ ...setorForm, nominal: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Dari Dompet <span className="text-[#B85C4F]">*</span>
                  </label>
                  <select
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={setorForm.dompetAsal}
                    onChange={(e) =>
                      setSetorForm({ ...setorForm, dompetAsal: e.target.value })
                    }
                  >
                    {dompetList.map((w) => (
                      <option key={w.kode} value={w.kode}>
                        {w.nama} ({w.kode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Ke Dompet Tabungan <span className="text-[#B85C4F]">*</span>
                  </label>
                  <select
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={setorForm.dompetTabungan}
                    onChange={(e) =>
                      setSetorForm({
                        ...setorForm,
                        dompetTabungan: e.target.value,
                      })
                    }
                  >
                    {dompetList.map((w) => (
                      <option key={w.kode} value={w.kode}>
                        {w.nama} ({w.kode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label="Geser untuk transfer & simpan"
                loadingLabel="Memproses..."
                doneLabel="Paid"
                loading={saving}
                tone="sage"
                onConfirm={handleSlideSetor}
                onAfterSuccess={() => {
                  setSetorItem(null);
                  setSetorForm((prev) => ({ ...prev, nominal: '' }));
                }}
              />
              <button
                type="button"
                onClick={() => setSetorItem(null)}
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
