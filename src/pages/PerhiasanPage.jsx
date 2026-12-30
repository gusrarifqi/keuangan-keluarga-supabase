import { useRef, useState } from 'react';
import {
  ChevronLeft,
  Gem,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiPost } from '../api';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

const INITIAL_FORM = {
  id: '',
  jenis: 'Emas Antam',
  nama: '',
  qty: '',
  hargaBeli: '',
  tanggalBeli: new Date().toISOString().slice(0, 10),
  pemilik: 'Istri',
};

/**
 * Halaman aset perhiasan & emas: menampilkan daftar item, total nilai beli,
 * serta modal tambah, edit, dan hapus ke Riwayat Hapus.
 */
export default function PerhiasanPage({
  perhiasan,
  onBack,
  onRefreshDashboard,
  onSave,
  onUpdate,
  onDelete,
}) {
  const formRef = useRef(null);

  const list = perhiasan?.list || [];
  const totalNilai = Number(perhiasan?.totalNilai) || 0;

  const [openModal, setOpenModal] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const isEditing = Boolean(form.id);

  // Membuka modal tambah aset perhiasan/emas baru
  const openAddModal = () => {
    setForm({
      ...INITIAL_FORM,
      tanggalBeli: new Date().toISOString().slice(0, 10),
    });
    setOpenModal(true);
  };

  // Membuka modal edit dengan data item perhiasan yang dipilih
  const openEditModal = (item) => {
    setForm({
      id: item.id || '',
      jenis: item.jenis || 'Emas Antam',
      nama: item.nama || '',
      qty: item.qty || '1',
      hargaBeli: String(Number(item.hargaBeli) || ''),
      tanggalBeli: item.tanggalBeli || new Date().toISOString().slice(0, 10),
      pemilik: item.pemilik || 'Istri',
    });
    setOpenModal(true);
  };

  // Memvalidasi lalu menyimpan data perhiasan baru atau hasil edit
  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return false;

    const nama = form.nama.trim();
    const qty = form.qty.trim() || '1';
    const hargaBeli = Number(form.hargaBeli) || 0;

    if (!nama) {
      alert('Isi nama atau keterangan perhiasan.');
      return false;
    }
    if (hargaBeli <= 0) {
      alert('Isi harga beli lebih dari 0.');
      return false;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(isEditing ? { id: form.id } : {}),
        jenis: form.jenis,
        nama,
        qty,
        hargaBeli,
        tanggalBeli: form.tanggalBeli,
        pemilik: form.pemilik,
      };

      if (isEditing) {
        if (onUpdate) {
          await onUpdate(payload);
        } else {
          const dash = await apiPost('updatePerhiasan', payload);
          onRefreshDashboard?.(dash);
        }
      } else if (onSave) {
        await onSave(payload);
      } else {
        const dash = await apiPost('simpanPerhiasan', payload);
        onRefreshDashboard?.(dash);
      }
      return true;
    } catch (err) {
      alert(
        (isEditing
          ? 'Gagal memperbarui perhiasan: '
          : 'Gagal menyimpan perhiasan: ') + (err?.message || err),
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  // Menjalankan validasi native form sebelum submit via tombol geser
  const handleSlideConfirm = async () => {
    const formEl = formRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSubmit();
  };

  // Menghapus item perhiasan (dipindah ke Trash) setelah konfirmasi
  const handleDelete = async (item) => {
    if (!item?.id || deletingId) return;
    const ok = confirm(
      `Hapus "${item.nama}"?\nData akan dipindahkan ke Riwayat Hapus (Trash).`,
    );
    if (!ok) return;

    setDeletingId(item.id);
    try {
      if (onDelete) {
        await onDelete(item);
      } else {
        const dash = await apiPost('hapusPerhiasan', { id: item.id });
        onRefreshDashboard?.(dash);
      }
    } catch (err) {
      alert('Gagal menghapus perhiasan: ' + (err?.message || err));
    } finally {
      setDeletingId('');
    }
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
          <h2 className="text-sm font-bold text-[#3D3129]">Perhiasan & Emas</h2>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#8C6D56] text-white text-xs font-semibold active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah
        </button>
      </div>

      {/* Ringkasan */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 shadow-xs">
        <div className="text-xs text-[#8A7E75]">
          Total Nilai Perhiasan / Emas
        </div>
        <div className="text-2xl font-bold text-[#3D3129] mt-0.5 tabular-nums">
          {rp(totalNilai)}
        </div>
        <div className="text-[11px] text-[#8A7E75] mt-1">
          {list.length} item tercatat
        </div>
      </div>

      {/* Daftar */}
      <div className="space-y-2">
        {list.length === 0 ? (
          <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75]">
            Belum ada data perhiasan atau emas.
          </div>
        ) : (
          list.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 space-y-2.5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
                    <Gem className="w-4 h-4 text-[#8C6D56]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#3D3129] truncate">
                      {item.nama}
                    </div>
                    <div className="text-[11px] text-[#8A7E75]">
                      {item.jenis} • Qty: {item.qty} • {item.pemilik}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-[#3D3129] tabular-nums">
                    {rp(item.hargaBeli)}
                  </div>
                  <div className="text-[10px] text-[#8A7E75]">
                    {item.tanggalBeli || '-'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F3ECE6]">
                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => openEditModal(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-xs font-semibold text-[#3D3129] active:scale-95 transition disabled:opacity-50"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#8C6D56]" /> Edit
                </button>
                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-xs font-semibold text-[#B85C4F] active:scale-95 transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingId === item.id ? 'Menghapus...' : 'Hapus'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Tambah / Edit Perhiasan */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setOpenModal(false)}
        >
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  {isEditing
                    ? 'Edit Perhiasan / Emas'
                    : 'Tambah Perhiasan / Emas'}
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  {isEditing
                    ? 'Perbarui detail aset di sheet Perhiasan'
                    : 'Lengkapi detail pembelian agar mudah dilacak kembali'}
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
                  Jenis Aset <span className="text-[#B85C4F]">*</span>
                </label>
                <select
                  value={form.jenis}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, jenis: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                >
                  <option value="Emas Antam">Emas Antam</option>
                  <option value="Emas UBS">Emas UBS</option>
                  <option value="Perhiasan Emas">Perhiasan Emas</option>
                  <option value="Perak / Lainnya">Perak / Lainnya</option>
                </select>
                <p className="text-[10px] text-[#8A7E75] mt-1">
                  Pilih kategori logam mulia atau perhiasan.
                </p>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Nama / Keterangan Item{' '}
                  <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nama: e.target.value }))
                  }
                  placeholder="Contoh: Antam 5 gr / Kalung Rantai 24K"
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                />
                <p className="text-[10px] text-[#8A7E75] mt-1">
                  Tulis merek, kadar, atau model barangnya.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Berat / Jumlah (Qty)
                  </label>
                  <input
                    type="text"
                    value={form.qty}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, qty: e.target.value }))
                    }
                    placeholder="Contoh: 5 gr atau 1"
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  />
                  <p className="text-[10px] text-[#8A7E75] mt-1">
                    Default 1 jika dikosongkan.
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Harga Beli (Rp) <span className="text-[#B85C4F]">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.hargaBeli}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, hargaBeli: e.target.value }))
                    }
                    placeholder="Contoh: 7250000"
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129] tabular-nums"
                  />
                  <p className="text-[10px] text-[#8A7E75] mt-1">
                    Angka penuh tanpa titik/Rp.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Tanggal Beli
                  </label>
                  <input
                    type="date"
                    value={form.tanggalBeli}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, tanggalBeli: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Pemilik
                  </label>
                  <select
                    value={form.pemilik}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, pemilik: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-[#3D3129]"
                  >
                    <option value="Istri">Istri</option>
                    <option value="Suami">Suami</option>
                    <option value="Berdua">Berdua</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <SlideToSaveButton
                label={
                  isEditing
                    ? 'Geser untuk simpan perubahan'
                    : 'Geser untuk simpan perhiasan'
                }
                loadingLabel="Menyimpan..."
                doneLabel={isEditing ? 'Updated' : 'Success'}
                loading={submitting}
                onConfirm={handleSlideConfirm}
                onAfterSuccess={() => {
                  setOpenModal(false);
                  setForm(INITIAL_FORM);
                }}
              />
              <button
                type="button"
                onClick={() => setOpenModal(false)}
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
