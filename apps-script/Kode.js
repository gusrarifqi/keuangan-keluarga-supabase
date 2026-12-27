// c78fbfb0-bb5c-4dd8-abb9-c6de20b9d105

// ==========================================
// 1. KONFIGURASI UTAMA (DARI SCRIPT PROPERTIES)
// ==========================================
function getProp_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

const BOT_TOKEN = getProp_('BOT_TOKEN');
const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbwicqPZZ0s3X4bNIyAwAfnPAeRDRkEvbvAkibYNQKLH6yBs17jKkTi3gWh6LiCuhgM/exec';
const GEMINI_API_KEY = getProp_('GEMINI_API_KEY');

// Daftar user yang diizinkan (Whitelist)
const ALLOWED_USERS = {
  '726206534': 'Suami',
  '885872259': 'Istri'
};

// Nama Tab di Google Sheets
const SHEET_DOMPET = 'Dompet';
const SHEET_TRANSAKSI = 'Transaksi';
const SHEET_SAHAM = 'Portofolio_Saham';
const SHEET_RIWAYAT = 'Riwayat_Saham';
const SHEET_DETAIL = 'Detail_Belanja';
const SHEET_PERHIASAN = 'Perhiasan';
const SHEET_RIWAYAT_HAPUS = 'Riwayat_Hapus';
const SHEET_CICILAN = 'Cicilan';
const SHEET_TABUNGAN = 'Tabungan';
const SHEET_PORTOFOLIO_SAHAM = 'Portofolio_Saham';
const SHEET_LOG_SAHAM = 'Log_Transaksi_Saham';

// ==========================================
// REST API (JSON) LENGKAP UNTUK REACT PWA
// ==========================================
function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Untuk mengambil data (GET)
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'dashboard';
  try {
    if (action === 'dashboard') {
      return jsonOut_({ ok: true, data: getDashboardData() });
    }
    if (action === 'tagihan') {
      return jsonOut_({ ok: true, data: getTagihanListWeb() });
    }
    if (action === 'budget') {
      return jsonOut_({ ok: true, data: getBudgetListWeb() });
    }
    if (action === 'tabungan') {
      return jsonOut_({ ok: true, data: getTabunganListWeb() });
    }
    if (action === 'riwayatHapus') {
      return jsonOut_({ ok: true, data: getRiwayatHapus() });
    }
    if (action === 'kurs') {
      return jsonOut_({ ok: true, data: handleGetKurs_() });
    }
    return jsonOut_({ ok: false, error: 'Action GET tidak dikenali: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message });
  }
}

// Untuk menyimpan / mengubah / menghapus data (POST)
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action || '';
    const payload = body.payload || {};

    switch (action) {
      // --- TRANSAKSI ---
      case 'simpanTransaksi':
        return jsonOut_({ ok: true, data: simpanTransaksiWeb(payload) });
      case 'updateTransaksi':
        return jsonOut_({ ok: true, data: updateTransaksiWeb(payload) });
      case 'scanStruk':
        return jsonOut_({ ok: true, data: scanStrukWeb(payload.base64Data, payload.mimeType) });

      // --- DOMPET ---
      case 'simpanDompet':
        return jsonOut_({ ok: true, data: simpanDompetWeb(payload) });
      case 'updateDompet':
        return jsonOut_({ ok: true, data: updateDompetWeb(payload) });
      case 'hapusDompet':
        return jsonOut_({ ok: true, data: hapusDompetWeb(payload.kode) });

      // --- SAHAM ---
        case 'simpanSaham':
        return jsonOut_({ ok: true, data: simpanSahamWeb(payload) });

      case 'jualSaham':
        return jsonOut_({ ok: true, data: jualSahamWeb(payload) });

      // --- PERHIASAN / EMAS ---
      case 'simpanPerhiasan':
        return jsonOut_({ ok: true, data: simpanPerhiasanWeb(payload) });
        case 'updatePerhiasan':
          return jsonOut_({ ok: true, data: updatePerhiasanWeb(payload) });
        case 'hapusPerhiasan':
          return jsonOut_({ ok: true, data: hapusPerhiasanWeb(payload.id, payload.oleh) });

      // --- CICILAN ---
      case 'simpanCicilan':
        return jsonOut_({ ok: true, data: simpanCicilanWeb(payload) });
      case 'bayarCicilan':
        return jsonOut_({ ok: true, data: bayarCicilanWeb(payload) });
      case 'hapusCicilan':
        return jsonOut_({ ok: true, data: hapusCicilanWeb(payload.id) });

      // --- BUDGET ---
      case 'simpanBudget':
        return jsonOut_({ ok: true, data: simpanBudgetWeb(payload) });
      case 'hapusBudget':
        return jsonOut_({ ok: true, data: hapusBudgetWeb(payload.kategori) });

      // --- TABUNGAN ---
      case 'simpanTabungan':
        return jsonOut_({ ok: true, data: simpanTabunganWeb(payload) });
      case 'tambahSetoranTabungan':
        return jsonOut_({
          ok: true,
          data: tambahSetoranTabunganWeb(payload.idTarget, payload.nominal, payload.dompetAsal, payload.dompetTabungan)
        });
      case 'hapusTabungan':
  return jsonOut_({
    ok: true,
    data: hapusTabunganWeb(payload.id, payload.oleh),
  });

      // --- TAGIHAN & RUTIN ---
      case 'simpanTagihan':
        return jsonOut_({ ok: true, data: simpanTagihanWeb(payload) });
      case 'bayarTagihan':
        return jsonOut_({ ok: true, data: bayarTagihanWeb(payload.id, payload.dompet) });
      case 'hapusTagihan':
        return jsonOut_({ ok: true, data: hapusTagihanWeb(payload.id) });

      // --- SOFT DELETE & RESTORE (TRASH) ---
      case 'hapusData':
        return jsonOut_({ ok: true, data: hapusDataWeb(payload) });
      case 'restoreData':
        return jsonOut_({ ok: true, data: restoreDataWeb(payload.id) });
      case 'hapusPermanen':
        return jsonOut_({ ok: true, data: hapusPermanenWeb(payload.id) });

        case 'tandaiBacaTransaksi':
        return jsonOut_({ ok: true, data: tandaiBacaTransaksiWeb(payload) });

        case 'tandaiBacaSemuaTransaksi':
        return jsonOut_({ ok: true, data: tandaiBacaSemuaTransaksiWeb(payload) });

      default:
        return jsonOut_({ ok: false, error: 'Action POST tidak dikenali: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message });
  }
}


// ==========================================
// 2. WEBHOOK HANDLER (PINTU MASUK TELEGRAM)
// ==========================================
// function doPost(e) {
//   try {
//     const update = JSON.parse(e.postData.contents);

//     if (update.callback_query) {
//       handleCallbackQuery(update.callback_query);
//       return;
//     }

//     if (!update.message || !update.message.text) return;

//     const msg = update.message;
//     const chatId = msg.chat.id.toString();
//     const userId = msg.from.id.toString();
//     const text = msg.text.trim();

//     const aktor = ALLOWED_USERS[userId];
//     if (!aktor) {
//       sendMessage(chatId, '⛔ Maaf, bot ini bersifat privat.');
//       return;
//     }

//     const lower = text.toLowerCase();
//     if (text.startsWith('/start') || text.startsWith('/help')) {
//       sendHelp(chatId);
//     } else if (lower.startsWith('/saldo')) {
//       handleCekSaldo(chatId, text);
//     } else if (lower === '/hariini') {
//       handleRekap(chatId, 'HARI');
//     } else if (lower === '/bulanini') {
//       handleRekap(chatId, 'BULAN');
//     } else if (lower === '/kategori') {
//       handleRekapKategori(chatId);
//     } else if (lower === '/saham') {
//       handleCekSaham(chatId);
//     } else if (lower === '/saham7h') {
//       handleSaham7Hari(chatId);
//     } else if (lower.startsWith('/tambahdompet ')) {
//       handleTambahDompet(chatId, text);
//     } else if (lower.startsWith('tf ')) {
//       handleTransfer(chatId, aktor, text);
//     } else if (lower.startsWith('beli ')) {
//       handleBeliSaham(chatId, aktor, text);
//     } else if (lower.startsWith('jual ')) {
//       handleJualSaham(chatId, aktor, text);
//     } else {
//       handleTransaksi(chatId, aktor, text);
//     }
//   } catch (err) {
//     Logger.log('Error doPost: ' + err.toString());
//     const adminId = Object.keys(ALLOWED_USERS)[0];
//     sendMessage(adminId, '🐞 *Error sistem:* ' + err.toString());
//   }
// }

// ==========================================
// 3. HANDLER TRANSAKSI (MASUK / KELUAR)
// ==========================================
function handleTransaksi(chatId, aktor, text) {
  const isMasuk = text.startsWith('+');
  let cleanText = isMasuk ? text.substring(1).trim() : text.trim();

  let aktorFinal = aktor;
  if (/\b(berdua|bersama)\b/i.test(cleanText)) {
    aktorFinal = 'Berdua';
    cleanText = cleanText.replace(/\b(berdua|bersama)\b/gi, '').replace(/\s+/g, ' ').trim();
  }

  const parts = cleanText.split(/\s+/);
  if (parts.length < 3) {
    sendMessage(chatId, '⚠️ Format kurang lengkap.\nContoh pengeluaran: `kopi 25k bca`\nContoh bersama: `makan 100k bca berdua`\nContoh pemasukan: `+gaji 10jt mandiri`');
    return;
  }

  const rawDompet = parts[parts.length - 1].toLowerCase();
  const listDompet = getDaftarDompetKode();
  const suffix = aktor === 'Suami' ? '_s' : '_i';

  let dompet = rawDompet;
  if (listDompet.includes(rawDompet + suffix)) {
    dompet = rawDompet + suffix;
  }

  if (!listDompet.includes(dompet)) {
    sendMessage(chatId, `⚠️ Dompet *${rawDompet}* tidak ditemukan.\nPilihan: ${listDompet.join(', ')}`);
    return;
  }

  let nominal = 0;
  let nominalIndex = -1;
  for (let i = parts.length - 2; i >= 0; i--) {
    const parsed = parseNominal(parts[i]);
    if (parsed > 0) {
      nominal = parsed;
      nominalIndex = i;
      break;
    }
  }

  if (nominal <= 0) {
    sendMessage(chatId, '⚠️ Nominal tidak terbaca. Contoh: `50k`, `50000`, `1.5jt`.');
    return;
  }

  const ketParts = parts.filter((_, idx) => idx !== nominalIndex && idx !== parts.length - 1);
  const keterangan = ketParts.join(' ') || (isMasuk ? 'Pemasukan' : 'Pengeluaran');
  const tipe = isMasuk ? 'MASUK' : 'KELUAR';
  const kategori = deteksiKategori(keterangan, tipe);
  const id = 'TX-' + Date.now().toString().slice(-6);
  const tanggal = formatTanggal(new Date());

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheetByName(SHEET_TRANSAKSI).appendRow([id, tanggal, aktorFinal, tipe, nominal, keterangan, dompet, kategori]);

  const icon = isMasuk ? '🟢' : '🔴';
  const pesan = `${icon} *${tipe} DICATAT* (${aktorFinal})\n` +
    `• *Nominal:* ${formatRupiah(nominal)}\n` +
    `• *Ket:* ${keterangan}\n` +
    `• *Dompet:* ${dompet.toUpperCase()}\n` +
    `• *ID:* \`${id}\`\n` +
    `• *Kategori:* \`${kategori}\``;

  const keyboard = {
    inline_keyboard: [[{ text: '🗑 Batalkan Transaksi', callback_data: 'DEL_' + id }]]
  };
  sendMessage(chatId, pesan, keyboard);
}

// ==========================================
// 4. HANDLER TRANSFER ANTAR BANK
// ==========================================
function handleTransfer(chatId, aktor, text) {
  const parts = text.split(/\s+/);
  if (parts.length < 4) {
    sendMessage(chatId, '⚠️ Format transfer: `tf 500k bca jago`');
    return;
  }

  const nominal = parseNominal(parts[1]);
  const asal = parts[2].toLowerCase();
  const tujuan = parts[3].toLowerCase();
  const listDompet = getDaftarDompetKode();

  if (nominal <= 0 || !listDompet.includes(asal) || !listDompet.includes(tujuan)) {
    sendMessage(chatId, `⚠️ Cek kembali nominal atau nama bank.\nPilihan bank: ${listDompet.join(', ')}`);
    return;
  }

  const id = 'TF-' + Date.now().toString().slice(-6);
  const tanggal = formatTanggal(new Date());
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSAKSI);

  sheet.appendRow([id, tanggal, aktor, 'KELUAR', nominal, `Transfer ke ${tujuan.toUpperCase()}`, asal, 'Transfer']);
  sheet.appendRow([id, tanggal, aktor, 'MASUK', nominal, `Transfer dari ${asal.toUpperCase()}`, tujuan, 'Transfer']);

  const pesan = `🔄 *TRANSFER DICATAT* (${aktor})\n` +
    `• *Nominal:* ${formatRupiah(nominal)}\n` +
    `• *Dari:* ${asal.toUpperCase()} ➡️ *Ke:* ${tujuan.toUpperCase()}\n` +
    `• *ID:* \`${id}\``;

  const keyboard = {
    inline_keyboard: [[{ text: '🗑 Batalkan Transfer', callback_data: 'DEL_' + id }]]
  };
  sendMessage(chatId, pesan, keyboard);
}

// ==========================================
// 5. HANDLER CEK SALDO (TOTAL & PER BANK)
// ==========================================
function handleCekSaldo(chatId, text) {
  const parts = text.split(/\s+/);
  const filterBank = parts.length > 1 ? parts[1].toLowerCase() : null;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const dataDompet = ss.getSheetByName(SHEET_DOMPET).getDataRange().getValues();

  if (filterBank) {
    for (let i = 1; i < dataDompet.length; i++) {
      if (dataDompet[i][0].toString().toLowerCase() === filterBank) {
        const nama = dataDompet[i][1];
        const saldo = Number(dataDompet[i][3]) || 0;
        sendMessage(chatId, `🏦 *Saldo ${nama}*\n💰 *${formatRupiah(saldo)}*`);
        return;
      }
    }
    sendMessage(chatId, `⚠️ Bank *${filterBank}* tidak ditemukan.`);
    return;
  }

  let totalBank = 0;
  let teks = '💳 *SALDO DOMPET & BANK*\n\n';
  for (let i = 1; i < dataDompet.length; i++) {
    const kode = dataDompet[i][0];
    const nama = dataDompet[i][1];
    const saldo = Number(dataDompet[i][3]) || 0;
    if (!kode) continue;
    totalBank += saldo;
    teks += `• ${nama}: ${formatRupiah(saldo)}\n`;
  }

  teks += `\n💵 *Total Kas/Bank:* *${formatRupiah(totalBank)}*\n`;

  const saham = getSummarySaham();
  const plPersen = saham.totalModal > 0 ? (saham.totalPL / saham.totalModal) * 100 : 0;
  const grandTotal = totalBank + saham.totalNilai;
  const plIcon = saham.totalPL >= 0 ? '🟢' : '🔴';
  const plSign = saham.totalPL >= 0 ? '+' : '';

  teks += `\n──────────────────\n\n`;
  teks += `📊 *PORTOFOLIO SAHAM (IDX+US)*\n\n`;
  teks += `• Total Investasi: ${formatRupiah(saham.totalModal)}\n`;
  teks += `• ${plIcon} P/L Saham: ${plSign}${formatRupiah(saham.totalPL)} (${plSign}${plPersen.toFixed(2)}%)\n`;
  teks += `\n📈 *Total Saham:* *${formatRupiah(saham.totalNilai)}*\n`;

  teks += `\n━━━━━━━━━━━━━━━━━━\n`;
  teks += `🏆 *TOTAL KEKAYAAN:* *${formatRupiah(grandTotal)}*`;

  sendMessage(chatId, teks);
}

// ==========================================
// 6. HANDLER SAHAM (BELI, JUAL, CEK, 7 HARI)
// ==========================================
function handleBeliSaham(chatId, aktor, text) {
  const parts = text.toLowerCase().trim().split(/\s+/);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_SAHAM);

  const isUS = parts[1] === 'us';
  let tickerRaw, qty, harga, sekuritas, mataUang, pasar;

  if (isUS && parts.length >= 6) {
    tickerRaw = parts[2].toUpperCase();
    qty = parseFloat(parts[3].replace(',', '.'));
    harga = parseFloat(parts[4].replace(',', '.'));
    sekuritas = parts[5].toUpperCase();
    mataUang = 'USD';
    pasar = 'US';
  } else if (!isUS && parts.length >= 6 && parts[3] === 'lot') {
    tickerRaw = 'IDX:' + parts[1].toUpperCase();
    qty = parseFloat(parts[2].replace(',', '.')) * 100;
    harga = parseFloat(parts[4].replace(',', '.'));
    sekuritas = parts[5].toUpperCase();
    mataUang = 'IDR';
    pasar = 'IDX';
  } else {
    sendMessage(chatId, '⚠️ Format beli saham:\n• IDX: `beli bbca 5 lot 9500 ajaib`\n• US: `beli us aapl 0.5 220 ajaib`');
    return;
  }

  if (isNaN(qty) || isNaN(harga) || qty <= 0 || harga <= 0) {
    sendMessage(chatId, '⚠️ Jumlah atau harga tidak terbaca sebagai angka yang valid. Pastikan tidak ada simbol `$` atau `Rp`.');
    return;
  }

  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    const rowTicker = (data[i][0] || '').toString().trim().toUpperCase();
    const rowSekuritas = (data[i][10] || '').toString().trim().toUpperCase();
    const rowPemilik = (data[i][11] || 'Suami').toString().trim().toLowerCase();
    if (rowTicker === tickerRaw && rowSekuritas === sekuritas && rowPemilik === aktor.toLowerCase()) {
      foundRow = i + 1;
      break;
    }
  }

  let targetRow;
  if (foundRow > 0) {
    targetRow = foundRow;
    const oldQty = Number(sheet.getRange(foundRow, 5).getValue()) || 0;
    const oldAvg = Number(sheet.getRange(foundRow, 6).getValue()) || 0;
    const newQty = oldQty + qty;
    const newAvg = ((oldQty * oldAvg) + (qty * harga)) / newQty;
    sheet.getRange(foundRow, 5).setValue(newQty);
    sheet.getRange(foundRow, 6).setValue(newAvg);
  } else {
    targetRow = sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, 12).setValues([[
      tickerRaw, tickerRaw, pasar, mataUang, qty, harga,
      `=GOOGLEFINANCE(A${targetRow}; "price")`,
      `=GOOGLEFINANCE(A${targetRow}; "changepct")`,
      `=IF(D${targetRow}="USD"; E${targetRow}*G${targetRow}*Dompet!$G$1; E${targetRow}*G${targetRow})`,
      `=IF(D${targetRow}="USD"; (G${targetRow}-F${targetRow})*E${targetRow}*Dompet!$G$1; (G${targetRow}-F${targetRow})*E${targetRow})`,
      sekuritas,
      aktor
    ]]);
  }

  sheet.getRange(targetRow, 5).setNumberFormat('0.########');
  sheet.getRange(targetRow, 6).setNumberFormat('0.##');

  sendMessage(chatId, `📈 *BELI SAHAM DICATAT* (${aktor})\n• *Kode:* ${tickerRaw}\n• *Qty:* ${qty} lembar\n• *Harga:* ${mataUang} ${harga}\n• *Sekuritas:* ${sekuritas}\n• *Pemilik:* ${aktor}`);
}

function handleJualSaham(chatId, aktor, text) {
  const parts = text.toLowerCase().split(/\s+/);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_SAHAM);
  const isUS = parts[1] === 'us';
  const tickerRaw = isUS ? parts[2].toUpperCase() : 'IDX:' + parts[1].toUpperCase();
  const qtyJual = isUS ? parseFloat(parts[3]) : parseFloat(parts[2]) * 100;

  if (!qtyJual || qtyJual <= 0) {
    sendMessage(chatId, '⚠️ Format jual:\n• IDX: `jual bbca 2 lot`\n• US: `jual us aapl 0.2`');
    return;
  }

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const rowTicker = (data[i][0] || '').toString().trim().toUpperCase();
    const rowPemilik = (data[i][11] || 'Suami').toString().trim().toLowerCase();
    if (rowTicker === tickerRaw && rowPemilik === aktor.toLowerCase()) {
      const oldQty = Number(data[i][4]) || 0;
      const newQty = Math.max(0, oldQty - qtyJual);
      sheet.getRange(i + 1, 5).setValue(newQty);
      sendMessage(chatId, `📉 *JUAL SAHAM DICATAT* (${aktor})\n• *Kode:* ${tickerRaw}\n• *Dijual:* ${qtyJual} lembar\n• *Sisa:* ${newQty} lembar`);
      return;
    }
  }
  sendMessage(chatId, `⚠️ Saham *${tickerRaw}* milik *${aktor}* tidak ada di portofolio.`);
}

function handleCekSaham(chatId) {
  const saham = getSummarySaham();

  if (saham.list.length === 0) {
    sendMessage(chatId, '📭 Belum ada data saham di portofolio.');
    return;
  }

  let teks = '📊 *PORTOFOLIO SAHAM (IDX + US)*\n';
  teks += '━━━━━━━━━━━━━━━━━━\n\n';

  const formatList = (items) => {
    let out = '';
    items.forEach((item, index) => {
      const icon = item.pl >= 0 ? '🟢' : '🔴';
      const sign = item.pl >= 0 ? '+' : '';
      const chgSign = item.chg >= 0 ? '+' : '';
      const sekLabel = item.sekuritas ? ` [${item.sekuritas}]` : '';

      const avgStr = item.mataUang === 'USD' ? `$${item.hargaAvg.toFixed(2)}` : formatRupiah(item.hargaAvg);
      const nowStr = item.mataUang === 'USD' ? `$${item.hargaSekarang.toFixed(2)}` : formatRupiah(item.hargaSekarang);

      out += `• *${item.ticker}*${sekLabel} (${item.qty} lbr)\n`;
      out += ` Avg: ${avgStr} | Skrg: ${nowStr} (${chgSign}${item.chg.toFixed(2)}%)\n`;
      out += ` Nilai: ${formatRupiah(item.nilai)}\n`;
      out += ` ${icon} P/L: ${sign}${formatRupiah(item.pl)}\n`;

      out += index < items.length - 1 ? '\n┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄\n\n' : '\n';
    });
    return out;
  };

  const sahamSuami = saham.list.filter(item => (item.pemilik || 'Suami').toLowerCase() === 'suami');
  const sahamIstri = saham.list.filter(item => (item.pemilik || '').toLowerCase() === 'istri');

  if (sahamSuami.length > 0) {
    teks += '👨 *SUAMI*\n' + formatList(sahamSuami) + '\n';
  }
  if (sahamIstri.length > 0) {
    teks += '👩 *ISTRI*\n' + formatList(sahamIstri) + '\n';
  }

  const plPersen = saham.totalModal > 0 ? (saham.totalPL / saham.totalModal) * 100 : 0;
  const plIcon = saham.totalPL >= 0 ? '🟢' : '🔴';
  const plSign = saham.totalPL >= 0 ? '+' : '';

  teks += '━━━━━━━━━━━━━━━━━━\n';
  teks += `• Total Investasi: ${formatRupiah(saham.totalModal)}\n`;
  teks += `• ${plIcon} P/L Saham: ${plSign}${formatRupiah(saham.totalPL)} (${plSign}${plPersen.toFixed(2)}%)\n`;
  teks += `\n📈 *Total Saham:* *${formatRupiah(saham.totalNilai)}*`;

  sendMessage(chatId, teks);
}

function handleSaham7Hari(chatId) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_RIWAYAT);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    sendMessage(chatId, '📭 Belum ada riwayat harian saham yang tersimpan. Riwayat akan terisi otomatis setiap sore.');
    return;
  }

  const rows = data.slice(1).filter(r => r[1] === 'TOTAL').slice(-7);
  let teks = '📅 *RIWAYAT NILAI SAHAM (7 HARI TERAKHIR)*\n\n';
  rows.forEach(r => {
    const tgl = r[0] instanceof Date ? formatTanggalShort(r[0]) : r[0];
    const nilai = Number(r[3]) || 0;
    const chg = Number(r[5]) || 0;
    const icon = chg >= 0 ? '🟢' : '🔴';
    teks += `${icon} *${tgl}*: ${formatRupiah(nilai)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)\n`;
  });
  sendMessage(chatId, teks);
}

// ==========================================
// 7. AUTO-UPDATE & NOTIFIKASI SAHAM (TRIGGER)
// ==========================================
function kirimUpdateSahamHarian() {
  const s = getSummarySaham();
  if (s.list.length === 0) return;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetRiwayat = ss.getSheetByName(SHEET_RIWAYAT);
  const dataRiwayat = sheetRiwayat.getDataRange().getValues();

  let nilaiKemarin = s.totalNilai;
  const lastTotals = dataRiwayat.slice(1).filter(r => r[1] === 'TOTAL');
  if (lastTotals.length > 0) {
    nilaiKemarin = Number(lastTotals[lastTotals.length - 1][3]) || s.totalNilai;
  }
  const chgHarian = nilaiKemarin > 0 ? ((s.totalNilai - nilaiKemarin) / nilaiKemarin) * 100 : 0;

  const tgl = formatTanggalShort(new Date());
  sheetRiwayat.appendRow([tgl, 'TOTAL', s.totalModal, s.totalNilai, s.totalPL, chgHarian]);

  const sorotan = s.list.filter(item => Math.abs(item.chg) >= 2);
  let teks = `🔔 *UPDATE HARIAN SAHAM (${tgl})*\n\n`;
  teks += `💼 *Total Nilai:* ${formatRupiah(s.totalNilai)}\n`;
  teks += `📈 *Floating P/L:* ${formatRupiah(s.totalPL)}\n`;
  teks += `📊 *Perubahan Portofolio:* ${chgHarian >= 0 ? '+' : ''}${chgHarian.toFixed(2)}%\n`;

  if (sorotan.length > 0) {
    teks += `\n⚡ *Saham Bergerak ≥ 2% Hari Ini:*\n`;
    sorotan.forEach(item => {
      const icon = item.chg >= 0 ? '🚀' : '⚠️';
      teks += `${icon} *${item.ticker}*: ${item.chg >= 0 ? '+' : ''}${item.chg.toFixed(2)}%\n`;
    });
  }

  Object.keys(ALLOWED_USERS).forEach(uid => sendMessage(uid, teks));
}

// ==========================================
// 8. CALLBACK TOMBOL BATAL / HAPUS
// ==========================================
function handleCallbackQuery(cb) {
  const data = cb.data;
  const chatId = cb.message.chat.id;
  const msgId = cb.message.message_id;

  if (data.startsWith('DEL_')) {
    const idHapus = data.replace('DEL_', '');
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSAKSI);
    const values = sheet.getDataRange().getValues();
    let deletedCount = 0;

    for (let i = values.length - 1; i >= 1; i--) {
      if (values[i][0] === idHapus) {
        sheet.deleteRow(i + 1);
        deletedCount++;
      }
    }

    const answerText = deletedCount > 0 ? 'Transaksi berhasil dibatalkan!' : 'Transaksi sudah tidak ditemukan.';
    answerCallbackQuery(cb.id, answerText);
    editMessageText(chatId, msgId, `~~${cb.message.text}~~\n\n❌ *Dibatalkan.*`);
  }
}

// ==========================================
// HANDLER TAMBAH BANK / DOMPET BARU
// ==========================================
function handleTambahDompet(chatId, text) {
  const parts = text.trim().split(/\s+/);
  if (parts.length < 2) {
    sendMessage(chatId, '⚠️ Format: `/tambahdompet [kode] [Nama Bank] [saldo awal]`\nContoh: `/tambahdompet bni Bank BNI 0`');
    return;
  }

  const kode = parts[1].toLowerCase();
  const listDompet = getDaftarDompetKode();
  if (listDompet.includes(kode)) {
    sendMessage(chatId, `⚠️ Dompet dengan kode *${kode}* sudah terdaftar.`);
    return;
  }

  let saldoAwal = 0;
  let namaParts = parts.slice(2);
  if (namaParts.length > 0) {
    const possibleSaldo = parseNominal(namaParts[namaParts.length - 1]);
    if (possibleSaldo > 0 || namaParts[namaParts.length - 1] === '0') {
      saldoAwal = possibleSaldo;
      namaParts.pop();
    }
  }

  const namaDompet = namaParts.join(' ') || kode.toUpperCase();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_DOMPET);
  const nextRow = sheet.getLastRow() + 1;

  const rumusSaldoAkhir = `=C${nextRow} + SUMIFS(Transaksi!$E:$E; Transaksi!$G:$G; A${nextRow}; Transaksi!$D:$D; "MASUK") - SUMIFS(Transaksi!$E:$E; Transaksi!$G:$G; A${nextRow}; Transaksi!$D:$D; "KELUAR")`;
  sheet.getRange(nextRow, 1, 1, 4).setValues([[kode, namaDompet, saldoAwal, rumusSaldoAkhir]]);

  sendMessage(chatId, `✅ *DOMPET BARU DITAMBAHKAN*\n• *Kode:* \`${kode}\`\n• *Nama:* ${namaDompet}\n• *Saldo Awal:* ${formatRupiah(saldoAwal)}\n\nSekarang kamu sudah bisa mencatat transaksi dengan akhiran \`${kode}\`.`);
}

// ==========================================
// 9. HELPER & FUNGSI UTILITAS
// ==========================================
function getSummarySaham() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_SAHAM);
  const data = sheet.getDataRange().getValues();
  const kursUSD = Number(ss.getSheetByName(SHEET_DOMPET).getRange('G1').getValue()) || 16000;

  let totalNilai = 0, totalPL = 0, totalModal = 0;
  const list = [];

  for (let i = 1; i < data.length; i++) {
    const ticker = data[i][0];
    const qty = Number(data[i][4]) || 0;
    if (!ticker || qty <= 0) continue;

    const mataUang = data[i][3];
    const hargaAvg = Number(data[i][5]) || 0;
    const hargaSekarang = Number(data[i][6]) || 0;
    const chg = Number(data[i][7]) || 0;
    const nilai = Number(data[i][8]) || 0;
    const pl = Number(data[i][9]) || 0;
    const sekuritas = (data[i][10] || '').toString().trim().toUpperCase();
    const pemilik = (data[i][11] || 'Suami').toString().trim();
    const modal = mataUang === 'USD' ? qty * hargaAvg * kursUSD : qty * hargaAvg;

    totalNilai += nilai;
    totalPL += pl;
    totalModal += modal;
    list.push({ ticker, mataUang, qty, hargaAvg, hargaSekarang, chg, nilai, pl, sekuritas, pemilik });
  }
  return { list, totalNilai, totalPL, totalModal };
}

function deteksiKategori(keterangan, tipe) {
  if (tipe === 'MASUK') return 'Pemasukan';
  const k = keterangan.toLowerCase();

  if (/makan|minum|kopi|nasi|bakso|mie|sarapan|siang|malam|jajan|cafe|resto|gofood|grabfood|shopeefood/.test(k)) return 'Makan & Minum';
  if (/bensin|pertalite|pertamax|tol|parkir|gojek|grab|ojol|kereta|buss|servis|oli/.test(k)) return 'Transportasi';
  if (/listrik|pln|air|pdam|wifi|indihome|pulsa|paket|kuota|bpjs|sewa|kontrakan|cicilan|kpr/.test(k)) return 'Tagihan & Rutin';
  if (/sembako|beras|minyak|gula|telur/.test(k)) return 'Belanja Sembako';
  if (/sayur|buah|supermarket|indomaret|alfamart|belanja|sabun|deterjen|popok|susu|wipol/.test(k)) return 'Belanja Bulanan';
  if (/nonton|bioskop|liburan|hotel|jalan|hiburan|game|spotify|netflix/.test(k)) return 'Hiburan';
  if (/obat|dokter|klinik|rs|apotek|vitamin/.test(k)) return 'Kesehatan';
  if (/admin|biaya|fee|materai|bunga|denda/.test(k)) return 'Biaya Admin & Bank';
  return 'Lain-lain';
}

function handleRekap(chatId, mode) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSAKSI);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    sendMessage(chatId, '📭 Belum ada data transaksi.');
    return;
  }

  const now = new Date();
  const hariIniStr = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyy-MM-dd');
  const bulanIniStr = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyy-MM');
  const targetPrefix = mode === 'HARI' ? hariIniStr : bulanIniStr;

  let totalMasuk = 0, totalKeluar = 0, jmlTransaksi = 0;
  const rincianPerAktor = {};
  const daftarDetail = [];

  for (let i = 1; i < data.length; i++) {
    const id = data[i][0] ? data[i][0].toString() : '';
    const tglCell = data[i][1];
    const tglStr = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'yyyy-MM-dd')
      : tglCell.toString().substring(0, 10);

    if (id.startsWith('TF-') || !tglStr.startsWith(targetPrefix)) continue;

    const aktor = data[i][2] || 'Lainnya';
    const tipe = data[i][3];
    const nominal = Number(data[i][4]) || 0;
    const ket = data[i][5] || '-';
    const dompet = data[i][6] ? data[i][6].toString().toUpperCase() : '-';

    if (!rincianPerAktor[aktor]) rincianPerAktor[aktor] = 0;

    if (tipe === 'MASUK') {
      totalMasuk += nominal;
      if (mode === 'HARI') daftarDetail.push(`🟢 +${formatRupiah(nominal)} — ${ket} (${dompet}, ${aktor})`);
    } else if (tipe === 'KELUAR') {
      totalKeluar += nominal;
      rincianPerAktor[aktor] += nominal;
      if (mode === 'HARI') daftarDetail.push(`🔴 -${formatRupiah(nominal)} — ${ket} (${dompet}, ${aktor})`);
    }
    jmlTransaksi++;
  }

  const selisih = totalMasuk - totalKeluar;
  const judul = mode === 'HARI' ? `REKAP HARI INI (${hariIniStr})` : `REKAP BULAN INI (${bulanIniStr})`;
  const selisihIcon = selisih >= 0 ? '🟢' : '🔴';

  let teks = `📅 *${judul}*\n\n`;
  teks += `• Total Pemasukan: ${formatRupiah(totalMasuk)}\n`;
  teks += `• Total Pengeluaran: ${formatRupiah(totalKeluar)}\n`;
  teks += `• ${selisihIcon} Selisih Bersih: *${formatRupiah(selisih)}*\n`;

  if (mode === 'HARI' && daftarDetail.length > 0) {
    teks += `\n📝 *Rincian Transaksi:*\n${daftarDetail.join('\n')}\n`;
  }

  if (Object.keys(rincianPerAktor).length > 0) {
    teks += `\n👤 *Pengeluaran per Orang:*\n`;
    Object.keys(rincianPerAktor).forEach(nama => {
      teks += `• ${nama}: ${formatRupiah(rincianPerAktor[nama])}\n`;
    });
  }

  teks += `\n_(Total ${jmlTransaksi} transaksi, tidak termasuk transfer antar bank)_`;
  sendMessage(chatId, teks);
}

function handleRekapKategori(chatId) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSAKSI);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    sendMessage(chatId, '📭 Belum ada data transaksi.');
    return;
  }

  const bulanIniStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  const perKategori = {};
  let totalKeluar = 0;

  for (let i = 1; i < data.length; i++) {
    const id = data[i][0] ? data[i][0].toString() : '';
    const tglCell = data[i][1];
    const tglStr = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'yyyy-MM-dd')
      : tglCell.toString().substring(0, 10);

    if (id.startsWith('TF-') || !tglStr.startsWith(bulanIniStr) || data[i][3] !== 'KELUAR') continue;

    const nominal = Number(data[i][4]) || 0;
    const kat = data[i][7] || 'Lain-lain';

    perKategori[kat] = (perKategori[kat] || 0) + nominal;
    totalKeluar += nominal;
  }

  if (totalKeluar === 0) {
    sendMessage(chatId, `📭 Belum ada pengeluaran di bulan ${bulanIniStr}.`);
    return;
  }

  const sorted = Object.entries(perKategori).sort((a, b) => b[1] - a[1]);
  let teks = `📊 *PENGELUARAN PER KATEGORI (${bulanIniStr})*\n\n`;
  sorted.forEach(([kat, nilai]) => {
    const persen = ((nilai / totalKeluar) * 100).toFixed(1);
    teks += `• *${kat}*: ${formatRupiah(nilai)} (${persen}%)\n`;
  });

  teks += `\n━━━━━━━━━━━━━━━━━━\n`;
  teks += `🔴 *Total Pengeluaran:* *${formatRupiah(totalKeluar)}*`;

  sendMessage(chatId, teks);
}

function getDaftarDompetKode() {
  const data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_DOMPET).getDataRange().getValues();
  return data.slice(1).map(r => r[0].toString().toLowerCase()).filter(Boolean);
}

function parseNominal(str) {
  let s = str.toString().toLowerCase().replace(/,/g, '.');
  let mult = 1;
  if (s.endsWith('jt')) { mult = 1000000; s = s.replace('jt', ''); }
  else if (s.endsWith('rb')) { mult = 1000; s = s.replace('rb', ''); }
  else if (s.endsWith('k')) { mult = 1000; s = s.replace('k', ''); }
  else { s = s.replace(/\./g, ''); }
  const num = parseFloat(s);
  return isNaN(num) ? 0 : Math.round(num * mult);
}

function formatRupiah(num) {
  return 'Rp ' + Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatTanggal(date) {
  return Utilities.formatDate(date, 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');
}

function formatTanggalShort(date) {
  return Utilities.formatDate(date, 'Asia/Jakarta', 'yyyy-MM-dd');
}

function sendHelp(chatId) {
  const teks =
    '🤖 *PANDUAN BOT KEUANGAN*\n' +
    '──────────────────\n\n' +
    '💸 *TRANSAKSI HARIAN*\n' +
    '• Keluar: `bakmi 25k bca`\n' +
    '• Bersama: `makan 100k bca berdua`\n' +
    '• Masuk: `+gaji 10jt mandiri`\n' +
    '• Transfer: `tf 500k bca jago`\n' +
    '_(Mendukung akhiran `k`, `rb`, `jt`, atau angka penuh)_\n\n' +
    '🏦 *SALDO & DOMPET*\n' +
    '• `/saldo` — Total semua bank + saham\n' +
    '• `/saldo bca` — Saldo spesifik 1 bank\n' +
    '• `/tambahdompet bni Bank BNI 0` — Tambah bank baru\n\n' +
    '📊 *LAPORAN & REKAP*\n' +
    '• `/hariini` — Rekap pemasukan & pengeluaran hari ini\n' +
    '• `/bulanini` — Rekap arus kas bulan ini\n' +
    '• `/kategori` — Pengeluaran bulan ini per kategori\n\n' +
    '📈 *SAHAM (IDX & US)*\n' +
    '• Beli IDX: `beli bbca 5 lot 9500 ajaib`\n' +
    '• Beli US: `beli us aapl 0.5 220 ajaib`\n' +
    '• Jual IDX: `jual bbca 2 lot`\n' +
    '• Jual US: `jual us aapl 0.2`\n' +
    '• `/saham` — Cek portofolio saat ini\n' +
    '• `/saham7h` — Riwayat nilai saham 7 hari terakhir\n\n' +
    '──────────────────\n' +
    '💡 _Salah input? Klik tombol *🗑 Batalkan Transaksi* di bawah pesan balasan bot._';

  sendMessage(chatId, teks);
}

function sendMessage(chatId, text, replyMarkup = null) {
  const payload = { chat_id: chatId, text: text, parse_mode: 'Markdown' };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
}

function editMessageText(chatId, messageId, text) {
  UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/editMessageText`, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ chat_id: chatId, message_id: messageId, text: text, parse_mode: 'Markdown' }),
    muteHttpExceptions: true
  });
}

function answerCallbackQuery(cbId, text) {
  UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ callback_query_id: cbId, text: text }),
    muteHttpExceptions: true
  });
}

function setWebhook() {
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook?url=${WEB_APP_URL}`);
  Logger.log(res.getContentText());
}

// ==========================================
// 10. WEB APP (iPhone PWA) ENDPOINT
// ==========================================
// function doGet() {
//   return HtmlService.createHtmlOutputFromFile('Index')
//     .setTitle('Keuangan Keluarga')
//     .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
//     .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
// }

function getDashboardData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const kursUSD = getKursUsdFromDompetSheet_(ss);

  const cicilan = getSummaryCicilan();

  const dompetData = ss.getSheetByName(SHEET_DOMPET).getDataRange().getValues();
  const dompetList = [];
  let totalSaldoBank = 0;
  for (let i = 1; i < dompetData.length; i++) {
    if (!dompetData[i][0]) continue;
    const saldo = Number(dompetData[i][3]) || 0;
    totalSaldoBank += saldo;
    dompetList.push({
      kode: dompetData[i][0].toString(),
      nama: dompetData[i][1].toString(),
      saldo: saldo
    });
  }

  const saham = getSummarySaham();
  const perhiasan = getSummaryPerhiasan();
  const riwayatSahamMingguan = getRiwayatSahamMingguan();

  const detailSheet = ss.getSheetByName(SHEET_DETAIL);
  const detailMap = {};
  if (detailSheet) {
    const dData = detailSheet.getDataRange().getValues();
    for (let i = 1; i < dData.length; i++) {
      const txId = dData[i][0] ? dData[i][0].toString() : '';
      if (!txId) continue;
      if (!detailMap[txId]) detailMap[txId] = [];
      detailMap[txId].push({
        nama: dData[i][1] ? dData[i][1].toString() : '-',
        harga: Number(dData[i][2]) || 0
      });
    }
  }

  const txData = ss.getSheetByName(SHEET_TRANSAKSI).getDataRange().getValues();
  const pengeluaranPerBulan = {};
  const txList = [];
  const bacaMap = getBacaMap_();

  for (let i = txData.length - 1; i >= 1; i--) {
    if (!txData[i][0]) continue;
    const txId = txData[i][0].toString();
    const tglCell = txData[i][1];

    const tglIso = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'yyyy-MM-dd')
      : tglCell.toString().substring(0, 10);
    const tglStr = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'dd MMM, HH:mm')
      : tglCell.toString().substring(0, 16);
    const bulanKey = tglIso.substring(0, 7);

    const tipe = (txData[i][3] || '').toString();
    const nominal = Number(txData[i][4]) || 0;
    const ket = (txData[i][5] || '-').toString();

    const isTf = txId.toUpperCase().startsWith('TF-') ||
      ket.toLowerCase().startsWith('transfer ke ') ||
      ket.toLowerCase().startsWith('transfer dari ');

    if (!isTf && tipe === 'KELUAR' && /^\d{4}-\d{2}$/.test(bulanKey)) {
      pengeluaranPerBulan[bulanKey] = (pengeluaranPerBulan[bulanKey] || 0) + nominal;
    }

    txList.push({
      id: txId,
      tanggal: tglStr,
      tglIso: tglIso,
      bulan: bulanKey,
      aktor: (txData[i][2] || '').toString(),
      tipe: tipe,
      nominal: nominal,
      ket: ket,
      dompet: (txData[i][6] || '').toString().toUpperCase(),
      kategori: (txData[i][7] || 'Lainnya').toString(),
      details: detailMap[txId] || [],
      statusBaca: bacaMap[txId] || { Suami: false, Istri: false },
    });
  }

  return {
    totalSaldoBank: totalSaldoBank,
    totalKekayaan: totalSaldoBank + saham.totalNilai + perhiasan.totalNilai,
    pengeluaranPerBulan: pengeluaranPerBulan,
    dompetList: dompetList,
    saham: saham,
    perhiasan: perhiasan,
    txList: txList,
    cicilan: cicilan,
    riwayatSahamMingguan: riwayatSahamMingguan,
    logTransaksiSaham: getLogTransaksiSahamWeb_(),
    kursUSD,
    kurs: { usd: kursUSD },
  };
}

function simpanTransaksiWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
  const tipe = payload.tipe;
  const nominal = Number(payload.nominal) || 0;
  const aktor = payload.aktor || 'Suami';
  const tanggal = formatTanggal(new Date());

  if (nominal <= 0) throw new Error('Nominal harus lebih dari 0');

  if (tipe === 'TRANSFER') {
    const asal = (payload.dompet || '').toLowerCase();
    const tujuan = (payload.dompetTujuan || '').toLowerCase();
    const admin = Number(payload.biayaAdmin) || 0;

    if (!asal || !tujuan || asal === tujuan) {
      throw new Error('Dompet asal dan tujuan harus berbeda');
    }

    const id = 'TF-' + Date.now().toString().slice(-6);
    sheet.appendRow([id, tanggal, aktor, 'KELUAR', nominal, `Transfer ke ${tujuan.toUpperCase()}`, asal, 'Transfer']);
    sheet.appendRow([id, tanggal, aktor, 'MASUK', nominal, `Transfer dari ${asal.toUpperCase()}`, tujuan, 'Transfer']);

    if (admin > 0) {
      const idAdmin = 'TX-' + Date.now().toString().slice(-6);
      sheet.appendRow([idAdmin, tanggal, aktor, 'KELUAR', admin, `Admin transfer ke ${tujuan.toUpperCase()}`, asal, 'Biaya Admin & Bank']);
    }
  } else {
    const ket = (payload.ket || '').trim() || (tipe === 'MASUK' ? 'Pemasukan' : 'Pengeluaran');
    const dompet = (payload.dompet || '').toLowerCase();
    const kategori = payload.kategoriManual || deteksiKategori(ket, tipe);
    const id = 'TX-' + Date.now().toString().slice(-6);

    sheet.appendRow([id, tanggal, aktor, tipe, nominal, ket, dompet, kategori]);

    if (payload.items && payload.items.length > 0) {
      const detailSheet = ss.getSheetByName(SHEET_DETAIL);
      if (detailSheet) {
        const rows = payload.items.map(it => [id, it.nama, Number(it.harga) || 0]);
        detailSheet.getRange(detailSheet.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
      }
    }
  }

  return getDashboardData();
}

function simpanSahamWeb(payload) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses transaksi saham lain.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_SAHAM);
    if (!sh) throw new Error('Sheet Portofolio_Saham tidak ditemukan.');

    const pasar = String(payload.pasar || 'IDX').trim().toUpperCase();
    const rawTicker = String(payload.ticker || '').trim().toUpperCase();
    const tickerFull = pasar === 'IDX' && !rawTicker.startsWith('IDX:')
      ? 'IDX:' + rawTicker
      : rawTicker;
    const sekuritas = String(payload.sekuritas || 'AJAIB').trim().toUpperCase();
    const pemilik = String(payload.pemilik || 'Suami').trim();

    const qtyInput = Number(payload.qty) || 0;
    const qtyLembar = pasar === 'IDX' ? qtyInput * 100 : qtyInput; // IDX input Lot -> simpan Lembar
    const hargaBeli = Number(payload.harga) || 0;
    const mataUang = pasar === 'US' ? 'USD' : 'IDR';

    if (!rawTicker || qtyLembar <= 0 || hargaBeli <= 0) {
      throw new Error('Ticker, qty, dan harga beli wajib lebih dari 0.');
    }

    const data = sh.getDataRange().getValues();
    let matchedRow = -1;

    for (let i = 1; i < data.length; i++) {
      const rTicker = String(data[i][0] || '').trim().toUpperCase();
      const rSek = String(data[i][10] || '').trim().toUpperCase();
      const rPemilik = String(data[i][11] || 'Suami').trim().toLowerCase();

      if (
        rTicker === tickerFull &&
        rSek === sekuritas &&
        rPemilik === pemilik.toLowerCase()
      ) {
        matchedRow = i + 1;
        break;
      }
    }

    let avgBaru = hargaBeli;
    let targetRow;

    if (matchedRow > 0) {
      targetRow = matchedRow;
      const qtyLama = Number(data[matchedRow - 1][4]) || 0;
      const avgLama = Number(data[matchedRow - 1][5]) || 0;
      const qtyTotal = qtyLama + qtyLembar;
      avgBaru = qtyTotal > 0
        ? ((qtyLama * avgLama) + (qtyLembar * hargaBeli)) / qtyTotal
        : hargaBeli;

      sh.getRange(matchedRow, 5).setValue(qtyTotal);
      sh.getRange(matchedRow, 6).setValue(avgBaru);
    } else {
      targetRow = sh.getLastRow() + 1;
      sh.getRange(targetRow, 1, 1, 12).setValues([[
        tickerFull,
        tickerFull,
        pasar,
        mataUang,
        qtyLembar,
        hargaBeli,
        `=GOOGLEFINANCE(A${targetRow}; "price")`,
        `=GOOGLEFINANCE(A${targetRow}; "changepct")`,
        `=IF(D${targetRow}="USD"; E${targetRow}*G${targetRow}*Dompet!$G$1; E${targetRow}*G${targetRow})`,
        `=IF(D${targetRow}="USD"; (G${targetRow}-F${targetRow})*E${targetRow}*Dompet!$G$1; (G${targetRow}-F${targetRow})*E${targetRow})`,
        sekuritas,
        pemilik
      ]]);
    }

    sh.getRange(targetRow, 5).setNumberFormat('0.########');
    sh.getRange(targetRow, 6).setNumberFormat('0.##');

    appendLogSaham_(ss, {
      tipe: 'BELI',
      pasar: pasar,
      ticker: tickerFull,
      sekuritas: sekuritas,
      pemilik: pemilik,
      qty: qtyLembar,
      harga: hargaBeli,
      avgSaatTransaksi: avgBaru,
      realizedPL: 0,
    });

    SpreadsheetApp.flush();
    return getDashboardData();
  } finally {
    lock.releaseLock();
  }
}

function jualSahamWeb(payload) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses penjualan saham lain.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_SAHAM);
    if (!sh) throw new Error('Sheet Portofolio_Saham tidak ditemukan.');

    const pasar = String(payload.pasar || 'IDX').trim().toUpperCase();
    const rawTicker = String(payload.ticker || '').trim().toUpperCase();
    const tickerFull = pasar === 'IDX' && !rawTicker.startsWith('IDX:')
      ? 'IDX:' + rawTicker
      : rawTicker;
    const sekuritas = String(payload.sekuritas || 'AJAIB').trim().toUpperCase();
    const pemilik = String(payload.pemilik || 'Suami').trim();
    const qtyJual = Number(payload.qty) || 0; // sudah dalam satuan lembar dari SahamPage
    const hargaJual = Number(payload.harga) || 0;

    if (!rawTicker || qtyJual <= 0 || hargaJual <= 0) {
      throw new Error('Ticker, qty jual, dan harga jual wajib lebih dari 0.');
    }

    const kursUSD = Number(ss.getSheetByName(SHEET_DOMPET).getRange('G1').getValue()) || 16000;
    const data = sh.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      const rTicker = String(data[i][0] || '').trim().toUpperCase();
      const rSek = String(data[i][10] || '').trim().toUpperCase();
      const rPemilik = String(data[i][11] || 'Suami').trim().toLowerCase();

      if (
        (rTicker === tickerFull || rTicker === rawTicker) &&
        rSek === sekuritas &&
        rPemilik === pemilik.toLowerCase()
      ) {
        const qtyLama = Number(data[i][4]) || 0;
        const avgLama = Number(data[i][5]) || 0;
        const mataUang = String(data[i][3] || (pasar === 'US' ? 'USD' : 'IDR')).toUpperCase();

        if (qtyJual > qtyLama) {
          throw new Error(`Qty jual (${qtyJual} lbr) melebihi kepemilikan (${qtyLama} lbr).`);
        }

        const sisaQty = qtyLama - qtyJual;
        const kurs = mataUang === 'USD' ? kursUSD : 1;
        const realizedPL = (hargaJual - avgLama) * qtyJual * kurs;

        if (sisaQty <= 0) {
          sh.deleteRow(i + 1);
        } else {
          sh.getRange(i + 1, 5).setValue(sisaQty);
          // avgLama tetap sama saat jual sebagian
        }

        appendLogSaham_(ss, {
          tipe: 'JUAL',
          pasar: pasar,
          ticker: rTicker,
          sekuritas: sekuritas,
          pemilik: pemilik,
          qty: qtyJual,
          harga: hargaJual,
          avgSaatTransaksi: avgLama,
          realizedPL: realizedPL,
        });

        SpreadsheetApp.flush();
        return getDashboardData();
      }
    }

    throw new Error('Posisi saham tidak ditemukan di Portofolio_Saham.');
  } finally {
    lock.releaseLock();
  }
}

function simpanDompetWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_DOMPET);
  if (!sheet) throw new Error('Tab Dompet tidak ditemukan');

  const kode = (payload.kode || '').toString().trim().toLowerCase().replace(/\s+/g, '_');
  const nama = (payload.nama || '').toString().trim() || kode.toUpperCase();
  const saldoAwal = Number(payload.saldoAwal) || 0;

  if (!kode) throw new Error('Kode dompet wajib diisi');

  const listDompet = getDaftarDompetKode();
  if (listDompet.includes(kode)) {
    throw new Error(`Dompet dengan kode "${kode}" sudah terdaftar.`);
  }

  const nextRow = sheet.getLastRow() + 1;
  const rumusSaldoAkhir = `=C${nextRow} + SUMIFS(Transaksi!$E:$E; Transaksi!$G:$G; A${nextRow}; Transaksi!$D:$D; "MASUK") - SUMIFS(Transaksi!$E:$E; Transaksi!$G:$G; A${nextRow}; Transaksi!$D:$D; "KELUAR")`;

  sheet.getRange(nextRow, 1, 1, 4).setValues([[kode, nama, saldoAwal, rumusSaldoAkhir]]);

  return getDashboardData();
}

function updateDompetWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_DOMPET);
  if (!sheet) throw new Error('Tab Dompet tidak ditemukan');

  const kodeLama = String(payload.kodeLama || payload.kode || '')
    .trim()
    .toLowerCase();
  const namaBaru = String(payload.nama || payload.Nama_Dompet || '').trim();

  if (!kodeLama) throw new Error('Kode dompet wajib ada.');
  if (!namaBaru) throw new Error('Nama dompet wajib diisi.');

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const kodeRow = String(data[i][0] || '')
      .trim()
      .toLowerCase();
    if (kodeRow === kodeLama) {
      const rowNum = i + 1;
      const existingSaldoAwal = Number(data[i][2]) || 0;
      const rawSaldoAwal =
        payload.saldoAwal ?? payload.Saldo_Awal ?? payload.saldo_awal;

      let saldoAwalBaru = existingSaldoAwal;
      if (rawSaldoAwal !== undefined && rawSaldoAwal !== null && rawSaldoAwal !== '') {
        const parsed = Number(String(rawSaldoAwal).trim().replace(',', '.'));
        if (!Number.isFinite(parsed)) {
          throw new Error('Saldo awal tidak valid.');
        }
        saldoAwalBaru = parsed;
      }

      sheet.getRange(rowNum, 2).setValue(namaBaru);
      sheet.getRange(rowNum, 3).setValue(saldoAwalBaru);
      SpreadsheetApp.flush();
      return getDashboardData();
    }
  }

  throw new Error(`Dompet "${kodeLama}" tidak ditemukan.`);
}

function hapusDompetWeb(kode) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_DOMPET);
  if (!sheet) throw new Error('Tab Dompet tidak ditemukan');

  const target = String(kode || '')
    .trim()
    .toLowerCase();
  if (!target) throw new Error('Kode dompet wajib ada.');

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const kodeRow = String(data[i][0] || '')
      .trim()
      .toLowerCase();
    if (kodeRow === target) {
      sheet.deleteRow(i + 1);
      return getDashboardData();
    }
  }

  throw new Error(`Dompet "${target}" tidak ditemukan.`);
}

function getSummaryPerhiasan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERHIASAN);
  if (!sheet) return { list: [], totalNilai: 0 };

  const data = sheet.getDataRange().getValues();
  let totalNilai = 0;
  const list = [];

  for (let i = 1; i < data.length; i++) {
    const id = data[i][0] ? data[i][0].toString() : '';
    if (!id) continue;

    const jenis = (data[i][1] || 'Lainnya').toString();
    const nama = (data[i][2] || '-').toString();
    const qty = (data[i][3] !== '' && data[i][3] !== null) ? data[i][3].toString() : '1';
    const hargaBeli = Number(data[i][4]) || 0;
    const tglCell = data[i][5];
    const tanggalBeli = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'yyyy-MM-dd')
      : (tglCell || '').toString().substring(0, 10);
    const pemilik = (data[i][6] || 'Istri').toString().trim();

    totalNilai += hargaBeli;
    list.push({ id, jenis, nama, qty, hargaBeli, tanggalBeli, pemilik });
  }
  return { list, totalNilai };
}

function simpanPerhiasanWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERHIASAN);
  if (!sheet) throw new Error('Tab Perhiasan tidak ditemukan. Buat tab "Perhiasan" terlebih dahulu.');

  const jenis = (payload.jenis || 'Emas Antam').toString().trim();
  const nama = (payload.nama || '').toString().trim();
  const qty = (payload.qty || '1').toString().trim();
  const hargaBeli = Number(payload.hargaBeli) || 0;
  const tanggalBeli = payload.tanggalBeli || formatTanggalShort(new Date());
  const pemilik = (payload.pemilik || 'Istri').toString().trim();

  if (!nama) throw new Error('Nama / keterangan perhiasan wajib diisi');
  if (hargaBeli <= 0) throw new Error('Harga beli harus lebih dari 0');

  const id = 'EM-' + Date.now().toString().slice(-6);
  sheet.appendRow([id, jenis, nama, qty, hargaBeli, tanggalBeli, pemilik]);

  return getDashboardData();
}

// ==========================================
// SOFT DELETE (SIMPAN KE RIWAYAT_HAPUS)
// ==========================================
function hapusDataWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const riwayatSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
  if (!riwayatSheet) throw new Error('Tab Riwayat_Hapus tidak ditemukan. Buat tab "Riwayat_Hapus" terlebih dahulu.');

  const sumber = payload.sumber;
  const idHapus = 'DEL-' + Date.now().toString().slice(-6);
  const waktuHapus = formatTanggal(new Date());
  const dihapusOleh = payload.oleh || 'Suami';

  if (sumber === 'Transaksi') {
    const txId = (payload.id || '').toString();
    const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
    const txData = txSheet.getDataRange().getValues();
    const deletedRows = [];
    let label = txId;

    for (let i = txData.length - 1; i >= 1; i--) {
      if ((txData[i][0] || '').toString() === txId) {
        const rowCopy = txData[i].slice();
        if (rowCopy[1] instanceof Date) rowCopy[1] = formatTanggal(rowCopy[1]);
        deletedRows.unshift(rowCopy);
        label = `${txData[i][5] || '-'} (${formatRupiah(Number(txData[i][4]) || 0)})`;
        txSheet.deleteRow(i + 1);
      }
    }

    if (deletedRows.length === 0) throw new Error('Transaksi tidak ditemukan.');

    const detailRows = [];
    const detailSheet = ss.getSheetByName(SHEET_DETAIL);
    if (detailSheet) {
      const dData = detailSheet.getDataRange().getValues();
      for (let i = dData.length - 1; i >= 1; i--) {
        if ((dData[i][0] || '').toString() === txId) {
          detailRows.unshift(dData[i].slice());
          detailSheet.deleteRow(i + 1);
        }
      }
    }

    const snapshot = { rows: deletedRows, details: detailRows };
    riwayatSheet.appendRow([idHapus, waktuHapus, SHEET_TRANSAKSI, label, JSON.stringify(snapshot), dihapusOleh]);

  } else if (sumber === 'Portofolio_Saham') {
    const ticker = (payload.ticker || '').toString().trim().toUpperCase();
    const sekuritas = (payload.sekuritas || '').toString().trim().toUpperCase();
    const pemilik = (payload.pemilik || 'Suami').toString().trim().toLowerCase();

    const sSheet = ss.getSheetByName(SHEET_SAHAM);
    const sData = sSheet.getDataRange().getValues();
    let foundIdx = -1;

    for (let i = 1; i < sData.length; i++) {
      const rowTicker = (sData[i][0] || '').toString().trim().toUpperCase();
      const rowSek = (sData[i][10] || '').toString().trim().toUpperCase();
      const rowPem = (sData[i][11] || 'Suami').toString().trim().toLowerCase();
      if (rowTicker === ticker && rowSek === sekuritas && rowPem === pemilik) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx === -1) throw new Error('Data saham tidak ditemukan.');

    const rowValues = sSheet.getRange(foundIdx + 1, 1, 1, 12).getValues()[0];
    const label = `${ticker} [${sekuritas}] (${rowValues[4]} lbr - ${rowValues[11] || 'Suami'})`;
    const snapshot = { row: rowValues };

    sSheet.deleteRow(foundIdx + 1);
    riwayatSheet.appendRow([idHapus, waktuHapus, SHEET_SAHAM, label, JSON.stringify(snapshot), dihapusOleh]);

  } else if (sumber === 'Perhiasan') {
    const prId = (payload.id || '').toString();
    const pSheet = ss.getSheetByName(SHEET_PERHIASAN);
    const pData = pSheet.getDataRange().getValues();
    let foundIdx = -1;

    for (let i = 1; i < pData.length; i++) {
      if ((pData[i][0] || '').toString() === prId) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx === -1) throw new Error('Data perhiasan tidak ditemukan.');

    const rowCopy = pData[foundIdx].slice();
    if (rowCopy[5] instanceof Date) rowCopy[5] = formatTanggalShort(rowCopy[5]);
    const label = `${rowCopy[2]} [${rowCopy[1]}] (${formatRupiah(Number(rowCopy[4]) || 0)})`;
    const snapshot = { row: rowCopy };

    pSheet.deleteRow(foundIdx + 1);
    riwayatSheet.appendRow([idHapus, waktuHapus, SHEET_PERHIASAN, label, JSON.stringify(snapshot), dihapusOleh]);
  } else {
    throw new Error('Sumber data tidak valid.');
  }

  return getDashboardData();
}

// Update / Edit Transaksi yang sudah ada dari Web App
function updateTransaksiWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
  if (!sheet) throw new Error('Tab Transaksi tidak ditemukan.');

  const txId = (payload.id || '').toString();
  const tipe = payload.tipe;
  const nominal = Number(payload.nominal) || 0;
  const aktor = payload.aktor || 'Suami';

  if (!txId) throw new Error('ID transaksi tidak ditemukan.');
  if (nominal <= 0) throw new Error('Nominal harus lebih dari 0.');

  const data = sheet.getDataRange().getValues();
  let tanggalLama = formatTanggal(new Date());
  let found = false;

  for (let i = data.length - 1; i >= 1; i--) {
    if ((data[i][0] || '').toString() === txId) {
      const tglCell = data[i][1];
      tanggalLama = tglCell instanceof Date ? formatTanggal(tglCell) : tglCell.toString();
      sheet.deleteRow(i + 1);
      found = true;
    }
  }

  if (!found) throw new Error('Transaksi tidak ditemukan untuk diedit.');

  const detailSheet = ss.getSheetByName(SHEET_DETAIL);
  if (detailSheet) {
    const dData = detailSheet.getDataRange().getValues();
    for (let i = dData.length - 1; i >= 1; i--) {
      if ((dData[i][0] || '').toString() === txId) {
        detailSheet.deleteRow(i + 1);
      }
    }
  }

  if (tipe === 'TRANSFER') {
    const asal = (payload.dompet || '').toLowerCase();
    const tujuan = (payload.dompetTujuan || '').toLowerCase();
    if (!asal || !tujuan || asal === tujuan) {
      throw new Error('Dompet asal dan tujuan harus berbeda');
    }
    sheet.appendRow([txId, tanggalLama, aktor, 'KELUAR', nominal, `Transfer ke ${tujuan.toUpperCase()}`, asal, 'Transfer']);
    sheet.appendRow([txId, tanggalLama, aktor, 'MASUK', nominal, `Transfer dari ${asal.toUpperCase()}`, tujuan, 'Transfer']);
  } else {
    const ket = (payload.ket || '').trim() || (tipe === 'MASUK' ? 'Pemasukan' : 'Pengeluaran');
    const dompet = (payload.dompet || '').toLowerCase();
    const kategori = payload.kategoriManual || deteksiKategori(ket, tipe);
    sheet.appendRow([txId, tanggalLama, aktor, tipe, nominal, ket, dompet, kategori]);

    if (payload.items && payload.items.length > 0 && detailSheet) {
      const rows = payload.items.map(it => [txId, it.nama, Number(it.harga) || 0]);
      detailSheet.getRange(detailSheet.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
    }
  }

  return getDashboardData();
}

// ==========================================
// RIWAYAT HAPUS & RESTORE
// ==========================================
function getRiwayatHapus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
  if (!sheet) return [];

  const data = sheet.getDataRange().getValues();
  const list = [];
  for (let i = data.length - 1; i >= 1; i--) {
    const id = (data[i][0] || '').toString();
    if (!id) continue;
    const waktu = data[i][1] instanceof Date ? formatTanggal(data[i][1]) : (data[i][1] || '').toString();
    list.push({
      id: id,
      waktu: waktu,
      sumber: (data[i][2] || '').toString(),
      label: (data[i][3] || '').toString(),
      oleh: (data[i][5] || 'WebApp').toString()
    });
  }
  return list;
}

function restoreDataWeb(idHapus) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses pemulihan lain. Coba beberapa detik lagi.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const rSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
    if (!rSheet) throw new Error('Tab Riwayat_Hapus tidak ditemukan.');

    const data = rSheet.getDataRange().getValues();
    let foundIdx = -1;
    for (let i = 1; i < data.length; i++) {
      if ((data[i][0] || '').toString() === idHapus) {
        foundIdx = i;
        break;
      }
    }
    if (foundIdx === -1) throw new Error('Data riwayat hapus tidak ditemukan.');

    const sumber = (data[foundIdx][2] || '').toString();
    const jsonStr = (data[foundIdx][4] || '').toString();
    const snapshot = JSON.parse(jsonStr || '{}');

    if (sumber === SHEET_TRANSAKSI) {
      const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
      if (snapshot.rows && snapshot.rows.length > 0) {
        snapshot.rows.forEach(row => txSheet.appendRow(row));
      }
      if (snapshot.details && snapshot.details.length > 0) {
        const detailSheet = ss.getSheetByName(SHEET_DETAIL);
        if (detailSheet) {
          snapshot.details.forEach(row => detailSheet.appendRow(row));
        }
      }
    } else if (sumber === SHEET_SAHAM) {
      const sSheet = ss.getSheetByName(SHEET_SAHAM);
      if (snapshot.row) {
        sSheet.appendRow(snapshot.row);
      }
    } else if (sumber === SHEET_PERHIASAN) {
      const pSheet = ss.getSheetByName(SHEET_PERHIASAN);
      if (snapshot.row) {
        pSheet.appendRow(snapshot.row);
      }
    } else if (sumber === SHEET_TABUNGAN) {
  const tSheet = ss.getSheetByName(SHEET_TABUNGAN);
  if (!tSheet) throw new Error('Tab Tabungan tidak ditemukan.');
  if (!Array.isArray(snapshot.row) || snapshot.row.length === 0) {
    throw new Error('Snapshot data tabungan tidak valid.');
  }
  tSheet.appendRow(snapshot.row);
}
     else if (sumber === SHEET_CICILAN) {
      const cSheet = ss.getSheetByName(SHEET_CICILAN);
      if (!cSheet) throw new Error('Tab Cicilan tidak ditemukan.');
      if (!Array.isArray(snapshot.row) || snapshot.row.length === 0) {
        throw new Error('Snapshot data cicilan tidak valid.');
      }

      const rowCopy = snapshot.row.slice();
      // Jaga kolom ke-11 (lastPaid / YYYY-MM) tetap sebagai teks agar tidak jadi Date
      if (rowCopy[10] instanceof Date) {
        rowCopy[10] = Utilities.formatDate(rowCopy[10], 'Asia/Jakarta', 'yyyy-MM');
      }
      if (rowCopy[10]) {
        rowCopy[10] = "'" + String(rowCopy[10]).replace(/^'/, '').trim();
      }

      cSheet.appendRow(rowCopy);
    } else {
      throw new Error('Sumber data tidak dikenali: ' + sumber);
    }

    rSheet.deleteRow(foundIdx + 1);
    SpreadsheetApp.flush();

    return {
      dashboard: getDashboardData(),
      riwayat: getRiwayatHapus()
    };
  } finally {
    lock.releaseLock();
  }
}

function hapusPermanenWeb(idHapus) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
  if (!rSheet) throw new Error('Tab Riwayat_Hapus tidak ditemukan.');

  const data = rSheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if ((data[i][0] || '').toString() === idHapus) {
      rSheet.deleteRow(i + 1);
      break;
    }
  }
  return getRiwayatHapus();
}

// ==========================================
// TAHAP 5: SCAN STRUK BELANJA (GEMINI VISION)
// ==========================================
function scanStrukWeb(base64Data, mimeType) {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === 'MASUKKAN_API_KEY_GEMINI_KAMU') {
    throw new Error('GEMINI_API_KEY belum diisi di Code.gs');
  }
  if (!base64Data) {
    throw new Error('Gambar struk kosong.');
  }

  const prompt = [
    'Kamu adalah asisten pembaca struk belanja Indonesia.',
    'Ekstrak data dari gambar struk ini dan kembalikan HANYA JSON murni (tanpa markdown, tanpa ```json, tanpa teks tambahan) dengan format:',
    '{"toko":"Nama Toko/Minimarket","total":125000,"items":[{"nama":"Nama Barang","harga":15000}]}',
    'Aturan penting:',
    '- Semua angka (total dan harga) harus berupa integer Rupiah tanpa titik, koma, atau "Rp".',
    '- Jika ada kuantitas (misal 2x), masukkan total harga baris tersebut pada field "harga".',
    '- Abaikan baris subtotal, diskon jika tidak jelas, tunai, dan kembalian.',
    '- Jika nama toko tidak terlihat, isi "Transaksi".'
  ].join('\n');




  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType || 'image/jpeg',
              data: base64Data
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  let res, code, body;

  for (let i = 0; i < models.length; i++) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent?key=' + GEMINI_API_KEY;
    res = UrlFetchApp.fetch(url, options);
    code = res.getResponseCode();
    body = res.getContentText();
    if (code === 200) break;
    if (code !== 503 && code !== 429 && code !== 404) break;
  }

  if (code !== 200) {
    throw new Error('Gagal membaca struk (HTTP ' + code + '): ' + body);
  }

  const json = JSON.parse(body);
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const textPart = parts.find(p => p.text);
  const text = textPart ? textPart.text : '';

  if (!text) {
    throw new Error('Respons AI kosong atau format berbeda: ' + body.substring(0, 300));
  }

  const cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleanText);
  } catch (e) {
    throw new Error('Format JSON dari AI tidak valid: ' + cleanText.substring(0, 200));
  }

}

// ==========================================
// FITUR CICILAN (SUMMARY, TAMBAH, BAYAR, HAPUS)
// ==========================================
function getSummaryCicilan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CICILAN);
  if (!sheet) return { list: [], totalSisaUtang: 0, kewajibanBulanIni: 0, jumlahAktif: 0, jumlahLunas: 0 };

  const data = sheet.getDataRange().getValues();
  const bulanIni = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  const list = [];
  let totalSisaUtang = 0;
  let kewajibanBulanIni = 0;
  let jumlahAktif = 0;
  let jumlahLunas = 0;

  for (let i = 1; i < data.length; i++) {
    const id = (data[i][0] || '').toString().trim();
    if (!id) continue;

    const nama = (data[i][1] || '-').toString();
    const totalUtang = Number(data[i][2]) || 0;
    const perBulan = Number(data[i][3]) || 0;
    const tenor = Number(data[i][4]) || 1;
    const terbayar = Number(data[i][5]) || 0;
    const jatuhTempo = Number(data[i][6]) || 1;
    const dompet = (data[i][7] || '').toString().toLowerCase();
    const pemilik = (data[i][8] || 'Berdua').toString();
    const status = terbayar >= tenor ? 'LUNAS' : ((data[i][9] || 'AKTIF').toString().toUpperCase());
    const lastPaid = (data[i][10] || '').toString().substring(0, 7);

    const sisaBulan = Math.max(0, tenor - terbayar);
    const sisaUtang = status === 'LUNAS' ? 0 : Math.max(0, totalUtang - (terbayar * perBulan));
    const sudahBayarBulanIni = lastPaid === bulanIni;

    if (status === 'LUNAS') {
      jumlahLunas++;
    } else {
      jumlahAktif++;
      totalSisaUtang += sisaUtang;
      kewajibanBulanIni += perBulan;
    }

    list.push({
      id, nama, totalUtang, perBulan, tenor, terbayar,
      sisaBulan, sisaUtang, jatuhTempo, dompet, pemilik,
      status, lastPaid, sudahBayarBulanIni
    });
  }

  return { list, totalSisaUtang, kewajibanBulanIni, jumlahAktif, jumlahLunas };
}

function simpanCicilanWeb(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_CICILAN);
  if (!sheet) throw new Error('Tab "Cicilan" tidak ditemukan di Google Sheets.');

  const nama = (payload.nama || '').toString().trim();
  const perBulan = Number(payload.perBulan) || 0;
  const tenor = Number(payload.tenor) || 0;
  const terbayar = Number(payload.terbayar) || 0;
  const totalUtang = Number(payload.totalUtang) || (perBulan * tenor);
  const jatuhTempo = Math.min(31, Math.max(1, Number(payload.jatuhTempo) || 1));
  const dompet = (payload.dompet || '').toString().toLowerCase();
  const pemilik = (payload.pemilik || 'Berdua').toString();

  if (!nama || perBulan <= 0 || tenor <= 0) {
    throw new Error('Lengkapi nama cicilan, nominal per bulan, dan tenor dengan benar.');
  }

  const id = 'CC-' + Date.now().toString().slice(-6);
  const status = terbayar >= tenor ? 'LUNAS' : 'AKTIF';
  sheet.appendRow([id, nama, totalUtang, perBulan, tenor, terbayar, jatuhTempo, dompet, pemilik, status, '']);

  return getDashboardData();
}

function bayarCicilanWeb(payload) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses pembayaran lain. Coba beberapa detik lagi.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const cSheet = ss.getSheetByName(SHEET_CICILAN);
    const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
    if (!cSheet || !txSheet) {
      throw new Error('Tab Cicilan atau Transaksi tidak ditemukan.');
    }

    const idCicilan = String(payload.id || payload.cicilanId || '').trim();
    const dompetOverride = String(payload.dompet || '').trim().toLowerCase();
    const nominalInput = Number(payload.nominal) || 0;
    const aktor = String(payload.aktor || '').trim();
    const rawPeriode = String(
      payload.periode || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM')
    ).trim().substring(0, 7);

    if (!idCicilan) throw new Error('ID cicilan tidak valid.');

    // Idempotency key: pakai dari payload jika ada, fallback ke kombinasi aman
    const idemKey = String(payload.idempotencyKey || payload.requestId || '').trim();
    const cache = CacheService.getScriptCache();
    const cacheKey = idemKey ? 'PAY_CC_' + idemKey : '';

    if (cacheKey && cache.get(cacheKey)) {
      return getDashboardData();
    }

    const data = cSheet.getDataRange().getValues();
    let foundRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === idCicilan) {
        foundRow = i + 1;
        break;
      }
    }
    if (foundRow === -1) throw new Error('Data cicilan tidak ditemukan.');

    const row = cSheet.getRange(foundRow, 1, 1, 11).getValues()[0];
    const nama = String(row[1] || '-');
    const perBulanDefault = Number(row[3]) || 0;
    const tenor = Math.max(1, Number(row[4]) || 1);
    const terbayarLama = Math.max(0, Number(row[5]) || 0);
    const sisaTenor = Math.max(0, tenor - terbayarLama);

    if (sisaTenor <= 0) throw new Error('Cicilan ini sudah lunas.');

    const jumlahBulan = Math.min(
      sisaTenor,
      Math.max(1, parseInt(payload.jumlahBulan, 10) || 1)
    );
    const totalBayar = nominalInput > 0 ? nominalInput : (perBulanDefault * jumlahBulan);
    const terbayarBaru = terbayarLama + jumlahBulan;
    const dompet = dompetOverride || String(row[7] || '').toLowerCase();
    const pemilik = aktor || String(row[8] || 'Berdua');
    const statusBaru = terbayarBaru >= tenor ? 'LUNAS' : 'AKTIF';

    if (totalBayar <= 0) throw new Error('Nominal bayar harus lebih dari 0.');
    if (!dompet) throw new Error('Pilih dompet sumber terlebih dahulu.');

    let periodeAkhir = rawPeriode;
    const matchYm = rawPeriode.match(/^(\d{4})-(\d{2})$/);
    if (matchYm && jumlahBulan > 1) {
      const dtAkhir = new Date(
        Number(matchYm[1]),
        Number(matchYm[2]) - 1 + (jumlahBulan - 1),
        1
      );
      periodeAkhir = Utilities.formatDate(dtAkhir, 'Asia/Jakarta', 'yyyy-MM');
    }

    // Update tab Cicilan (paksa periode jadi teks agar tidak berubah jadi Date)
    cSheet.getRange(foundRow, 6).setValue(terbayarBaru);
    cSheet.getRange(foundRow, 10).setValue(statusBaru);
    cSheet.getRange(foundRow, 11).setValue("'" + periodeAkhir);

    // Catat 1 transaksi pengeluaran total dengan ID unik
    const suffix = Utilities.getUuid().slice(0, 4).toUpperCase();
    const txId = 'TX-' + Date.now().toString().slice(-6) + '-' + suffix;
    const tanggal = formatTanggal(new Date());
    const labelPeriode = jumlahBulan > 1 ? `${rawPeriode} s/d ${periodeAkhir}` : rawPeriode;
    const labelTermin = jumlahBulan > 1
      ? `${terbayarLama + 1}-${terbayarBaru}/${tenor}`
      : `${terbayarBaru}/${tenor}`;
    const ket = `Bayar Cicilan: ${nama} (${labelTermin}, ${jumlahBulan} bln) [${labelPeriode}]`;

    txSheet.appendRow([txId, tanggal, pemilik, 'KELUAR', totalBayar, ket, dompet, 'Tagihan & Rutin']);

    // Simpan jejak idempotency selama 10 menit (maksimum TTL CacheService)
    if (cacheKey) {
      cache.put(cacheKey, txId, 600);
    }

    SpreadsheetApp.flush();
    return getDashboardData();
  } finally {
    lock.releaseLock();
  }
}

function hapusCicilanWeb(idCicilan) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cSheet = ss.getSheetByName(SHEET_CICILAN);
  const rSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
  if (!cSheet) throw new Error('Tab Cicilan tidak ditemukan.');

  const data = cSheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if ((data[i][0] || '').toString() === idCicilan) {
      const rowCopy = data[i].slice();
      if (rSheet) {
        const idHapus = 'DEL-' + Date.now().toString().slice(-6);
        const label = `Cicilan: ${rowCopy[1]} (${formatRupiah(Number(rowCopy[3]) || 0)}/bln)`;
        rSheet.appendRow([idHapus, formatTanggal(new Date()), SHEET_CICILAN, label, JSON.stringify({ row: rowCopy }), 'WebApp']);
      }
      cSheet.deleteRow(i + 1);
      return getDashboardData();
    }
  }
  throw new Error('Data cicilan tidak ditemukan.');
}

// ==========================================
// NOTIFIKASI EMAIL (MAKSIMAL 2 EMAIL / BULAN)
// ==========================================
const EMAIL_TUJUAN = 'gusrarifqi@gmail.com'; // Ganti dengan email kamu (bisa pisah koma untuk tambah email istri)
const MAKS_EMAIL_PER_BULAN = 2;

function cekDanKirimEmail(subject, htmlBody) {
  const props = PropertiesService.getScriptProperties();
  const bulanIni = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  const savedBulan = props.getProperty('EMAIL_BULAN');
  let jumlahTerkirim = Number(props.getProperty('EMAIL_COUNT')) || 0;

  // Reset hitungan otomatis jika sudah ganti bulan
  if (savedBulan !== bulanIni) {
    jumlahTerkirim = 0;
    props.setProperty('EMAIL_BULAN', bulanIni);
  }

  // Stop jika sudah mencapai batas 2 email bulan ini
  if (jumlahTerkirim >= MAKS_EMAIL_PER_BULAN) {
    Logger.log(`Kuota email bulan ${bulanIni} sudah habis (${jumlahTerkirim}/${MAKS_EMAIL_PER_BULAN}).`);
    return false;
  }

  MailApp.sendEmail({
    to: EMAIL_TUJUAN,
    subject: subject,
    htmlBody: htmlBody
  });

  props.setProperty('EMAIL_COUNT', String(jumlahTerkirim + 1));
  Logger.log(`Email terkirim (${jumlahTerkirim + 1}/${MAKS_EMAIL_PER_BULAN}): ${subject}`);
  return true;
}

// EMAIL 1: Pengingat Cicilan (misal dijalankan tiap tgl 25 / atau via trigger harian H-3)
function kirimPengingatCicilanEmail() {
  const cc = getSummaryCicilan();
  const belumBayar = cc.list.filter(item => item.status !== 'LUNAS' && !item.sudahBayarBulanIni);
  if (belumBayar.length === 0) return;

  const totalKewajiban = belumBayar.reduce((sum, item) => sum + item.perBulan, 0);
  const rowsHtml = belumBayar.map(item => `
    <tr>
      <td style="padding:8px; border-bottom:1px solid #eee;">${item.nama}</td>
      <td style="padding:8px; border-bottom:1px solid #eee; text-align:center;">Tgl ${item.jatuhTempo}</td>
      <td style="padding:8px; border-bottom:1px solid #eee; text-align:right; font-weight:bold;">${formatRupiah(item.perBulan)}</td>
    </tr>
  `).join('');

  const html = `
    <div style="font-family:Arial, sans-serif; color:#1f2937; max-width:520px; margin:0 auto;">
      <h2 style="color:#1d4ed8;">Pengingat Cicilan Bulan Ini</h2>
      <p>Halo, ada <b>${belumBayar.length} cicilan aktif</b> yang belum dibayar bulan ini:</p>
      <table style="width:100%; border-collapse:collapse; margin:12px 0; font-size:14px;">
        <thead>
          <tr style="background:#f3f4f6; text-align:left;">
            <th style="padding:8px;">Cicilan</th>
            <th style="padding:8px; text-align:center;">Jatuh Tempo</th>
            <th style="padding:8px; text-align:right;">Nominal</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="font-size:15px;">Total yang perlu disiapkan: <b>${formatRupiah(totalKewajiban)}</b></p>
      <p style="font-size:12px; color:#6b7280;">Email otomatis dari Sistem Keuangan Keluarga.</p>
    </div>
  `;

  cekDanKirimEmail('Pengingat Cicilan Belum Dibayar - Keuangan Keluarga', html);
}

// EMAIL 2: Laporan Ringkasan Keuangan Bulanan
function kirimLaporanBulananEmail() {
  const data = getDashboardData();
  const bulanIni = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  let masuk = 0, keluar = 0;

  data.txList.forEach(t => {
    const idStr = (t.id || '').toString().toUpperCase();
    const isTf = idStr.startsWith('TF-');
    if (isTf || t.bulan !== bulanIni) return;
    if (t.tipe === 'MASUK') masuk += Number(t.nominal) || 0;
    if (t.tipe === 'KELUAR') keluar += Number(t.nominal) || 0;
  });

  const selisih = masuk - keluar;
  const html = `
    <div style="font-family:Arial, sans-serif; color:#1f2937; max-width:520px; margin:0 auto;">
      <h2 style="color:#1d4ed8;">Laporan Keuangan Bulanan (${bulanIni})</h2>
      <div style="background:#f9fafb; border:1px solid #e5e7eb; border-radius:10px; padding:14px; margin:12px 0;">
        <p style="margin:6px 0;"><b>Total Kekayaan:</b> ${formatRupiah(data.totalKekayaan)}</p>
        <p style="margin:6px 0;">Saldo Bank: ${formatRupiah(data.totalSaldoBank)} | Saham: ${formatRupiah(data.saham.totalNilai)} | Perhiasan: ${formatRupiah(data.perhiasan.totalNilai)}</p>
      </div>
      <div style="background:#f9fafb; border:1px solid #e5e7eb; border-radius:10px; padding:14px; margin:12px 0;">
        <p style="margin:6px 0; color:#059669;"><b>Pemasukan Bulan Ini:</b> ${formatRupiah(masuk)}</p>
        <p style="margin:6px 0; color:#dc2626;"><b>Pengeluaran Bulan Ini:</b> ${formatRupiah(keluar)}</p>
        <p style="margin:6px 0;"><b>Selisih:</b> ${formatRupiah(selisih)}</p>
      </div>
      <p style="font-size:12px; color:#6b7280;">Email otomatis dari Sistem Keuangan Keluarga (Maks. 2 email/bulan).</p>
    </div>
  `;

  cekDanKirimEmail(`Laporan Keuangan ${bulanIni} - Keuangan Keluarga`, html);
}

// ==========================================
// RIWAYAT NILAI SAHAM HARIAN -> MINGGUAN
// ==========================================
function catatRiwayatSahamHarian() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('Riwayat_Saham');
  if (!sheet) {
    sheet = ss.insertSheet('Riwayat_Saham');
    sheet.appendRow(['Tanggal', 'Total_Nilai_Saham']);
  }

  const data = getDashboardData(); // Menggunakan fungsi yang sudah ada
  const totalSaham = Number(data.saham && data.saham.totalNilai) || 0;
  const today = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const tgl = rows[i][0] instanceof Date
      ? Utilities.formatDate(rows[i][0], 'Asia/Jakarta', 'yyyy-MM-dd')
      : String(rows[i][0]);
    if (tgl === today) {
      sheet.getRange(i + 1, 2).setValue(totalSaham);
      return;
    }
  }
  sheet.appendRow([today, totalSaham]);
}

function getRiwayatSahamMingguan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Riwayat_Saham');
  if (!sheet) return [];

  const rows = sheet.getDataRange().getValues();
  const mapHarian = {};

  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][0]) continue;
    const tglStr = rows[i][0] instanceof Date
      ? Utilities.formatDate(rows[i][0], 'Asia/Jakarta', 'yyyy-MM-dd')
      : String(rows[i][0]).trim();

    const nilai = Math.round(Number(rows[i][1]) || 0);
    // Abaikan baris yang nilainya 0 agar tidak merusak grafik & selisih
    if (nilai <= 0) continue;

    // Jika ada tanggal kembar, ambil nilai terbaru
    mapHarian[tglStr] = {
      tanggal: tglStr,
      nilai: nilai
    };
  }

  const harian = Object.values(mapHarian).sort((a, b) => a.tanggal.localeCompare(b.tanggal));

  const mingguanMap = {};
  harian.forEach((item, idx) => {
    const isFirstDay = idx === 0;
    const prev = isFirstDay ? item.nilai : harian[idx - 1].nilai;
    const selisih = isFirstDay ? 0 : item.nilai - prev;

    const d = new Date(item.tanggal + 'T00:00:00');
    const day = d.getDay() || 7;
    const monday = new Date(d);
    monday.setDate(d.getDate() - day + 1);
    const weekKey = Utilities.formatDate(monday, 'Asia/Jakarta', 'yyyy-MM-dd');
    const weekLabel = 'Mg ' + Utilities.formatDate(monday, 'Asia/Jakarta', 'dd MMM');

    if (!mingguanMap[weekKey]) {
      mingguanMap[weekKey] = {
        key: weekKey,
        label: weekLabel,
        nilaiAkhir: item.nilai,
        harian: []
      };
    }

    mingguanMap[weekKey].nilaiAkhir = item.nilai;
    mingguanMap[weekKey].harian.push({
      tanggal: item.tanggal,
      isFirstDay: isFirstDay,
      nilaiAwal: prev,
      nilaiAkhir: item.nilai,
      selisih: selisih
    });
  });

  return Object.values(mingguanMap).slice(-8);
}

// ==========================================
// FITUR BUDGET BULANAN (KONSEP 1: VIRTUAL)
// ==========================================
function getBudgetSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Budget');
  if (!sh) {
    sh = ss.insertSheet('Budget');
    sh.appendRow(['Kategori', 'Limit Bulanan', 'Updated']);
  }
  return sh;
}

function getBudgetListWeb() {
  const sh = getBudgetSheet();
  const rows = sh.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const kat = String(rows[i][0] || '').trim();
    const limit = Number(rows[i][1]) || 0;
    if (kat && limit > 0) list.push({ kategori: kat, limit: limit });
  }
  return list;
}

function simpanBudgetWeb(payload) {
  const sh = getBudgetSheet();
  const kat = String(payload.kategori || '').trim();
  const limit = Number(payload.limit) || 0;
  if (!kat || limit <= 0) throw new Error('Kategori dan nominal limit wajib diisi.');

  const rows = sh.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim().toLowerCase() === kat.toLowerCase()) {
      foundRow = i + 1;
      break;
    }
  }
  const now = new Date();
  if (foundRow > 0) {
    sh.getRange(foundRow, 2).setValue(limit);
    sh.getRange(foundRow, 3).setValue(now);
  } else {
    sh.appendRow([kat, limit, now]);
  }
  return getBudgetListWeb();
}

function hapusBudgetWeb(kategori) {
  const sh = getBudgetSheet();
  const target = String(kategori || '').trim().toLowerCase();
  const rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0] || '').trim().toLowerCase() === target) {
      sh.deleteRow(i + 1);
      break;
    }
  }
  return getBudgetListWeb();
}

// ==========================================
// FITUR TARGET MENABUNG (TABUNGAN VIRTUAL)
// ==========================================
function getTabunganSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Tabungan');
  if (!sh) {
    sh = ss.insertSheet('Tabungan');
    sh.appendRow(['ID', 'Nama Target', 'Nominal Target', 'Terkumpul', 'Target Tanggal', 'Pemilik', 'Status', 'Updated']);
  }
  return sh;
}

function getTabunganListWeb() {
  const sh = getTabunganSheet();
  const rows = sh.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const id = String(rows[i][0] || '').trim();
    if (!id) continue;
    const nama = String(rows[i][1] || '-').trim();
    const target = Number(rows[i][2]) || 0;
    const terkumpul = Number(rows[i][3]) || 0;
    const tglCell = rows[i][4];
    const targetTanggal = tglCell instanceof Date
      ? Utilities.formatDate(tglCell, 'Asia/Jakarta', 'yyyy-MM-dd')
      : String(tglCell || '').trim().substring(0, 10);
    const pemilik = String(rows[i][5] || 'Berdua').trim();
    const status = (target > 0 && terkumpul >= target) ? 'TERCAPAI' : 'AKTIF';
    list.push({ id, nama, target, terkumpul, targetTanggal, pemilik, status });
  }
  return list;
}

function simpanTabunganWeb(payload) {
  const sh = getTabunganSheet();
  const idInput = String(payload.id || '').trim();
  const nama = String(payload.nama || '').trim();
  const target = Number(payload.target) || 0;
  const terkumpul = Number(payload.terkumpul) || 0;
  const targetTanggal = String(payload.targetTanggal || '').trim();
  const pemilik = String(payload.pemilik || 'Berdua').trim();

  if (!nama || target <= 0) throw new Error('Nama target dan nominal target wajib diisi.');

  const status = terkumpul >= target ? 'TERCAPAI' : 'AKTIF';
  const now = new Date();

  if (idInput) {
    const rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === idInput) {
        sh.getRange(i + 1, 2, 1, 7).setValues([[nama, target, terkumpul, targetTanggal, pemilik, status, now]]);
        return getTabunganListWeb();
      }
    }
  }

  const newId = 'TB-' + Date.now().toString().slice(-6);
  sh.appendRow([newId, nama, target, terkumpul, targetTanggal, pemilik, status, now]);
  return getTabunganListWeb();
}

function tambahSetoranTabunganWeb(idTarget, nominal, dompetAsal, dompetTabungan) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = getTabunganSheet();
  const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
  const tambah = Number(nominal) || 0;
  if (tambah <= 0) throw new Error('Nominal setoran harus lebih dari 0.');

  const asal = String(dompetAsal || '').trim().toLowerCase();
  const tujuan = String(dompetTabungan || 'tabungan').trim().toLowerCase();
  if (!asal) throw new Error('Pilih dompet asal terlebih dahulu.');
  if (asal === tujuan) throw new Error('Dompet asal dan dompet tabungan tidak boleh sama.');

  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === String(idTarget || '').trim()) {
      const nama = String(rows[i][1] || 'Tabungan').trim();
      const target = Number(rows[i][2]) || 0;
      const lama = Number(rows[i][3]) || 0;
      const baru = lama + tambah;
      const status = (target > 0 && baru >= target) ? 'TERCAPAI' : 'AKTIF';
      const pemilik = String(rows[i][5] || 'Berdua').trim();

      // 1. Update progres di sheet Tabungan
      sh.getRange(i + 1, 4).setValue(baru);
      sh.getRange(i + 1, 7).setValue(status);
      sh.getRange(i + 1, 8).setValue(new Date());

      // 2. Catat Transfer nyata di sheet Transaksi (tidak merusak grafik pengeluaran)
      const tfId = 'TF-' + Date.now().toString().slice(-6);
      const tgl = formatTanggal(new Date());
      txSheet.appendRow([tfId, tgl, pemilik, 'KELUAR', tambah, `Nabung (${nama}) ke ${tujuan.toUpperCase()}`, asal, 'Transfer']);
      txSheet.appendRow([tfId, tgl, pemilik, 'MASUK', tambah, `Nabung (${nama}) dari ${asal.toUpperCase()}`, tujuan, 'Transfer']);

      return {
        tabungan: getTabunganListWeb(),
        dashboard: getDashboardData()
      };
    }
  }
  throw new Error('Target tabungan tidak ditemukan.');
}

function hapusTabunganWeb(id, oleh = 'WebApp') {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses penghapusan lain. Coba lagi.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tSheet = ss.getSheetByName(SHEET_TABUNGAN);
    const rSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
    if (!tSheet) throw new Error('Tab Tabungan tidak ditemukan.');

    const targetId = String(id || '').trim();
    if (!targetId) throw new Error('ID target tabungan wajib ada.');

    const data = tSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === targetId) {
        const rowCopy = data[i].slice();

        if (rSheet) {
          const idHapus = 'DEL-' + Date.now().toString().slice(-6);
          const nama = String(rowCopy[1] || 'Target Tabungan');
          const terkumpul = Number(rowCopy[3]) || 0;
          const label = `${nama} (Terkumpul ${formatRupiah(terkumpul)})`;

          rSheet.appendRow([
            idHapus,
            formatTanggal(new Date()),
            SHEET_TABUNGAN,
            label,
            JSON.stringify({ row: rowCopy }),
            oleh || 'WebApp',
          ]);
        }

        tSheet.deleteRow(i + 1);
        SpreadsheetApp.flush();
        return getTabunganListWeb(); // sesuaikan dengan nama fungsi getter tabungan kamu
      }
    }

    throw new Error('Data target tabungan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

// ==========================================
// FITUR: TAGIHAN & RUTIN (CHECKLIST BULANAN)
// ==========================================
function getSheetTagihan_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Tagihan_Rutin');
  if (!sh) {
    sh = ss.insertSheet('Tagihan_Rutin');
    sh.appendRow(['ID', 'Nama', 'Nominal', 'JatuhTempo', 'Kategori', 'Dompet', 'Pemilik', 'BulanTerakhirBayar']);
  }
  return sh;
}

function getTagihanListWeb() {
  const sh = getSheetTagihan_();
  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return [];

  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  const bulanIni = Utilities.formatDate(new Date(), tz, 'yyyy-MM');
  const list = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!row[0]) continue;

    // Paksa format Date dari Google Sheets kembali ke 'yyyy-MM'
    let bulanBayar = '';
    if (row[7] instanceof Date) {
      bulanBayar = Utilities.formatDate(row[7], tz, 'yyyy-MM');
    } else {
      bulanBayar = String(row[7] || '').replace(/^'/, '').trim();
    }

    list.push({
      id: String(row[0]),
      nama: String(row[1] || ''),
      nominal: Number(row[2]) || 0,
      jatuhTempo: Number(row[3]) || 1,
      kategori: String(row[4] || 'Tagihan & Rutin'),
      dompet: String(row[5] || '').toLowerCase(),
      pemilik: String(row[6] || 'Berdua'),
      bulanTerakhirBayar: bulanBayar,
      sudahBayarBulanIni: bulanBayar === bulanIni
    });
  }

  return list.sort((a, b) => a.jatuhTempo - b.jatuhTempo);
}

function simpanTagihanWeb(payload) {
  const sh = getSheetTagihan_();
  const id = 'TG-' + new Date().getTime();
  sh.appendRow([
    id,
    String(payload.nama || '').trim(),
    Number(payload.nominal) || 0,
    Number(payload.jatuhTempo) || 1,
    String(payload.kategori || 'Tagihan & Rutin'),
    String(payload.dompet || '').toLowerCase(),
    String(payload.pemilik || 'Berdua'),
    ''
  ]);
  return getTagihanListWeb();
}

function bayarTagihanWeb(id, dompetOverride) {
  const sh = getSheetTagihan_();
  const data = sh.getDataRange().getValues();
  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  const bulanIni = Utilities.formatDate(new Date(), tz, 'yyyy-MM');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      const nama = String(data[i][1] || 'Tagihan');
      const nominal = Number(data[i][2]) || 0;
      const kategori = String(data[i][4] || 'Tagihan & Rutin');
      const dompet = String(dompetOverride || data[i][5] || '').toLowerCase();
      const pemilik = String(data[i][6] || 'Berdua');

      // Catat otomatis ke Transaksi & potong saldo dompet
      if (typeof simpanTransaksiWeb === 'function') {
        simpanTransaksiWeb({
          tipe: 'KELUAR',
          nominal: nominal,
          ket: 'Bayar Tagihan: ' + nama,
          dompet: dompet,
          dompetTujuan: '',
          biayaAdmin: 0,
          aktor: pemilik,
          kategoriManual: kategori,
          items: []
        });
      }

      // Tandai sudah dibayar di bulan ini (paksa sebagai teks)
      sh.getRange(i + 1, 8).setValue("'" + bulanIni);
      break;
    }
  }

  return {
    tagihan: getTagihanListWeb(),
    dashboard: typeof getDashboardData === 'function' ? getDashboardData() : null
  };
}

function hapusTagihanWeb(id) {
  const sh = getSheetTagihan_();
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sh.deleteRow(i + 1);
      break;
    }
  }
  return getTagihanListWeb();
}

const ONESIGNAL_APP_ID = 'c78fbfb0-bb5c-4dd8-abb9-c6de20b9d105';
const ONESIGNAL_API_KEY = getProp_('ONESIGNAL_API_KEY');

function kirimNotifOneSignal(judul, pesan) {
  if (!ONESIGNAL_APP_ID || !ONESIGNAL_API_KEY) return;
  const url = 'https://api.onesignal.com/notifications';
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    included_segments: ['Total Subscriptions'],
    headings: { en: judul, id: judul },
    contents: { en: pesan, id: pesan },
  };
  const options = {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Key ' + ONESIGNAL_API_KEY,
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };
  UrlFetchApp.fetch(url, options);
}

function tesNotif() {
  kirimNotifOneSignal('Tes Notifikasi', 'Push notification Keuangan Keluarga sudah aktif!');
}

const SHEET_BACA = 'Baca_Transaksi';

function getBacaSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_BACA);
  if (!sh) {
    sh = ss.insertSheet(SHEET_BACA);
    sh.appendRow(['ID_Transaksi', 'Suami_Baca', 'Istri_Baca', 'Updated']);
  }
  return sh;
}

function getBacaMap_() {
  const sh = getBacaSheet_();
  const data = sh.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < data.length; i++) {
    const id = String(data[i][0] || '').trim();
    if (!id) continue;
    map[id] = {
      Suami: Boolean(data[i][1]),
      Istri: Boolean(data[i][2]),
    };
  }
  return map;
}

function tandaiBacaTransaksiWeb(payload) {
  const txId = String(payload.id || '').trim();
  const aktor = payload.aktor === 'Istri' ? 'Istri' : 'Suami';
  if (!txId) throw new Error('ID transaksi wajib ada.');

  const sh = getBacaSheet_();
  const data = sh.getDataRange().getValues();
  const now = formatTanggal(new Date());
  const colIdx = aktor === 'Istri' ? 3 : 2;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0] || '').trim() === txId) {
      sh.getRange(i + 1, colIdx).setValue(true);
      sh.getRange(i + 1, 4).setValue(now);
      return getDashboardData();
    }
  }

  sh.appendRow([
    txId,
    aktor === 'Suami',
    aktor === 'Istri',
    now,
  ]);
  return getDashboardData();
}

function tandaiBacaSemuaTransaksiWeb(payload) {
  const aktor = payload && payload.aktor === 'Istri' ? 'Istri' : 'Suami';
  const ids = Array.isArray(payload && payload.ids) ? payload.ids : [];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
  const sh = getBacaSheet_();
  const now = formatTanggal(new Date());
  const colIdx = aktor === 'Istri' ? 3 : 2;

  const targetIds = new Set(ids.map((id) => String(id || '').trim()).filter(Boolean));

  if (targetIds.size === 0 && txSheet) {
    const txData = txSheet.getDataRange().getValues();
    for (let i = 1; i < txData.length; i++) {
      const txId = String(txData[i][0] || '').trim();
      if (!txId || txId.toUpperCase().startsWith('TF-')) continue;
      targetIds.add(txId);
    }
  }

  const data = sh.getDataRange().getValues();
  const existingRowById = {};
  for (let i = 1; i < data.length; i++) {
    const id = String(data[i][0] || '').trim();
    if (id) existingRowById[id] = i + 1;
  }

  const newRows = [];
  targetIds.forEach((txId) => {
    const rowNum = existingRowById[txId];
    if (rowNum) {
      sh.getRange(rowNum, colIdx).setValue(true);
      sh.getRange(rowNum, 4).setValue(now);
    } else {
      newRows.push([txId, aktor === 'Suami', aktor === 'Istri', now]);
    }
  });

  if (newRows.length > 0) {
    sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 4).setValues(newRows);
  }

  return getDashboardData();
}

function updatePerhiasanWeb(payload) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses perubahan lain. Coba lagi.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PERHIASAN);
    if (!sheet) throw new Error('Tab Perhiasan tidak ditemukan.');

    const id = String(payload.id || '').trim();
    const jenis = String(payload.jenis || 'Emas Antam').trim();
    const nama = String(payload.nama || '').trim();
    const qty = String(payload.qty || '1').trim() || '1';
    const hargaBeli = Number(payload.hargaBeli) || 0;
    const tanggalBeli = String(payload.tanggalBeli || formatTanggalShort(new Date())).trim();
    const pemilik = String(payload.pemilik || 'Istri').trim();

    if (!id) throw new Error('ID perhiasan wajib ada.');
    if (!nama) throw new Error('Nama / keterangan perhiasan wajib diisi.');
    if (hargaBeli <= 0) throw new Error('Harga beli harus lebih dari 0.');

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === id) {
        const rowNum = i + 1;
        sheet.getRange(rowNum, 2, 1, 6).setValues([[
          jenis,
          nama,
          qty,
          hargaBeli,
          "'" + tanggalBeli.substring(0, 10),
          pemilik,
        ]]);
        SpreadsheetApp.flush();
        return getDashboardData();
      }
    }

    throw new Error('Data perhiasan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

function hapusPerhiasanWeb(id, oleh = 'WebApp') {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sistem sedang memproses penghapusan lain. Coba lagi.');
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const pSheet = ss.getSheetByName(SHEET_PERHIASAN);
    const rSheet = ss.getSheetByName(SHEET_RIWAYAT_HAPUS);
    if (!pSheet) throw new Error('Tab Perhiasan tidak ditemukan.');

    const targetId = String(id || '').trim();
    if (!targetId) throw new Error('ID perhiasan wajib ada.');

    const data = pSheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === targetId) {
        const rowCopy = data[i].slice();
        if (rowCopy[5] instanceof Date) {
          rowCopy[5] = formatTanggalShort(rowCopy[5]);
        }

        if (rSheet) {
          const idHapus = 'DEL-' + Date.now().toString().slice(-6);
          const label = `${rowCopy[2] || '-'} [${rowCopy[1] || 'Perhiasan'}] (${formatRupiah(Number(rowCopy[4]) || 0)})`;
          rSheet.appendRow([
            idHapus,
            formatTanggal(new Date()),
            SHEET_PERHIASAN,
            label,
            JSON.stringify({ row: rowCopy }),
            oleh || 'WebApp',
          ]);
        }

        pSheet.deleteRow(i + 1);
        SpreadsheetApp.flush();
        return getDashboardData();
      }
    }

    throw new Error('Data perhiasan tidak ditemukan.');
  } finally {
    lock.releaseLock();
  }
}

function getOrCreateLogSahamSheet_(ss) {
  let sh = ss.getSheetByName(SHEET_LOG_SAHAM);
  if (!sh) {
    sh = ss.insertSheet(SHEET_LOG_SAHAM);
    sh.appendRow([
      'ID',
      'Tanggal',
      'Tipe',
      'Pasar',
      'Ticker',
      'Sekuritas',
      'Pemilik',
      'Qty',
      'Harga',
      'AvgSaatTransaksi',
      'RealizedPL',
    ]);
  }
  return sh;
}

function appendLogSaham_(ss, entry) {
  const sh = getOrCreateLogSahamSheet_(ss);
  const id = 'SH-' + Date.now().toString().slice(-7);
  sh.appendRow([
    id,
    entry.tanggal || new Date().toISOString().slice(0, 10),
    entry.tipe, // 'BELI' | 'JUAL'
    entry.pasar || 'IDX',
    entry.ticker,
    entry.sekuritas || 'AJAIB',
    entry.pemilik || 'Suami',
    Number(entry.qty) || 0,
    Number(entry.harga) || 0,
    Number(entry.avgSaatTransaksi) || 0,
    Number(entry.realizedPL) || 0,
  ]);
}

function getLogTransaksiSahamWeb_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_LOG_SAHAM);
  if (!sh) return [];
  const rows = sh.getDataRange().getValues();
  if (rows.length <= 1) return [];

  return rows
    .slice(1)
    .map((r) => ({
      id: String(r[0] || ''),
      tanggal: String(r[1] || ''),
      tipe: String(r[2] || '').toUpperCase(),
      pasar: String(r[3] || 'IDX').toUpperCase(),
      ticker: String(r[4] || '').toUpperCase(),
      sekuritas: String(r[5] || '').toUpperCase(),
      pemilik: String(r[6] || 'Suami'),
      qty: Number(r[7]) || 0,
      harga: Number(r[8]) || 0,
      avgSaatTransaksi: Number(r[9]) || 0,
      realizedPL: Number(r[10]) || 0,
    }))
    .reverse();
}

function handleGetKurs_() {
  const cache = CacheService.getScriptCache();
  const CACHE_KEY = 'KURS_IDR_V1';
  const cached = cache.get(CACHE_KEY);
  if (cached) {
    return JSON.parse(cached);
  }

  const props = PropertiesService.getScriptProperties();
  const fallbackUsd = Number(props.getProperty('FALLBACK_KURS_USD')) || 16000;

  const symbols = ['USD', 'SGD', 'EUR', 'JPY', 'SAR', 'CNY', 'GBP', 'AUD'];
  const fallbackRates = {
    USD: fallbackUsd,
    SGD: 11900,
    EUR: 17300,
    JPY: 105,
    SAR: 4260,
    CNY: 2220,
    GBP: 20400,
    AUD: 10500,
  };

  try {
    // Frankfurter API: base USD -> konversi ke IDR & mata uang lain
    const url = 'https://api.frankfurter.app/latest?from=USD&to=IDR,SGD,EUR,JPY,CNY,GBP,AUD';
    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, timeout: 10 });
    if (resp.getResponseCode() === 200) {
      const json = JSON.parse(resp.getContentText());
      const usdToIdr = Number(json?.rates?.IDR) || fallbackUsd;

      const ratesIDR = { USD: usdToIdr };
      symbols.forEach((sym) => {
        if (sym === 'USD') return;
        if (sym === 'SAR') {
          // Perkiraan patokan SAR terhadap USD (~3.75 SAR / USD) jika tidak ada di respons
          ratesIDR.SAR = usdToIdr / 3.75;
          return;
        }
        const usdToSym = Number(json?.rates?.[sym]);
        ratesIDR[sym] = usdToSym > 0 ? usdToIdr / usdToSym : fallbackRates[sym];
      });

      const payload = {
        base: 'IDR',
        date: json?.date || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
        source: 'frankfurter',
        ratesIDR,
      };
      cache.put(CACHE_KEY, JSON.stringify(payload), 60 * 60 * 6);
      return payload;
    }
  } catch (err) {
    // lanjut ke fallback
  }

  return {
    base: 'IDR',
    date: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
    source: 'fallback',
    ratesIDR: fallbackRates,
  };
}

function parseKurs_(val, fallback = 18423.9) {
  if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : fallback;
  const cleaned = String(val ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function getKursUsdFromDompetSheet_(ss) {
  const sh = ss.getSheetByName('Dompet');
  if (!sh) return 18423.9;
  const label = String(sh.getRange('F1').getValue() || '').trim();
  const rawVal = sh.getRange('G1').getValue();
  if (label === 'Kurs_USD_IDR' || rawVal !== '') {
    return parseKurs_(rawVal, 18423.9);
  }
  return 18423.9;
}











