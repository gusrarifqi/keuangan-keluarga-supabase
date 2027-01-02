import { useEffect, useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  Trash2,
  RefreshCw,
  Calendar,
  User,
  Check,
  CheckSquare,
} from 'lucide-react';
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

// Memformat timestamp ISO (mis. 2027-01-02T10:45:02.065681+00:00) menjadi format yang mudah dibaca
const formatWaktuHapus = (raw) => {
  if (!raw || raw === '-') return '-';
  const str = String(raw).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;

  const tanggal = parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const jam = parsed
    .toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace('.', ':');

  return `${tanggal}, ${jam}`;
};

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
  onDeletePermanentBatch,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionState, setActionState] = useState({ id: null, type: '' });
  const [error, setError] = useState('');
  const [filterSumber, setFilterSumber] = useState('Semua');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());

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
      setSelectMode(false);
      setSelectedIds(new Set());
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

  const visibleIds = useMemo(
    () => filteredItems.map((it) => getItemId(it)).filter(Boolean),
    [filteredItems],
  );

  const selectedVisibleCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)).length,
    [visibleIds, selectedIds],
  );

  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;

  if (!open) return null;

  function toggleSelectMode() {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  }

  function toggleSelectItem(id) {
    if (!id) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.add(id));
        return next;
      });
    }
  }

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

  // Menghapus beberapa item terpilih secara permanen sekaligus
  async function handleHapusPermanenTerpilih() {
    const targetItems = filteredItems
      .map((item) => ({
        ...item,
        id: getItemId(item),
        label: getItemLabel(item, getItemId(item)),
      }))
      .filter((it) => it.id && selectedIds.has(it.id));

    if (targetItems.length === 0) return;
    if (
      !confirm(
        `Hapus permanen ${targetItems.length} item terpilih?\nData yang dihapus permanen tidak bisa dikembalikan.`,
      )
    ) {
      return;
    }

    setActionState({ id: '__BATCH__', type: 'delete' });
    setError('');
    try {
      let res = null;
      if (onDeletePermanentBatch) {
        res = await onDeletePermanentBatch(targetItems);
      } else {
        for (const it of targetItems) {
          res = await apiPost('hapusPermanen', { id: it.id });
        }
      }

      const deletedSet = new Set(targetItems.map((it) => it.id));
      if (Array.isArray(res)) {
        setItems(res);
      } else if (Array.isArray(res?.riwayat)) {
        setItems(res.riwayat);
      } else {
        setItems((prev) => prev.filter((x) => !deletedSet.has(getItemId(x))));
      }
      setSelectedIds(new Set());
      setSelectMode(false);
    } catch (err) {
      alert('Gagal menghapus permanen: ' + (err?.message || err));
      await loadTrash();
    } finally {
      setActionState({ id: null, type: '' });
    }
  }

  const isAnyBusy = Boolean(actionState.id);
  const isBatchDeleting = actionState.id === '__BATCH__';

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

        {/* Chip Filter Sumber_Tab + Tombol Pilih */}
        {items.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 mb-2 border-b border-[#EDE6DF] shrink-0">
            <button
              type="button"
              onClick={() => {
                setFilterSumber('Semua');
                setSelectedIds(new Set());
              }}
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
                onClick={() => {
                  setFilterSumber(label);
                  setSelectedIds(new Set());
                }}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                  filterSumber === label
                    ? 'bg-[#8C6D56] text-white'
                    : 'bg-white border border-[#EDE6DF] text-[#3D3129]'
                }`}
              >
                {label} ({count})
              </button>
            ))}
            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectMode}
                disabled={isAnyBusy}
                className={`shrink-0 ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition disabled:opacity-50 ${
                  selectMode
                    ? 'bg-[#3D3129] text-white'
                    : 'bg-white border border-[#EDE6DF] text-[#3D3129]'
                }`}
              >
                <CheckSquare className="w-3 h-3" />
                {selectMode ? 'Batal' : 'Pilih'}
              </button>
            )}
          </div>
        )}

        {/* Toolbar Hapus Terpilih */}
        {selectMode && filteredItems.length > 0 && (
          <div className="mb-2.5 px-3 py-2 rounded-2xl bg-white border border-[#EDE6DF] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              disabled={isAnyBusy}
              className="text-[11px] font-semibold text-[#8C6D56] hover:underline disabled:opacity-50"
            >
              {allVisibleSelected ? 'Kosongkan' : 'Pilih Semua'}
            </button>
            <span className="text-[11px] font-medium text-[#8A7E75]">
              {selectedVisibleCount} dipilih
            </span>
            <button
              type="button"
              onClick={handleHapusPermanenTerpilih}
              disabled={selectedVisibleCount === 0 || isAnyBusy}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#B85C4F] text-white text-[11px] font-semibold active:scale-95 transition disabled:opacity-40"
            >
              <Trash2
                className={`w-3 h-3 ${isBatchDeleting ? 'animate-pulse' : ''}`}
              />
              {isBatchDeleting
                ? 'Menghapus...'
                : `Hapus (${selectedVisibleCount})`}
            </button>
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
              const rawId = getItemId(item);
              const id = rawId || idx;
              const isSelected = Boolean(rawId) && selectedIds.has(rawId);
              const isBusy = actionState.id === id;
              const isRestoring = isBusy && actionState.type === 'restore';
              const isDeleting = isBusy && actionState.type === 'delete';

              const labelSumber = formatSumberLabel(
                item.Sumber_Tab || item.sumber_tab || item.sumber,
              );
              const labelRingkas = getItemLabel(item, 'Data Terhapus');
              const waktuHapus = formatWaktuHapus(
                item.Waktu_Hapus ||
                  item.waktu_hapus ||
                  item.waktu ||
                  item.tanggal ||
                  item.timestamp ||
                  item.tglHapus ||
                  item.waktuHapus ||
                  '-',
              );
              const oleh =
                item.Dihapus_Oleh ||
                item.dihapus_oleh ||
                item.oleh ||
                item.dihapusOleh ||
                'WebApp';

              return (
                <div
                  key={id}
                  onClick={
                    selectMode && !isAnyBusy
                      ? () => toggleSelectItem(rawId)
                      : undefined
                  }
                  className={`rounded-2xl p-3.5 shadow-xs space-y-2.5 border transition ${
                    selectMode ? 'cursor-pointer active:scale-[0.99]' : ''
                  } ${
                    isSelected
                      ? 'bg-[#F3ECE5]/70 border-[#8C6D56]'
                      : 'bg-white border-[#EDE6DF]'
                  }`}
                >
                  {/* Sumber_Tab & Label_Ringkas */}
                  <div className="flex items-start gap-2.5">
                    {selectMode && (
                      <div
                        className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center border transition ${
                          isSelected
                            ? 'bg-[#8C6D56] border-[#8C6D56] text-white'
                            : 'bg-white border-[#C8AD96]'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                      </div>
                    )}
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F3ECE5] text-[#8C6D56]">
                        {labelSumber}
                      </span>
                      <div className="text-sm font-bold text-[#3D3129] leading-snug">
                        {labelRingkas}
                      </div>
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
                  {!selectMode && (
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
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
