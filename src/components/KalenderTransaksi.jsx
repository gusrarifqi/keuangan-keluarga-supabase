import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mempersingkat nominal untuk tampilan di sel kalender (mis. 1.5jt, 25rb)
const formatRingkas = (n) => {
  const num = Number(n) || 0;
  if (num >= 1000000)
    return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (num >= 1000) return `${Math.round(num / 1000)}rb`;
  return String(num);
};

// Mengecek apakah transaksi sudah dibaca oleh aktor aktif
const isSudahDibaca = (t, aktor) => {
  const sb = t?.statusBaca || {};
  return aktor === 'Istri'
    ? Boolean(sb.Istri ?? sb.istri)
    : Boolean(sb.Suami ?? sb.suami);
};

const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/**
 * Menampilkan kalender bulanan dengan ringkasan pemasukan/pengeluaran per tanggal
 * dan daftar transaksi untuk tanggal yang dipilih.
 */
export default function KalenderTransaksi({
  txList = [],
  aktorAktif = 'Suami',
  onSelectTx,
}) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-11
  const [selectedDate, setSelectedDate] = useState(() => {
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${m}-${d}`;
  });

  // Kelompokkan transaksi berdasarkan tanggal (YYYY-MM-DD)
  const txByDate = useMemo(() => {
    const map = {};
    txList.forEach((t) => {
      const raw = String(t.tglIso || t.tgl || '').trim();
      const key = raw.length >= 10 ? raw.slice(0, 10) : raw;
      if (!key) return;
      if (!map[key]) {
        map[key] = { masuk: 0, keluar: 0, items: [], hasUnread: false };
      }
      if (t.tipe === 'MASUK') map[key].masuk += Number(t.nominal) || 0;
      else if (t.tipe === 'KELUAR') map[key].keluar += Number(t.nominal) || 0;

      const isTf = String(t.id || '')
        .toUpperCase()
        .startsWith('TF-');
      if (!isTf && !isSudahDibaca(t, aktorAktif)) {
        map[key].hasUnread = true;
      }

      map[key].items.push(t);
    });
    return map;
  }, [txList, aktorAktif]);

  // Menggeser tampilan kalender ke bulan sebelumnya atau berikutnya
  const geserBulan = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  // Hitung kotak kalender (kosong awal + tanggal 1..akhir bulan)
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const selectedData = txByDate[selectedDate] || {
    masuk: 0,
    keluar: 0,
    items: [],
    hasUnread: false,
  };

  return (
    <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 shadow-xs space-y-3">
      {/* Header Bulan */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold">Kalender Transaksi</h2>
          <p className="text-[11px] text-[#8A7E75]">
            Ketuk tanggal untuk melihat rincian
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => geserBulan(-1)}
            className="w-8 h-8 rounded-lg bg-[#F3ECE5] flex items-center justify-center active:scale-90 transition"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold min-w-[92px] text-center">
            {NAMA_BULAN[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={() => geserBulan(1)}
            className="w-8 h-8 rounded-lg bg-[#F3ECE5] flex items-center justify-center active:scale-90 transition"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Nama Hari */}
      <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[#8A7E75]">
        {HARI.map((h) => (
          <div key={h} className="py-1">
            {h}
          </div>
        ))}
      </div>

      {/* Grid Tanggal */}
      <div
        key={`${viewYear}-${viewMonth}`}
        className="grid grid-cols-7 gap-1 tab-fade-in"
      >
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} />;
          const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const info = txByDate[key];
          const isSelected = key === selectedDate;
          const hasUnread = Boolean(info?.hasUnread);

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedDate(key)}
              className={`relative min-h-[54px] px-0.5 py-1 rounded-xl flex flex-col items-center justify-start text-xs transition-all duration-200 active:scale-95 ${
                isSelected
                  ? 'bg-[#8C6D56] text-white font-bold shadow-xs ring-2 ring-[#8C6D56]/25'
                  : hasUnread
                    ? 'bg-[#FFF8EC] text-[#3D3129] hover:bg-[#FDF2DC] ring-1 ring-[#D97706]/35'
                    : 'bg-[#FAF8F5] text-[#3D3129] hover:bg-[#F3ECE5]'
              }`}
            >
              {hasUnread && (
                <span
                  aria-label="Ada transaksi baru"
                  className={`w-1.5 h-1.5 rounded-full absolute top-1.5 right-1.5 ${
                    isSelected ? 'bg-[#FDE68A]' : 'bg-[#D97706]'
                  }`}
                />
              )}
              <span className="leading-tight">{day}</span>
              <div className="flex flex-col items-center leading-tight mt-0.5 w-full overflow-hidden">
                {info?.masuk > 0 && (
                  <span
                    className={`text-[9px] font-semibold tracking-tighter truncate max-w-full ${
                      isSelected ? 'text-green-200' : 'text-[#4F7A5E]'
                    }`}
                  >
                    +{formatRingkas(info.masuk)}
                  </span>
                )}
                {info?.keluar > 0 && (
                  <span
                    className={`text-[9px] font-semibold tracking-tighter truncate max-w-full ${
                      isSelected ? 'text-red-200' : 'text-[#B85C4F]'
                    }`}
                  >
                    -{formatRingkas(info.keluar)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Rincian Transaksi Tanggal Terpilih */}
      <div
        key={selectedDate}
        className="pt-3 border-t border-[#EDE6DF] space-y-2 tab-fade-in"
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-[#3D3129]">
            Tanggal: {selectedDate}
          </span>
          <div className="flex gap-2">
            {selectedData.masuk > 0 && (
              <span className="text-[#4F7A5E] font-semibold">
                +{rp(selectedData.masuk)}
              </span>
            )}
            {selectedData.keluar > 0 && (
              <span className="text-[#B85C4F] font-semibold">
                -{rp(selectedData.keluar)}
              </span>
            )}
          </div>
        </div>

        {selectedData.items.length === 0 ? (
          <div className="text-[11px] text-[#8A7E75] text-center py-2">
            superrrrr sekali tidak ada transaksi di tanggal ini.
          </div>
        ) : (
          <div className="space-y-1.5">
            {selectedData.items.map((t, i) => {
              const isTf = String(t.id || '')
                .toUpperCase()
                .startsWith('TF-');
              const isNew = !isTf && !isSudahDibaca(t, aktorAktif);
              return (
                <button
                  key={`${t.id || 'tx'}-${i}`}
                  type="button"
                  onClick={() => onSelectTx && onSelectTx(t)}
                  style={{ animationDelay: `${Math.min(i * 45, 225)}ms` }}
                  className={`w-full text-left flex items-center justify-between rounded-xl px-3 py-2 text-xs transition active:scale-[0.985] tab-fade-in ${
                    isNew
                      ? 'bg-[#FFF8EC] border border-[#D97706]/30'
                      : 'bg-[#FAF8F5] hover:bg-[#F3ECE5]/70'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#3D3129] truncate">
                        {t.ket || t.kategori || 'Transaksi'}
                      </span>
                      {isNew && (
                        <span className="px-1.5 py-0.2 rounded bg-[#D97706] text-white text-[9px] font-bold shrink-0">
                          NEW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#8A7E75]">
                      {t.aktor || 'Berdua'} •{' '}
                      {String(t.dompetLabel || t.dompet || '').toUpperCase()}
                    </div>
                  </div>
                  <div
                    className={`font-bold shrink-0 ${
                      isTf
                        ? 'text-[#8C6D56]'
                        : t.tipe === 'MASUK'
                          ? 'text-[#4F7A5E]'
                          : 'text-[#B85C4F]'
                    }`}
                  >
                    {isTf ? '' : t.tipe === 'MASUK' ? '+' : '-'}
                    {rp(t.nominal)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
