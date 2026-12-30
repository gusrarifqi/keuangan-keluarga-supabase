import { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2, ArrowRightLeft } from 'lucide-react';
import SlideToSaveButton from './SlideToSaveButton';

const KATEGORI_KELUAR = [
  'Otomatis',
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

const KATEGORI_MASUK = ['Otomatis', 'Pemasukan', 'Gaji', 'Bonus', 'Lain-lain'];

/**
 * Modal form untuk menambah transaksi baru (Keluar/Masuk/Transfer),
 * mengedit transaksi, atau mengisi otomatis dari hasil scan struk.
 */
export default function AddTxModal({
  open,
  onClose,
  dompetList = [],
  actorOptions = ['Suami', 'Istri', 'Anak', 'Berdua'],
  initialData = null,
  onSubmit,
}) {
  const formRef = useRef(null);

  const [tipe, setTipe] = useState('KELUAR'); // KELUAR | MASUK | TRANSFER
  const [nominal, setNominal] = useState('');
  const [ket, setKet] = useState('');
  const [dompet, setDompet] = useState('');
  const [dompetTujuan, setDompetTujuan] = useState('');
  const [biayaAdmin, setBiayaAdmin] = useState('');
  const [aktor, setAktor] = useState('Suami');
  const [kategoriManual, setKategoriManual] = useState('Otomatis');
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);

  const isEditMode = Boolean(initialData && initialData.id);

  // Isi form otomatis saat modal dibuka (baik kosong, hasil Scan Struk, maupun mode Edit)
  useEffect(() => {
    if (!open) return;

    const defaultAsal = dompetList[0]?.kode || '';
    const defaultTujuan = dompetList[1]?.kode || dompetList[0]?.kode || '';

    if (initialData) {
      const isTf =
        String(initialData.id || '')
          .toUpperCase()
          .startsWith('TF-') || initialData.tipe === 'TRANSFER';
      setTipe(isTf ? 'TRANSFER' : initialData.tipe || 'KELUAR');
      setNominal(initialData.nominal ? String(initialData.nominal) : '');
      setKet(initialData.ket || '');
      setDompet((initialData.dompet || defaultAsal).toString().toLowerCase());
      setDompetTujuan(
        (initialData.dompetTujuan || defaultTujuan).toString().toLowerCase(),
      );
      setBiayaAdmin(
        initialData.biayaAdmin ? String(initialData.biayaAdmin) : '',
      );
      setAktor(initialData.aktor || 'Suami');
      setKategoriManual(
        initialData.kategori || initialData.kategoriManual || 'Otomatis',
      );
      setItems(
        Array.isArray(initialData.details)
          ? initialData.details.map((it) => ({
              nama: it.nama || '',
              harga: it.harga ? String(it.harga) : '',
            }))
          : Array.isArray(initialData.items)
            ? initialData.items.map((it) => ({
                nama: it.nama || '',
                harga: it.harga ? String(it.harga) : '',
              }))
            : [],
      );
    } else {
      setTipe('KELUAR');
      setNominal('');
      setKet('');
      setDompet(defaultAsal);
      setDompetTujuan(defaultTujuan);
      setBiayaAdmin('');
      setAktor(actorOptions[0] || 'Suami');
      setKategoriManual('Otomatis');
      setItems([]);
    }
  }, [open, initialData, dompetList, actorOptions]);

  if (!open) return null;

  // Menambahkan baris rincian item belanja baru
  const tambahItem = () => {
    setItems((prev) => [...prev, { nama: '', harga: '' }]);
  };

  // Memperbarui field (nama/harga) pada baris item belanja tertentu
  const ubahItem = (idx, field, val) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)),
    );
  };

  // Menghapus baris item belanja berdasarkan indeks
  const hapusItem = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Menjumlahkan harga seluruh item belanja ke kolom nominal utama
  const hitungTotalDariItem = () => {
    const sum = items.reduce((s, it) => s + (Number(it.harga) || 0), 0);
    if (sum > 0) setNominal(String(sum));
  };

  // Memvalidasi lalu mengirim payload transaksi ke handler `onSubmit`
  async function handleSubmit(e) {
    e?.preventDefault();
    const nomNum = Number(nominal);
    if (nomNum <= 0) {
      alert('Nominal harus lebih dari 0.');
      return false;
    }

    if (tipe === 'TRANSFER') {
      if (!dompet || !dompetTujuan || dompet === dompetTujuan) {
        alert('Dompet asal dan tujuan harus berbeda.');
        return false;
      }
    }

    setSaving(true);
    try {
      const cleanItems = items
        .filter((it) => it.nama.trim() && Number(it.harga) > 0)
        .map((it) => ({
          nama: it.nama.trim(),
          harga: Number(it.harga),
        }));

      await onSubmit({
        tipe,
        nominal: nomNum,
        ket: ket.trim(),
        dompet,
        dompetTujuan: tipe === 'TRANSFER' ? dompetTujuan : '',
        biayaAdmin: tipe === 'TRANSFER' ? Number(biayaAdmin) || 0 : 0,
        aktor,
        kategoriManual:
          tipe === 'TRANSFER' || kategoriManual === 'Otomatis'
            ? ''
            : kategoriManual,
        items: tipe === 'KELUAR' ? cleanItems : [],
      });
      return true;
    } catch (err) {
      alert('Gagal menyimpan transaksi: ' + err.message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  // Memvalidasi form native sebelum menjalankan submit dari tombol geser
  const handleSlideConfirm = async () => {
    const formEl = formRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSubmit();
  };

  const opsiKategori = tipe === 'MASUK' ? KATEGORI_MASUK : KATEGORI_KELUAR;
  const slideLabel = isEditMode
    ? 'Geser untuk simpan perubahan'
    : tipe === 'TRANSFER'
      ? 'Geser untuk catat transfer'
      : 'Geser untuk simpan transaksi';
  const slideDoneLabel = isEditMode
    ? 'Updated'
    : tipe === 'TRANSFER'
      ? 'Paid'
      : 'Success';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end justify-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-t-3xl p-5 space-y-3 border-t border-[#EDE6DF] max-h-[90vh] overflow-y-auto"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#3D3129]">
            {isEditMode ? 'Edit Transaksi' : 'Tambah Transaksi'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#FAF8F5]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Switch Tipe: KELUAR | MASUK | TRANSFER */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#EDE6DF]">
          {[
            { id: 'KELUAR', label: 'Keluar', color: 'bg-[#B85C4F] text-white' },
            { id: 'MASUK', label: 'Masuk', color: 'bg-[#4F7A5E] text-white' },
            {
              id: 'TRANSFER',
              label: 'Transfer',
              color: 'bg-[#8C6D56] text-white',
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setTipe(opt.id);
                setKategoriManual('Otomatis');
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                tipe === opt.id ? opt.color : 'text-[#8A7E75]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Nominal */}
        <div>
          <label className="text-[11px] text-[#8A7E75] block mb-1">
            Nominal (Rp)
          </label>
          <input
            type="number"
            inputMode="numeric"
            placeholder="Contoh: 50000"
            className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm font-bold bg-[#FAF8F5] outline-none"
            value={nominal}
            onChange={(e) => setNominal(e.target.value)}
            required
          />
        </div>

        {/* Aktor / Pemilik */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] text-[#8A7E75] block mb-1">
              Aktor
            </label>
            <select
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={aktor}
              onChange={(e) => setAktor(e.target.value)}
            >
              {actorOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {tipe !== 'TRANSFER' ? (
            <div>
              <label className="text-[11px] text-[#8A7E75] block mb-1">
                Kategori
              </label>
              <select
                className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
                value={kategoriManual}
                onChange={(e) => setKategoriManual(e.target.value)}
              >
                {opsiKategori.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="text-[11px] text-[#8A7E75] block mb-1">
                Biaya Admin (Rp)
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="0"
                className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
                value={biayaAdmin}
                onChange={(e) => setBiayaAdmin(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Dompet Asal & (jika Transfer) Dompet Tujuan */}
        {tipe === 'TRANSFER' ? (
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label className="text-[11px] text-[#8A7E75] block mb-1">
                Dari Dompet
              </label>
              <select
                className="w-full border border-[#EDE6DF] rounded-xl px-2.5 py-2.5 text-xs bg-[#FAF8F5] outline-none"
                value={dompet}
                onChange={(e) => setDompet(e.target.value)}
              >
                {dompetList.map((w) => (
                  <option key={w.kode} value={w.kode}>
                    {w.nama} ({w.kode})
                  </option>
                ))}
              </select>
            </div>
            <div className="pb-2.5 text-[#8C6D56]">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <label className="text-[11px] text-[#8A7E75] block mb-1">
                Ke Dompet
              </label>
              <select
                className="w-full border border-[#EDE6DF] rounded-xl px-2.5 py-2.5 text-xs bg-[#FAF8F5] outline-none"
                value={dompetTujuan}
                onChange={(e) => setDompetTujuan(e.target.value)}
              >
                {dompetList.map((w) => (
                  <option key={w.kode} value={w.kode}>
                    {w.nama} ({w.kode})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div>
            <label className="text-[11px] text-[#8A7E75] block mb-1">
              Dompet
            </label>
            <select
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={dompet}
              onChange={(e) => setDompet(e.target.value)}
            >
              {dompetList.map((w) => (
                <option key={w.kode} value={w.kode}>
                  {w.nama} ({w.kode})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Keterangan */}
        {tipe !== 'TRANSFER' && (
          <div>
            <label className="text-[11px] text-[#8A7E75] block mb-1">
              Keterangan
            </label>
            <input
              type="text"
              placeholder={
                tipe === 'MASUK'
                  ? 'Contoh: Gaji bulanan / Bonus'
                  : 'Contoh: Makan siang / Belanja Indomaret'
              }
              className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2.5 text-sm bg-[#FAF8F5] outline-none"
              value={ket}
              onChange={(e) => setKet(e.target.value)}
            />
          </div>
        )}

        {/* Rincian Item Belanja (Khusus Pengeluaran / Hasil Scan Struk) */}
        {tipe === 'KELUAR' && (
          <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#3D3129]">
                Rincian Item Belanja (Opsional)
              </span>
              <div className="flex items-center gap-1.5">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={hitungTotalDariItem}
                    className="text-[10px] font-semibold text-[#8C6D56] bg-[#F3ECE5] px-2 py-1 rounded-lg"
                  >
                    Hitung Total
                  </button>
                )}
                <button
                  type="button"
                  onClick={tambahItem}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-white bg-[#8C6D56] px-2 py-1 rounded-lg"
                >
                  <Plus className="w-3 h-3" /> Item
                </button>
              </div>
            </div>

            {items.map((it, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Nama barang"
                  className="flex-1 min-w-0 border border-[#EDE6DF] rounded-lg px-2.5 py-1.5 text-xs bg-white outline-none"
                  value={it.nama}
                  onChange={(e) => ubahItem(idx, 'nama', e.target.value)}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Harga"
                  className="w-24 border border-[#EDE6DF] rounded-lg px-2 py-1.5 text-xs bg-white outline-none"
                  value={it.harga}
                  onChange={(e) => ubahItem(idx, 'harga', e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => hapusItem(idx)}
                  className="p-1.5 rounded-lg text-[#B85C4F] hover:bg-[#B85C4F]/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <SlideToSaveButton
          label={slideLabel}
          loadingLabel="Menyimpan..."
          doneLabel={slideDoneLabel}
          loading={saving}
          onConfirm={handleSlideConfirm}
          onAfterSuccess={onClose}
        />
      </form>
    </div>
  );
}
