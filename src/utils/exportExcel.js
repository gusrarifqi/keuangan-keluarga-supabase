import { exportAllTablesForBackup } from '../api';

const SHEET_ORDER = [
  { key: 'dompet', name: 'Dompet' },
  { key: 'transaksi', name: 'Transaksi' },
  { key: 'detail_belanja', name: 'Detail_Belanja' },
  { key: 'baca_transaksi', name: 'Baca_Transaksi' },
  { key: 'portofolio_saham', name: 'Portofolio_Saham' },
  { key: 'riwayat_saham', name: 'Riwayat_Saham' },
  { key: 'log_transaksi_saham', name: 'Log_Transaksi_Saham' },
  { key: 'perhiasan', name: 'Perhiasan' },
  { key: 'cicilan', name: 'Cicilan' },
  { key: 'budget', name: 'Budget' },
  { key: 'tabungan', name: 'Tabungan' },
  { key: 'tagihan_rutin', name: 'Tagihan_Rutin' },
  { key: 'riwayat_hapus', name: 'Riwayat_Hapus' },
  { key: 'app_settings', name: 'App_Settings' },
];

/**
 * Mengubah nilai null/undefined menjadi string kosong dan object menjadi JSON string
 * agar aman ditulis ke sel Excel.
 */
function sanitizeRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (v === null || v === undefined) {
      out[k] = '';
    } else if (typeof v === 'object') {
      out[k] = JSON.stringify(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Mengambil seluruh tabel keluarga dari Supabase lalu mengunduhnya
 * sebagai satu file Excel (.xlsx) multi-sheet untuk backup.
 */
export async function downloadBackupExcel() {
  const [XLSX, tables] = await Promise.all([
    import('xlsx'),
    exportAllTablesForBackup(),
  ]);

  const wb = XLSX.utils.book_new();

  for (const { key, name } of SHEET_ORDER) {
    const rows = Array.isArray(tables[key]) ? tables[key].map(sanitizeRow) : [];
    const ws =
      rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet([['(Kosong)']]);

    // Hitung lebar kolom ringan agar rapi saat dibuka di Excel / Sheets
    if (rows.length > 0) {
      const headers = Object.keys(rows[0]);
      ws['!cols'] = headers.map((h) => {
        let maxLen = h.length;
        for (let i = 0; i < Math.min(rows.length, 50); i++) {
          const valLen = String(rows[i][h] ?? '').length;
          if (valLen > maxLen) maxLen = valLen;
        }
        return { wch: Math.min(Math.max(maxLen + 2, 10), 42) };
      });
    }

    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const filename = `Keuangan_Keluarga_Backup_${today}.xlsx`;
  XLSX.writeFile(wb, filename);
  return { filename, tableCount: SHEET_ORDER.length };
}
