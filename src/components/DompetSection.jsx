import { useMemo, useState } from 'react';
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react';
import { apiPost } from '../api';

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

export default function DompetSection({
  dompetList = [],
  txList = [],
  onRefreshDashboard,
  onSelectTx,
}) {
  const [selectedDompet, setSelectedDompet] = useState(null);
  const [editingDompet, setEditingDompet] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyKode, setBusyKode] = useState('');

  const [addForm, setAddForm] = useState({
    kode: '',
    nama: '',
    saldoAwal: '0',
  });

  const [editForm, setEditForm] = useState({
    kodeLama: '',
    nama: '',
    saldoAwal: '0',
  });

  const txByDompet = useMemo(() => {
    if (!selectedDompet) return [];
    const target = String(selectedDompet.kode || '').toLowerCase();
    return txList.filter((t) => {
      const d1 = String(t.dompet || '').toLowerCase();
      const d2 = String(t.dompetTujuan || '').toLowerCase();
      return d1 === target || d2 === target;
    });
  }, [selectedDompet, txList]);

  const summaryDompet = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    txByDompet.forEach((t) => {
      const isTf = String(t.id || '')
        .toUpperCase()
        .startsWith('TF-');
      if (isTf) return;
      if (t.tipe === 'MASUK') masuk += Number(t.nominal) || 0;
      else if (t.tipe === 'KELUAR') keluar += Number(t.nominal) || 0;
    });
    return { masuk, keluar };
  }, [txByDompet]);

  function openEdit(w, e) {
    e?.stopPropagation();
    setEditingDompet(w);
    setEditForm({
      kodeLama: w.kode || '',
      nama: w.nama || '',
      saldoAwal: String(w.saldoAwal ?? 0),
    });
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!addForm.kode.trim() || !addForm.nama.trim()) {
      alert('Lengkapi kode dan nama dompet.');
      return;
    }
    setSaving(true);
    try {
      const dash = await apiPost('simpanDompet', {
        kode: addForm.kode.trim().toLowerCase(),
        nama: addForm.nama.trim(),
        saldoAwal: Number(addForm.saldoAwal) || 0,
      });
      onRefreshDashboard?.(dash);
      setShowAddModal(false);
      setAddForm({ kode: '', nama: '', saldoAwal: '0' });
    } catch (err) {
      alert('Gagal menambah dompet: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(e) {
    e.preventDefault();
    if (!editForm.nama.trim()) {
      alert('Nama dompet wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const dash = await apiPost('updateDompet', {
        kodeLama: editForm.kodeLama,
        nama: editForm.nama.trim(),
        saldoAwal: Number(editForm.saldoAwal) || 0,
      });
      onRefreshDashboard?.(dash);
      setEditingDompet(null);
    } catch (err) {
      alert('Gagal mengubah dompet: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(w, e) {
    e?.stopPropagation();
    if (
      !confirm(
        `Hapus dompet "${w.nama}" (${String(w.kode).toUpperCase()})? Riwayat transaksi tetap tersimpan.`,
      )
    ) {
      return;
    }
    setBusyKode(w.kode);
    try {
      const dash = await apiPost('hapusDompet', { kode: w.kode });
      onRefreshDashboard?.(dash);
      if (selectedDompet?.kode === w.kode) setSelectedDompet(null);
    } catch (err) {
      alert('Gagal menghapus dompet: ' + err.message);
    } finally {
      setBusyKode('');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#3D3129]">Daftar Dompet</h3>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1 bg-[#8C6D56] text-white px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah
        </button>
      </div>

      {dompetList.length === 0 ? (
        <div className="bg-white border border-[#EDE6DF] rounded-2xl p-5 text-center text-xs text-[#8A7E75]">
          Belum ada dompet terdaftar.
        </div>
      ) : (
        <div className="space-y-2">
          {dompetList.map((w) => (
            <div
              key={w.kode}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedDompet(w)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedDompet(w);
                }
              }}
              className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#FAF8F5] active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-[#8C6D56]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#3D3129] truncate">
                    {w.nama}
                  </div>
                  <div className="text-[11px] text-[#8A7E75] uppercase">
                    {w.kode}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="text-right mr-1">
                  <div className="text-sm font-bold text-[#3D3129]">
                    {rp(w.saldo)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => openEdit(w, e)}
                  className="p-1.5 rounded-lg bg-[#F3ECE5] text-[#8C6D56] active:scale-90 transition"
                  title="Edit Dompet"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busyKode === w.kode}
                  onClick={(e) => handleDelete(w, e)}
                  className="p-1.5 rounded-lg bg-[#B85C4F]/10 text-[#B85C4F] active:scale-90 transition disabled:opacity-60"
                  title="Hapus Dompet"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <ChevronRight className="w-4 h-4 text-[#8A7E75]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Riwayat Transaksi per Dompet */}
      {selectedDompet && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) =>
            e.target === e.currentTarget && setSelectedDompet(null)
          }
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 border-t sm:border border-[#EDE6DF] max-h-[86vh] flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  {selectedDompet.nama}
                </h3>
                <div className="text-xs text-[#8A7E75]">
                  Saldo saat ini:{' '}
                  <span className="font-bold text-[#3D3129]">
                    {rp(selectedDompet.saldo)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDompet(null)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-xl p-2.5">
                <div className="text-[10px] text-[#8A7E75]">Total Masuk</div>
                <div className="font-bold text-[#4F7A5E]">
                  +{rp(summaryDompet.masuk)}
                </div>
              </div>
              <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-xl p-2.5">
                <div className="text-[10px] text-[#8A7E75]">Total Keluar</div>
                <div className="font-bold text-[#B85C4F]">
                  -{rp(summaryDompet.keluar)}
                </div>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-[#F3ECE6] pr-1">
              {txByDompet.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8A7E75]">
                  Belum ada transaksi untuk dompet ini.
                </div>
              ) : (
                txByDompet.map((t, i) => {
                  const isTf = String(t.id || '')
                    .toUpperCase()
                    .startsWith('TF-');
                  const isMasuk = t.tipe === 'MASUK';
                  return (
                    <button
                      key={`${t.id}-${i}`}
                      type="button"
                      onClick={() => {
                        setSelectedDompet(null);
                        onSelectTx?.(t);
                      }}
                      className="w-full py-3 flex items-center justify-between gap-2 text-left hover:bg-[#FAF8F5] px-1 rounded-lg transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isTf
                              ? 'bg-[#8C6D56]/10 text-[#8C6D56]'
                              : isMasuk
                                ? 'bg-[#4F7A5E]/10 text-[#4F7A5E]'
                                : 'bg-[#B85C4F]/10 text-[#B85C4F]'
                          }`}
                        >
                          {isTf ? (
                            <ArrowLeftRight className="w-4 h-4" />
                          ) : isMasuk ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#3D3129] truncate">
                            {t.ket || t.kategori || 'Transaksi'}
                          </div>
                          <div className="text-[10px] text-[#8A7E75]">
                            {t.tglIso || t.tanggal || '-'} •{' '}
                            {t.aktor || 'Berdua'}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`text-xs font-bold shrink-0 ${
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
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Dompet */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) =>
            e.target === e.currentTarget && setShowAddModal(false)
          }
        >
          <form
            onSubmit={handleAdd}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border-t sm:border border-[#EDE6DF]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#3D3129]">
                Tambah Dompet
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              placeholder="Kode (misal: bca, jago, gopay)"
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={addForm.kode}
              onChange={(e) => setAddForm({ ...addForm, kode: e.target.value })}
            />
            <input
              type="text"
              placeholder="Nama Dompet (misal: Bank BCA)"
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={addForm.nama}
              onChange={(e) => setAddForm({ ...addForm, nama: e.target.value })}
            />
            <input
              type="number"
              inputMode="numeric"
              placeholder="Saldo Awal"
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={addForm.saldoAwal}
              onChange={(e) =>
                setAddForm({ ...addForm, saldoAwal: e.target.value })
              }
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[#8C6D56] text-white py-3 rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Dompet'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Edit Dompet */}
      {editingDompet && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) =>
            e.target === e.currentTarget && setEditingDompet(null)
          }
        >
          <form
            onSubmit={handleUpdate}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border-t sm:border border-[#EDE6DF]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#3D3129]">
                Edit Dompet ({String(editForm.kodeLama).toUpperCase()})
              </h3>
              <button
                type="button"
                onClick={() => setEditingDompet(null)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              placeholder="Nama Dompet"
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={editForm.nama}
              onChange={(e) =>
                setEditForm({ ...editForm, nama: e.target.value })
              }
            />
            <input
              type="number"
              inputMode="numeric"
              placeholder="Saldo Awal"
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={editForm.saldoAwal}
              onChange={(e) =>
                setEditForm({ ...editForm, saldoAwal: e.target.value })
              }
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[#8C6D56] text-white py-3 rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
