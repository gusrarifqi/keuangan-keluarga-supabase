import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Trash2,
  Plus,
  X,
  Receipt,
} from 'lucide-react';
import { apiPost } from '../api';
import SlideToSaveButton from '../components/SlideToSaveButton';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mengubah format YYYY-MM menjadi label singkat seperti "Des 2026"
const formatBulanLabel = (ym) => {
  if (!ym || !ym.includes('-')) return ym || '';
  const bulan = [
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
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${bulan[m - 1]} ${y}`;
};

// Menormalkan berbagai format tanggal/periode menjadi string "YYYY-MM"
const toYm = (val) => {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}`;
  }
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
  if (isoMatch) {
    return `${isoMatch[1]}-${String(Number(isoMatch[2])).padStart(2, '0')}`;
  }
  // Fallback kalau Sheet mengembalikan format "12/2026" atau "2026-12"
  const myMatch = s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (myMatch) {
    return `${myMatch[2]}-${String(Number(myMatch[1])).padStart(2, '0')}`;
  }
  return '';
};

// Mengecek apakah sebuah tagihan rutin sudah lunas pada bulan `targetBulan`
const isLunasBulan = (item, targetBulan) => {
  if (!item || !targetBulan) return false;
  const targetYm = toYm(targetBulan);
  if (!targetYm) return false;

  // 1. Jika backend mengirim daftar array bulan yang sudah dibayar
  const listBulan =
    item.bulanTerbayarList ?? item.riwayatBulan ?? item.riwayat ?? null;
  if (Array.isArray(listBulan)) {
    return listBulan.some((v) => toYm(v) === targetYm);
  }

  // 2. Untuk kolom tunggal BulanTerakhirBayar, cocokkan PERSIS (===)
  const terakhir = toYm(
    item.bulanTerakhirBayar ??
      item.BulanTerakhirBayar ??
      item.bulan_terakhir_bayar ??
      item.terakhirBayar ??
      item.lastPaid ??
      '',
  );

  return terakhir === targetYm;
};

/**
 * Halaman pengelolaan tagihan rutin bulanan dengan navigasi antar bulan,
 * indikator lunas/belum, tombol bayar otomatis, dan modal tambah tagihan.
 */
export default function TagihanPage({
  tagihan = [],
  setTagihan,
  dompetList = [],
  onBack,
  onRefreshDashboard,
}) {
  const formRef = useRef(null);

  const [tgBulan, setTgBulan] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [tgAnim, setTgAnim] = useState('');
  const [loadingId, setLoadingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    nama: '',
    nominal: '',
    jatuhTempo: '20',
    dompet: dompetList[0]?.kode || '',
    pemilik: 'Berdua',
    kategori: 'Tagihan & Rutin',
  });

  // Menggeser periode bulan yang ditampilkan maju atau mundur
  const geserBulan = (delta) => {
    const [y, m] = tgBulan.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setTgBulan(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    );
    setTgAnim(
      delta > 0 ? 'translate-x-3 opacity-0' : '-translate-x-3 opacity-0',
    );
    setTimeout(() => setTgAnim('translate-x-0 opacity-100'), 30);
  };

  const totalBulan = tagihan.reduce((s, i) => s + (Number(i.nominal) || 0), 0);
  const lunasList = tagihan.filter((i) => isLunasBulan(i, tgBulan));
  const belumList = tagihan.filter((i) => !isLunasBulan(i, tgBulan));
  const totalBelum = belumList.reduce(
    (s, i) => s + (Number(i.nominal) || 0),
    0,
  );
  const totalLunas = totalBulan - totalBelum;
  const pctLunas =
    totalBulan > 0
      ? Math.min(100, Math.round((totalLunas / totalBulan) * 100))
      : 0;

  // Menandai tagihan sebagai lunas pada bulan terpilih dan memotong saldo dompet
  async function handleBayar(item) {
    if (
      !confirm(
        `Bayar "${item.nama}" (${formatBulanLabel(tgBulan)}) sebesar ${rp(item.nominal)}?`,
      )
    )
      return;
    setLoadingId(item.id);
    try {
      const res = await apiPost('bayarTagihan', {
        id: item.id,
        dompet: item.dompet,
        bulan: tgBulan,
      });
      if (res?.tagihan) setTagihan(res.tagihan);
      if (res?.dashboard && onRefreshDashboard) {
        onRefreshDashboard(res.dashboard);
      }
    } catch (err) {
      alert('Gagal membayar tagihan: ' + err.message);
    } finally {
      setLoadingId(null);
    }
  }

  // Menghapus tagihan rutin dari daftar setelah konfirmasi
  async function handleHapus(item) {
    if (!confirm(`Hapus tagihan rutin "${item.nama}"?`)) return;
    setLoadingId(item.id);
    try {
      const list = await apiPost('hapusTagihan', { id: item.id });
      setTagihan(Array.isArray(list) ? list : []);
    } catch (err) {
      alert('Gagal menghapus tagihan: ' + err.message);
    } finally {
      setLoadingId(null);
    }
  }

  // Memvalidasi dan menyimpan tagihan rutin baru
  async function handleSimpan(e) {
    e?.preventDefault();
    if (saving) return false;
    if (!form.nama.trim() || Number(form.nominal) <= 0) {
      alert('Lengkapi nama tagihan dan nominal.');
      return false;
    }
    setSaving(true);
    try {
      const list = await apiPost('simpanTagihan', {
        nama: form.nama.trim(),
        nominal: Number(form.nominal),
        jatuhTempo: Number(form.jatuhTempo) || 1,
        dompet: form.dompet || dompetList[0]?.kode || '',
        pemilik: form.pemilik,
        kategori: form.kategori,
      });
      setTagihan(Array.isArray(list) ? list : []);
      return true;
    } catch (err) {
      alert('Gagal menyimpan tagihan: ' + err.message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  // Menjalankan validasi native form tagihan sebelum submit via tombol geser
  const handleSlideConfirm = async () => {
    const formEl = formRef.current;
    if (!formEl) return false;
    if (!formEl.reportValidity()) return false;
    return handleSimpan();
  };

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
          <h2 className="text-sm font-bold text-[#3D3129]">Tagihan & Rutin</h2>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1 bg-[#8C6D56] text-white px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah
        </button>
      </div>

      {/* Ringkasan Card Putih (seragam dengan Budget & Tabungan) */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#8A7E75]">
              Belum Dibayar ({formatBulanLabel(tgBulan)})
            </div>
            <div
              className={`text-2xl font-bold mt-0.5 tabular-nums ${
                totalBelum > 0 ? 'text-[#3D3129]' : 'text-[#4F7A5E]'
              }`}
            >
              {rp(totalBelum)}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums ${
              pctLunas === 100 && totalBulan > 0
                ? 'bg-[#4F7A5E]/10 text-[#4F7A5E]'
                : 'bg-[#F3ECE5] text-[#8C6D56]'
            }`}
          >
            {pctLunas}% Lunas
          </span>
        </div>

        <div className="w-full h-2 bg-[#F3ECE6] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#4F7A5E] rounded-full transition-all duration-500"
            style={{ width: `${pctLunas}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F3ECE6] text-[11px] text-[#8A7E75]">
          <div>
            Total / Bln:{' '}
            <strong className="text-[#3D3129] tabular-nums">
              {rp(totalBulan)}
            </strong>
          </div>
          <div className="text-right tabular-nums">
            <strong className="text-[#3D3129]">{belumList.length}</strong> Belum
            - <strong className="text-[#4F7A5E]">{lunasList.length}</strong>{' '}
            Lunas
          </div>
        </div>
      </div>

      {/* Navigasi Geser Bulan */}
      <div className="flex items-center justify-between bg-white border border-[#EDE6DF] rounded-2xl px-3 py-2 shadow-xs">
        <button
          type="button"
          onClick={() => geserBulan(-1)}
          className="w-8 h-8 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] flex items-center justify-center active:scale-90 transition"
        >
          <ChevronLeft className="w-4 h-4 text-[#8C6D56]" />
        </button>
        <div className="text-center">
          <div className="text-xs font-bold text-[#3D3129]">
            {formatBulanLabel(tgBulan)}
          </div>
          <div className="text-[10px] text-[#8A7E75]">Geser untuk riwayat</div>
        </div>
        <button
          type="button"
          onClick={() => geserBulan(1)}
          className="w-8 h-8 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] flex items-center justify-center active:scale-90 transition"
        >
          <ChevronRight className="w-4 h-4 text-[#8C6D56]" />
        </button>
      </div>

      {/* Daftar Tagihan */}
      <div
        className={`space-y-2 transition-all duration-300 ease-out ${tgAnim}`}
      >
        {tagihan.length === 0 ? (
          <div className="bg-white border border-[#EDE6DF] rounded-2xl p-6 text-center space-y-1.5">
            <Receipt className="w-7 h-7 text-[#C8AD96] mx-auto" />
            <div className="text-xs text-[#8A7E75]">
              Belum ada daftar tagihan rutin. Klik <strong>Tambah</strong> untuk
              mulai.
            </div>
          </div>
        ) : (
          tagihan.map((item) => {
            const lunas = isLunasBulan(item, tgBulan);
            const isBusy = loadingId === item.id;
            return (
              <div
                key={item.id}
                className="bg-white border border-[#EDE6DF] rounded-2xl p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#3D3129] truncate">
                      {item.nama}
                    </div>
                    <div className="text-[11px] text-[#8A7E75] mt-0.5">
                      Jatuh Tempo: Tgl {item.jatuhTempo} •{' '}
                      {String(item.dompet || '').toUpperCase()}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <div
                      className={`font-bold text-sm tabular-nums ${
                        lunas ? 'text-[#4F7A5E]' : 'text-[#3D3129]'
                      }`}
                    >
                      {rp(item.nominal)}
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F3ECE5] text-[#8C6D56]">
                      {item.pemilik || 'Berdua'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F3ECE6]">
                  {lunas ? (
                    <span className="inline-flex items-center gap-1 bg-[#4F7A5E]/10 text-[#4F7A5E] px-2.5 py-1 rounded-full text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Lunas
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleBayar(item)}
                      className="bg-[#8C6D56] text-white px-3 py-1.5 rounded-xl text-xs font-semibold active:scale-95 transition disabled:opacity-60"
                    >
                      {isBusy ? 'Memproses...' : 'Bayar Bulan Ini'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleHapus(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-xs font-semibold text-[#B85C4F] active:scale-95 transition disabled:opacity-60"
                    title="Hapus"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Tambah Tagihan Rutin */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
        >
          <form
            ref={formRef}
            onSubmit={handleSimpan}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 border border-[#EDE6DF] shadow-xl tab-fade-in"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#3D3129]">
                  Tambah Tagihan Rutin
                </h3>
                <p className="text-[11px] text-[#8A7E75]">
                  Catat kewajiban bulanan agar mudah dipantau
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                  Nama Tagihan <span className="text-[#B85C4F]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Listrik PLN / WiFi"
                  className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Nominal (Rp) <span className="text-[#B85C4F]">*</span>
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    placeholder="Contoh: 350000"
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.nominal}
                    onChange={(e) =>
                      setForm({ ...form, nominal: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Tgl Jatuh Tempo
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    placeholder="20"
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] tabular-nums outline-none"
                    value={form.jatuhTempo}
                    onChange={(e) =>
                      setForm({ ...form, jatuhTempo: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#3D3129] block mb-1">
                    Dompet Pembayaran
                  </label>
                  <select
                    className="w-full h-10 border border-[#EDE6DF] rounded-xl px-3 bg-[#FAF8F5] text-[#3D3129] outline-none"
                    value={form.dompet}
                    onChange={(e) =>
                      setForm({ ...form, dompet: e.target.value })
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
                label="Geser untuk simpan tagihan"
                loadingLabel="Menyimpan..."
                doneLabel="Success"
                loading={saving}
                onConfirm={handleSlideConfirm}
                onAfterSuccess={() => {
                  setShowModal(false);
                  setForm((f) => ({
                    ...f,
                    nama: '',
                    nominal: '',
                    jatuhTempo: '20',
                  }));
                }}
              />
              <button
                type="button"
                onClick={() => setShowModal(false)}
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
