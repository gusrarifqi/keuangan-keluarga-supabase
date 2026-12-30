import { useEffect, useMemo, useState } from 'react';
import { X, RotateCcw, Trash2, RefreshCw, Calendar, User } from 'lucide-react';
import { apiGet, apiPost } from '../api';

// Label ringkas untuk chip filter (diambil dari Sumber_Tab)
const formatSumberLabel = (raw) => {
  const s = String(raw || 'Lainnya').toLowerCase();
  if (s.includes('transaksi') || s.includes('kas')) return 'Transaksi';
  if (s.includes('saham')) return 'Saham';
  if (s.includes('perhiasan') || s.includes('emas')) return 'Perhiasan';
  if (s.includes('cicilan')) return 'Cicilan';
  if (s.includes('tagihan')) return 'Tagihan';
  if (s.includes('tabungan')) return 'Tabungan';
  if (s.includes('budget')) return 'Budget';
  return raw || 'Lainnya';
};

// Mengambil ID unik item trash dari berbagai kemungkinan nama properti backend
const getItemId = (item) =>
  item?.ID_Hapus || item?.id_hapus || item?.id || item?.idTrash || '';

// Mengambil label ringkas item trash untuk ditampilkan dan pesan konfirmasi
const getItemLabel = (item, fallback = 'Data Terhapus') =>
  item?.Label_Ringkas ||
  item?.label_ringkas ||
  item?.label ||
  item?.ket ||
  fallback;

/**
 * Modal Riwayat Hapus (Trash) untuk memfilter, memulihkan, atau menghapus
 * permanen data yang sebelumnya dihapus (soft delete).
 */
export default function TrashModal({
  open,
  onClose,
  onRefreshDashboard,
  onRestore,
  onDeletePermanent,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionState, setActionState] = useState({ id: null, type: '' });
  const [error, setError] = useState('');
  const [filterSumber, setFilterSumber] = useState('Semua');

  // Memuat daftar item terhapus dari server
  async function loadTrash() {
    setLoading(true);
    setError('');
    try {
      const data = await apiGet('riwayatHapus');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Gagal memuat riwayat hapus');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      setFilterSumber('Semua');
      loadTrash();
    }
  }, [open]);

  // Hitung ringkasan jumlah per Sumber_Tab
  const ringkasanLabel = useMemo(() => {
    const map = {};
    items.forEach((item) => {
      const label = formatSumberLabel(
        item.Sumber_Tab || item.sumber_tab || item.sumber,
      );
      map[label] = (map[label] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterSumber === 'Semua') return items;
    return items.filter(
      (item) =>
        formatSumberLabel(item.Sumber_Tab || item.sumber_tab || item.sumber) ===
        filterSumber,
    );
  }, [items, filterSumber]);

  if (!open) return null;

  // Memulihkan data terpilih dari Trash ke tabel asalnya
  async function handleRestore(item) {
    const id = getItemId(item);
    const label = getItemLabel(item, id);
    if (!id) return alert('ID data tidak ditemukan.');
    if (!confirm(`Pulihkan "${label}"?`)) return;

    setActionState({ id, type: 'restore' });
    setError('');
    try {
      let res;
      if (onRestore) {
        res = await onRestore({ ...item, id, label });
      } else {
        res = await apiPost('restoreData', { id });
        if (onRefreshDashboard) {
          if (res?.dashboard) onRefreshDashboard(res.dashboard);
          else await onRefreshDashboard();
        }
      }

      if (Array.isArray(res?.riwayat)) {
        setItems(res.riwayat);
      } else {
        setItems((prev) => prev.filter((x) => getItemId(x) !== id));
      }
    } catch (err) {
      alert('Gagal memulihkan data: ' + (err?.message || err));
    } finally {
      setActionState({ id: null, type: '' });
    }
  }

  // Menghapus item secara permanen dari Riwayat Hapus setelah konfirmasi
  async function handleHapusPermanen(item) {
    const id = getItemId(item);
    const label = getItemLabel(item, id);
    if (!id) return alert('ID data tidak ditemukan.');
    if (
      !confirm(
        `Hapus permanen "${label}"?\nData yang dihapus permanen tidak bisa dikembalikan.`,
      )
    )
      return;

    setActionState({ id, type: 'delete' });
    setError('');
    try {
      let res;
      if (onDeletePermanent) {
        res = await onDeletePermanent({ ...item, id, label });
      } else {
        res = await apiPost('hapusPermanen', { id });
      }

      if (Array.isArray(res)) {
        setItems(res);
      } else if (Array.isArray(res?.riwayat)) {
        setItems(res.riwayat);
      } else {
        setItems((prev) => prev.filter((x) => getItemId(x) !== id));
      }
    } catch (err) {
      alert('Gagal menghapus permanen: ' + (err?.message || err));
    } finally {
      setActionState({ id: null, type: '' });
    }
  }

  const isAnyBusy = Boolean(actionState.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end justify-center"
      onClick={(e) => e.target === e.currentTarget && !isAnyBusy && onClose()}
    >
      <div className="w-full max-w-md bg-[#FAF8F5] rounded-t-3xl p-5 border-t border-[#EDE6DF] max-h-[85vh] flex flex-col">
        {/* Header Modal */}
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-[#3D3129]">
              Riwayat Hapus (Trash)
            </h3>
            <p className="text-[11px] text-[#8A7E75]">
              {items.length > 0
                ? `${items.length} data tersimpan di Trash`
                : 'Pulihkan data yang terhapus atau hapus permanen'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadTrash}
              disabled={loading || isAnyBusy}
              className="p-2 rounded-xl bg-white border border-[#EDE6DF] text-[#8C6D56] active:scale-90 transition disabled:opacity-50"
              title="Muat ulang"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isAnyBusy}
              className="p-2 rounded-xl bg-white border border-[#EDE6DF] text-[#3D3129] active:scale-90 transition disabled:opacity-50"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chip Filter Sumber_Tab */}
        {items.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 mb-2 border-b border-[#EDE6DF] shrink-0">
            <button
              type="button"
              onClick={() => setFilterSumber('Semua')}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                filterSumber === 'Semua'
                  ? 'bg-[#8C6D56] text-white'
                  : 'bg-white border border-[#EDE6DF] text-[#8A7E75]'
              }`}
            >
              Semua ({items.length})
            </button>
            {ringkasanLabel.map(([label, count]) => (
              <button
                key={label}
                type="button"
                onClick={() => setFilterSumber(label)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                  filterSumber === label
                    ? 'bg-[#8C6D56] text-white'
                    : 'bg-white border border-[#EDE6DF] text-[#3D3129]'
                }`}
              >
                {label} ({count})
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mb-3 p-3 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/30 text-xs text-[#B85C4F] shrink-0">
            {error}
          </div>
        )}

        {/* Daftar Item Terhapus */}
        <div className="overflow-y-auto space-y-2.5 pr-0.5 flex-1">
          {loading ? (
            <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center text-xs text-[#8A7E75]">
              Memuat riwayat hapus...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center space-y-1.5">
              <Trash2 className="w-7 h-7 text-[#C8AD96] mx-auto" />
              <div className="text-xs text-[#8A7E75]">
                {items.length === 0
                  ? 'Trash kosong. Tidak ada data yang terhapus.'
                  : `Tidak ada data "${filterSumber}" yang terhapus.`}
              </div>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const id = getItemId(item) || idx;
              const isBusy = actionState.id === id;
              const isRestoring = isBusy && actionState.type === 'restore';
              const isDeleting = isBusy && actionState.type === 'delete';

              const labelSumber = formatSumberLabel(
                item.Sumber_Tab || item.sumber_tab || item.sumber,
              );
              const labelRingkas = getItemLabel(item, 'Data Terhapus');
              const waktuHapus =
                item.Waktu_Hapus ||
                item.waktu_hapus ||
                item.waktu ||
                item.tanggal ||
                item.timestamp ||
                item.tglHapus ||
                item.waktuHapus ||
                '-';
              const oleh =
                item.Dihapus_Oleh ||
                item.dihapus_oleh ||
                item.oleh ||
                item.dihapusOleh ||
                'WebApp';

              return (
                <div
                  key={id}
                  className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 shadow-xs space-y-2.5"
                >
                  {/* Sumber_Tab & Label_Ringkas */}
                  <div className="space-y-1.5">
                    <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F3ECE5] text-[#8C6D56]">
                      {labelSumber}
                    </span>
                    <div className="text-sm font-bold text-[#3D3129] leading-snug">
                      {labelRingkas}
                    </div>
                  </div>

                  {/* Waktu_Hapus & Dihapus_Oleh */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8A7E75]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#8C6D56]" />
                      <strong className="text-[#3D3129]">{waktuHapus}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3 text-[#8C6D56]" />
                      <strong className="text-[#3D3129]">{oleh}</strong>
                    </span>
                  </div>

                  {/* Tombol Pulihkan & Hapus Permanen */}
                  <div className="flex items-center gap-2 pt-2 border-t border-[#F3ECE6]">
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => handleRestore(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#4F7A5E] text-white py-2 rounded-xl text-xs font-semibold active:scale-95 transition disabled:opacity-50"
                    >
                      <RotateCcw
                        className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`}
                      />
                      {isRestoring ? 'Memulihkan...' : 'Pulihkan'}
                    </button>
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => handleHapusPermanen(item)}
                      className="inline-flex items-center justify-center gap-1.5 bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-[#B85C4F] px-3 py-2 rounded-xl text-xs font-semibold active:scale-95 transition disabled:opacity-50"
                      title="Hapus Permanen"
                    >
                      <Trash2
                        className={`w-3.5 h-3.5 ${isDeleting ? 'animate-pulse' : ''}`}
                      />
                      {isDeleting ? 'Menghapus...' : 'Hapus'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
