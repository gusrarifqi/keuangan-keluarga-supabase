import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  ArrowRightLeft,
  FileText,
  Camera,
  PenLine,
  Upload,
  Image as ImageIcon,
  Loader2,
  Check,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { apiPost } from '../api';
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

const KATEGORI_MUTASI_KELUAR = KATEGORI_KELUAR.filter((k) => k !== 'Otomatis');
const KATEGORI_MUTASI_MASUK = KATEGORI_MASUK.filter((k) => k !== 'Otomatis');

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Membaca file (PDF atau gambar) sebagai base64 murni tanpa prefix data URL
const readFileAsBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error(`Gagal membaca isi file "${file.name}".`));
        return;
      }
      resolve({
        base64Data: base64,
        mimeType:
          file.type ||
          (file.name.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'image/jpeg'),
      });
    };
    reader.onerror = () =>
      reject(new Error(`Gagal membaca file "${file.name}" dari perangkat.`));
    reader.readAsDataURL(file);
  });

// Mengompresi gambar ke JPEG (maks. 1280px untuk mutasi / 1024px untuk struk)
const compressImageFile = (file, maxSize = 1280, quality = 0.8) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          if (width > maxSize || height > maxSize) {
            const ratio = Math.min(maxSize / width, maxSize / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser gagal memproses gambar.'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64Data = dataUrl.split(',')[1];
          if (!base64Data) {
            reject(new Error('Hasil kompresi gambar kosong.'));
            return;
          }
          resolve({ base64Data, mimeType: 'image/jpeg' });
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error('Gagal mengompresi file gambar.'),
          );
        }
      };
      img.onerror = () =>
        reject(
          new Error(
            'Format gambar tidak didukung browser ini. Gunakan JPG, PNG, atau PDF.',
          ),
        );
      img.src = ev.target.result;
    };
    reader.onerror = () =>
      reject(new Error('Gagal membaca file gambar dari perangkat.'));
    reader.readAsDataURL(file);
  });

/**
 * Modal Catat Transaksi 3 menu:
 * - Upload Mutasi (e-statement PDF atau gambar mutasi bank + deteksi duplikat)
 * - Scan foto (kamera / galeri struk belanja)
 * - Manual (form input Keluar / Masuk / Transfer & mode Edit)
 */
export default function AddTxModal({
  open,
  onClose,
  dompetList = [],
  txList = [],
  actorOptions = ['Suami', 'Istri', 'Anak', 'Berdua'],
  initialData = null,
  initialTab = 'mutasi',
  onSubmit,
  onSubmitBatch,
}) {
  const formRef = useRef(null);
  const mutasiInputRef = useRef(null);
  const strukCameraRef = useRef(null);
  const strukGalleryRef = useRef(null);

  const isEditMode = Boolean(initialData && initialData.id);
  const [activeTab, setActiveTab] = useState('mutasi'); // 'mutasi' | 'scan' | 'manual'

  // State form Manual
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

  // State Scan foto struk
  const [scanningStruk, setScanningStruk] = useState(false);
  const [scanStrukError, setScanStrukError] = useState('');

  // State Upload Mutasi (PDF / gambar)
  const [mutasiDompet, setMutasiDompet] = useState('');
  const [mutasiAktor, setMutasiAktor] = useState('Suami');
  const [scanningMutasi, setScanningMutasi] = useState(false);
  const [mutasiError, setMutasiError] = useState('');
  const [mutasiBankLabel, setMutasiBankLabel] = useState('');
  const [mutasiRows, setMutasiRows] = useState([]);
  const [savingBatch, setSavingBatch] = useState(false);

  // Kunci pencocokan duplikat (tgl + nominal + tipe + dompet) dari riwayat existing
  const existingTxKeys = useMemo(() => {
    const set = new Set();
    for (const t of Array.isArray(txList) ? txList : []) {
      const tgl = String(t.tglIso || t.tgl || '').slice(0, 10);
      const nom = Math.round(Number(t.nominal) || 0);
      const tp = String(t.tipe || '').toUpperCase();
      const dmp = String(t.dompet || '').trim().toLowerCase();
      if (tgl && nom > 0 && tp && dmp) {
        set.add(`${tgl}|${nom}|${tp}|${dmp}`);
      }
    }
    return set;
  }, [txList]);

  // Isi form & tab aktif saat modal dibuka
  useEffect(() => {
    if (!open) return;

    const defaultAsal = String(dompetList[0]?.kode || '').toLowerCase();
    const defaultTujuan = String(
      dompetList[1]?.kode || dompetList[0]?.kode || '',
    ).toLowerCase();
    const defaultAktor = actorOptions[0] || 'Suami';

    setScanStrukError('');
    setMutasiError('');
    setMutasiBankLabel('');
    setMutasiRows([]);
    setMutasiDompet(defaultAsal);
    setMutasiAktor(defaultAktor);

    if (initialData) {
      setActiveTab('manual');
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
      setAktor(initialData.aktor || defaultAktor);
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
      setActiveTab(initialTab || 'mutasi');
      setTipe('KELUAR');
      setNominal('');
      setKet('');
      setDompet(defaultAsal);
      setDompetTujuan(defaultTujuan);
      setBiayaAdmin('');
      setAktor(defaultAktor);
      setKategoriManual('Otomatis');
      setItems([]);
    }
  }, [open, initialData, initialTab, dompetList, actorOptions]);

  // Perbarui status duplikat ketika user mengganti Dompet Sumber mutasi
  useEffect(() => {
    if (mutasiRows.length === 0) return;
    const targetDompet = String(mutasiDompet || '').trim().toLowerCase();
    setMutasiRows((prev) =>
      prev.map((row) => {
        const key = `${row.tgl}|${Math.round(Number(row.nominal) || 0)}|${row.tipe}|${targetDompet}`;
        return {
          ...row,
          isDuplicate: existingTxKeys.has(key),
        };
      }),
    );
  }, [mutasiDompet, existingTxKeys]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  // --- Handler Upload Mutasi (PDF / Gambar) ---
  const handleMutasiFilesSelected = async (e) => {
    const picked = Array.from(e.target.files || []).slice(0, 5);
    e.target.value = '';
    if (picked.length === 0) return;

    setScanningMutasi(true);
    setMutasiError('');
    setMutasiBankLabel('');
    setMutasiRows([]);

    try {
      const filesPayload = [];
      for (const file of picked) {
        const isPdf =
          file.type === 'application/pdf' ||
          file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          if (file.size > 10 * 1024 * 1024) {
            throw new Error(`Ukuran PDF "${file.name}" melebihi 10 MB.`);
          }
          filesPayload.push(await readFileAsBase64(file));
        } else {
          filesPayload.push(await compressImageFile(file, 1400, 0.82));
        }
      }

      const res = await apiPost('scanMutasi', { files: filesPayload });
      const rawList = Array.isArray(res?.transaksi) ? res.transaksi : [];
      if (rawList.length === 0) {
        setMutasiError(
          'Tidak ada baris transaksi yang terbaca. Pastikan PDF/screenshot jelas dan berisi daftar mutasi.',
        );
        return;
      }

      // Cocokkan bank terdeteksi ke daftar dompet pengguna bila memungkinkan
      let chosenDompet = String(mutasiDompet || dompetList[0]?.kode || '').toLowerCase();
      const detected = String(res?.bankTerdeteksi || '').trim();
      if (detected) {
        setMutasiBankLabel(detected);
        const match = dompetList.find((w) => {
          const hay = `${w.kode || ''} ${w.nama || ''}`.toLowerCase();
          return hay.includes(detected.toLowerCase());
        });
        if (match?.kode) {
          chosenDompet = String(match.kode).toLowerCase();
          setMutasiDompet(chosenDompet);
        }
      }

      const mapped = rawList.map((row, idx) => {
        const tgl = String(row.tgl || '').slice(0, 10);
        const nominalNum = Math.round(Number(row.nominal) || 0);
        const tipeVal = row.tipe === 'MASUK' ? 'MASUK' : 'KELUAR';
        const key = `${tgl}|${nominalNum}|${tipeVal}|${chosenDompet}`;
        const isDuplicate = existingTxKeys.has(key);
        return {
          uid: `mut-${Date.now()}-${idx}`,
          checked: !isDuplicate,
          isDuplicate,
          tgl,
          tipe: tipeVal,
          nominal: nominalNum,
          ket: row.ket || 'Transaksi Mutasi',
          kategori:
            row.kategori ||
            (tipeVal === 'MASUK' ? 'Pemasukan' : 'Lain-lain'),
        };
      });

      setMutasiRows(mapped);
    } catch (err) {
      setMutasiError(err?.message || 'Gagal membaca file mutasi bank.');
    } finally {
      setScanningMutasi(false);
    }
  };

  const updateMutasiRow = (uid, patch) => {
    setMutasiRows((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, ...patch } : row)),
    );
  };

  const selectedMutasiRows = mutasiRows.filter((r) => r.checked);
  const allChecked =
    mutasiRows.length > 0 && selectedMutasiRows.length === mutasiRows.length;

  const toggleAllMutasi = () => {
    const next = !allChecked;
    setMutasiRows((prev) => prev.map((r) => ({ ...r, checked: next })));
  };

  const handleSaveBatchMutasi = async () => {
    if (selectedMutasiRows.length === 0) {
      setMutasiError('Pilih minimal 1 transaksi untuk disimpan.');
      return;
    }
    const targetDompet = mutasiDompet || String(dompetList[0]?.kode || '').toLowerCase();
    if (!targetDompet) {
      setMutasiError('Pilih dompet sumber terlebih dahulu.');
      return;
    }

    setSavingBatch(true);
    setMutasiError('');
    try {
      const payloads = selectedMutasiRows.map((row) => ({
        tipe: row.tipe,
        nominal: Math.round(Number(row.nominal) || 0),
        ket: String(row.ket || '').trim() || 'Transaksi Mutasi',
        dompet: targetDompet,
        dompetTujuan: '',
        biayaAdmin: 0,
        aktor: mutasiAktor || actorOptions[0] || 'Suami',
        kategoriManual: row.kategori || '',
        tgl: row.tgl,
        items: [],
      }));

      if (onSubmitBatch) {
        await onSubmitBatch(payloads);
      } else {
        for (const p of payloads) {
          await onSubmit(p);
        }
      }
      onClose();
    } catch (err) {
      setMutasiError(err?.message || 'Gagal menyimpan transaksi mutasi.');
    } finally {
      setSavingBatch(false);
    }
  };

  // --- Handler Scan Foto Struk ---
  const handleStrukFilesSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanningStruk(true);
    setScanStrukError('');
    try {
      const { base64Data, mimeType } = await compressImageFile(file, 1024, 0.78);
      const res = await apiPost('scanStruk', {
        base64Data,
        mimeType,
      });

      setTipe('KELUAR');
      setNominal(
        res?.total || res?.nominal ? String(res.total || res.nominal) : '',
      );
      setKet(res?.toko || res?.ket || 'Belanja Struk');
      setKategoriManual(res?.kategori || 'Otomatis');
      setItems(
        Array.isArray(res?.items)
          ? res.items.map((it) => ({
              nama: it.nama || '',
              harga: it.harga ? String(it.harga) : '',
            }))
          : [],
      );
      setActiveTab('manual');
    } catch (err) {
      setScanStrukError(err?.message || 'Gagal membaca foto struk.');
    } finally {
      setScanningStruk(false);
    }
  };

  // --- Handler Form Manual ---
  const tambahItem = () => {
    setItems((prev) => [...prev, { nama: '', harga: '' }]);
  };

  const ubahItem = (idx, field, val) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)),
    );
  };

  const hapusItem = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const hitungTotalDariItem = () => {
    const sum = items.reduce((s, it) => s + (Number(it.harga) || 0), 0);
    if (sum > 0) setNominal(String(sum));
  };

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

  const selectedTotal = selectedMutasiRows.reduce(
    (sum, r) => sum + (Number(r.nominal) || 0),
    0,
  );

  return (
    <div
      className="backdrop-fade fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end justify-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-up w-full max-w-md bg-white rounded-t-3xl p-5 pt-3 space-y-3.5 border-t border-[#EDE6DF] shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Handle bar */}
        <div className="w-10 h-1 rounded-full bg-[#E5DAD0] mx-auto" />

        {/* Header Modal */}
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#2E241E]">
            {isEditMode ? 'Edit Transaksi' : 'Catat Transaksi'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-[#735844]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher 3 Menu (Hanya untuk transaksi baru) */}
        {!isEditMode && (
          <div className="grid grid-cols-3 gap-1 bg-[#F3ECE5] p-1 rounded-2xl border border-[#EDE6DF]/60">
            {[
              { id: 'mutasi', label: 'Upload Mutasi', Icon: FileText },
              { id: 'scan', label: 'Scan foto', Icon: Camera },
              { id: 'manual', label: 'Manual', Icon: PenLine },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-xl text-[11px] font-bold transition ${
                    active
                      ? 'bg-white text-[#2E241E] shadow-xs'
                      : 'text-[#8A7E75] hover:text-[#5C4636]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB 1: UPLOAD MUTASI (PDF / GAMBAR) */}
        {!isEditMode && activeTab === 'mutasi' && (
          <div className="space-y-3">
            {/* Dompet Sumber & Aktor */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-[#8A7E75] block mb-1">
                  Dompet Sumber
                </label>
                <select
                  value={mutasiDompet}
                  onChange={(e) => setMutasiDompet(e.target.value)}
                  className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2 text-xs font-semibold text-[#2E241E] bg-[#FAF8F5] outline-none"
                >
                  {dompetList.map((w) => (
                    <option key={w.kode} value={String(w.kode).toLowerCase()}>
                      {w.nama || w.kode}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#8A7E75] block mb-1">
                  Aktor
                </label>
                <select
                  value={mutasiAktor}
                  onChange={(e) => setMutasiAktor(e.target.value)}
                  className="w-full border border-[#EDE6DF] rounded-xl px-3 py-2 text-xs font-semibold text-[#2E241E] bg-[#FAF8F5] outline-none"
                >
                  {actorOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <input
              ref={mutasiInputRef}
              type="file"
              accept="application/pdf,image/*"
              multiple
              className="hidden"
              onChange={handleMutasiFilesSelected}
            />

            {mutasiError && (
              <div className="rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-xs text-[#B85C4F] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mutasiError}</span>
              </div>
            )}

            {mutasiRows.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#E5DAD0] bg-[#FAF8F5] p-6 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-[#F3ECE5] border border-[#EDE6DF] mx-auto flex items-center justify-center text-[#735844]">
                  {scanningMutasi ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <FileText className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-[#2E241E]">
                    {scanningMutasi
                      ? 'Membaca mutasi bank...'
                      : 'Unggah mutasi PDF atau gambar'}
                  </div>
                  <p className="text-[11px] text-[#8A7E75] leading-relaxed max-w-[260px] mx-auto">
                    {scanningMutasi
                      ? 'AI sedang mengekstrak daftar transaksi dari file kamu.'
                      : 'Mendukung e-statement PDF, JPG, atau PNG (maks. 5 file). Otomatis dibaca AI.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scanningMutasi}
                  onClick={() => mutasiInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#6E5340] hover:bg-[#5B4333] text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  Pilih File PDF / Gambar
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Baris kontrol hasil scan */}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-[#2E241E] truncate">
                      {mutasiRows.length} transaksi
                      {mutasiBankLabel ? ` (${mutasiBankLabel})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleAllMutasi}
                      className="text-[11px] font-semibold text-[#735844]"
                    >
                      {allChecked ? 'Kosongkan' : 'Pilih Semua'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMutasiRows([]);
                        setMutasiBankLabel('');
                        setMutasiError('');
                      }}
                      className="p-1.5 rounded-lg bg-[#FAF8F5] border border-[#EDE6DF] text-[#735844]"
                      title="Upload ulang"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Daftar transaksi hasil ekstraksi */}
                <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-0.5">
                  {mutasiRows.map((row) => (
                    <div
                      key={row.uid}
                      className={`rounded-2xl border p-3 space-y-2 transition ${
                        row.checked
                          ? 'bg-[#FAF8F5] border-[#D8CABD]'
                          : 'bg-white border-[#EDE6DF] opacity-70'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateMutasiRow(row.uid, { checked: !row.checked })
                          }
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                            row.checked
                              ? 'bg-[#6E5340] border-[#6E5340] text-white'
                              : 'bg-white border-[#D8CABD]'
                          }`}
                        >
                          {row.checked && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-[#8A7E75] font-medium">
                              {row.tgl}
                              {row.isDuplicate && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[9px]">
                                  Mungkin duplikat
                                </span>
                              )}
                            </span>
                            <span
                              className={`text-xs font-extrabold tabular-nums shrink-0 ${
                                row.tipe === 'MASUK'
                                  ? 'text-[#4F7A5E]'
                                  : 'text-[#B85C4F]'
                              }`}
                            >
                              {row.tipe === 'MASUK' ? '+' : '-'}
                              {rp(row.nominal)}
                            </span>
                          </div>

                          <input
                            type="text"
                            value={row.ket}
                            onChange={(e) =>
                              updateMutasiRow(row.uid, { ket: e.target.value })
                            }
                            className="w-full bg-white border border-[#EDE6DF] rounded-lg px-2 py-1 text-xs font-semibold text-[#2E241E] outline-none"
                          />

                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={row.tipe}
                              onChange={(e) => {
                                const nextTipe = e.target.value;
                                updateMutasiRow(row.uid, {
                                  tipe: nextTipe,
                                  kategori:
                                    nextTipe === 'MASUK'
                                      ? 'Pemasukan'
                                      : 'Lain-lain',
                                });
                              }}
                              className="bg-white border border-[#EDE6DF] rounded-lg px-2 py-1 text-[11px] font-semibold text-[#3D3129] outline-none"
                            >
                              <option value="KELUAR">Keluar</option>
                              <option value="MASUK">Masuk</option>
                            </select>

                            <select
                              value={row.kategori}
                              onChange={(e) =>
                                updateMutasiRow(row.uid, {
                                  kategori: e.target.value,
                                })
                              }
                              className="bg-white border border-[#EDE6DF] rounded-lg px-2 py-1 text-[11px] font-medium text-[#3D3129] outline-none"
                            >
                              {(row.tipe === 'MASUK'
                                ? KATEGORI_MUTASI_MASUK
                                : KATEGORI_MUTASI_KELUAR
                              ).map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingBatch || selectedMutasiRows.length === 0}
                  onClick={handleSaveBatchMutasi}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#5C4636] to-[#735844] text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-50"
                >
                  {savingBatch ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    `Simpan ${selectedMutasiRows.length} Transaksi (${rp(selectedTotal)})`
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCAN FOTO STRUK */}
        {!isEditMode && activeTab === 'scan' && (
          <div className="space-y-3">
            <input
              ref={strukCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleStrukFilesSelected}
            />
            <input
              ref={strukGalleryRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleStrukFilesSelected}
            />

            {scanStrukError && (
              <div className="rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-xs text-[#B85C4F] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{scanStrukError}</span>
              </div>
            )}

            <div className="rounded-2xl border-2 border-dashed border-[#E5DAD0] bg-[#FAF8F5] p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#F3ECE5] border border-[#EDE6DF] mx-auto flex items-center justify-center text-[#735844]">
                {scanningStruk ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Camera className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-[#2E241E]">
                  {scanningStruk
                    ? 'Membaca foto struk...'
                    : 'Unggah foto struk belanja'}
                </div>
                <p className="text-[11px] text-[#8A7E75] leading-relaxed max-w-[260px] mx-auto">
                  {scanningStruk
                    ? 'AI sedang mengekstrak toko, nominal, dan rincian barang.'
                    : 'Otomatis terbaca AI. Selalu periksa hasil scan sebelum disimpan.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={scanningStruk}
                  onClick={() => strukCameraRef.current?.click()}
                  className="py-2.5 px-3 rounded-xl bg-white border border-[#EDE6DF] text-[#3D3129] text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition disabled:opacity-50"
                >
                  <Camera className="w-4 h-4 text-[#735844]" />
                  Ambil Foto
                </button>
                <button
                  type="button"
                  disabled={scanningStruk}
                  onClick={() => strukGalleryRef.current?.click()}
                  className="py-2.5 px-3 rounded-xl bg-[#6E5340] hover:bg-[#5B4333] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition disabled:opacity-50"
                >
                  <ImageIcon className="w-4 h-4" />
                  Pilih 1–5 Foto
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MANUAL (juga dipakai untuk mode Edit Transaksi) */}
        {(isEditMode || activeTab === 'manual') && (
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
            {/* Switch Tipe: KELUAR | MASUK | TRANSFER */}
            <div className="grid grid-cols-3 gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#EDE6DF]">
              {[
                {
                  id: 'KELUAR',
                  label: 'Keluar',
                  color: 'bg-[#B85C4F] text-white',
                },
                {
                  id: 'MASUK',
                  label: 'Masuk',
                  color: 'bg-[#4F7A5E] text-white',
                },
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

            {/* Aktor / Kategori */}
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

            {/* Rincian Item Belanja */}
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
        )}
      </div>
    </div>
  );
}
