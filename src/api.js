import { supabase, isSupabaseEnabled } from './supabaseClient';

const GAS_URL =
  import.meta.env.VITE_GAS_API_URL ||
  import.meta.env.VITE_GAS_WEBAPP_URL ||
  import.meta.env.VITE_API_URL ||
  '';

let cachedFamilyId = null;
let cachedFamilyName = null;
let cachedUserId = null;
let inFlightFamilyPromise = null;

// Nilai kurs USD/IDR default jika pengaturan di database belum tersedia
export const DEFAULT_KURS_USD = 18423.9;

/**
 * Menghapus cache family_id/user di memori (dipanggil saat logout atau ganti akun).
 */
export function clearSupabaseFamilyCache() {
  cachedFamilyId = null;
  cachedFamilyName = null;
  cachedUserId = null;
  inFlightFamilyPromise = null;
}

/**
 * Memperbarui metadata profil user (nama, mode pribadi/keluarga) di Supabase Auth
 * sekaligus menyinkronkan nama keluarga ke tabel `families`.
 */
export async function updateUserProfile({ displayName, accountType, familyName }) {
  if (!supabase) throw new Error('Supabase client belum terkonfigurasi.');

  const cleanName = String(displayName || '').trim();
  const cleanType = accountType === 'pribadi' ? 'pribadi' : 'keluarga';
  const cleanFamily =
    cleanType === 'keluarga'
      ? String(familyName || cleanName).trim()
      : cleanName;

  const { data: userRes, error: authErr } = await supabase.auth.updateUser({
    data: {
      display_name: cleanName,
      full_name: cleanName,
      account_type: cleanType,
      family_name: cleanFamily,
    },
  });
  if (authErr) throw authErr;

  const dbFamilyName =
    cleanType === 'keluarga'
      ? cleanFamily.toLowerCase().startsWith('keluarga')
        ? cleanFamily
        : `Keluarga ${cleanFamily}`
      : cleanName;

  const familyId = await getFamilyId();
  const { error: famErr } = await supabase
    .from('families')
    .update({ name: dbFamilyName })
    .eq('id', familyId);
  if (famErr) throw famErr;

  cachedFamilyName = dbFamilyName;
  return { user: userRes?.user || null, familyName: dbFamilyName };
}

/**
 * Mengambil `family_id` milik user yang sedang login dengan cache memori
 * dan deduplikasi request yang berjalan bersamaan.
 */
async function getFamilyId() {
  if (!supabase) throw new Error('Supabase client belum terkonfigurasi.');

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (error || !user) {
    throw new Error('Silakan login akun keluarga dulu.');
  }

  if (cachedFamilyId && cachedUserId === user.id) {
    return cachedFamilyId;
  }

  if (inFlightFamilyPromise) {
    return inFlightFamilyPromise;
  }

  inFlightFamilyPromise = (async () => {
    try {
      const { data, error: famErr } = await supabase
        .from('families')
        .select('id, name')
        .eq('owner_user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .single();

      if (famErr || !data?.id) {
        throw new Error('Data keluarga (families) belum ditemukan untuk akun ini.');
      }

      cachedUserId = user.id;
      cachedFamilyId = data.id;
      cachedFamilyName = data.name || 'Keluarga';
      return data.id;
    } finally {
      inFlightFamilyPromise = null;
    }
  })();

  return inFlightFamilyPromise;
}

/**
 * Mengembalikan periode bulan saat ini dalam format YYYY-MM.
 */
function getCurrentYm() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Mengembalikan tanggal hari ini dalam format ISO (YYYY-MM-DD).
 */
function getCurrentDateIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Mengembalikan tanggal & jam saat ini dalam format "YYYY-MM-DD HH:mm".
 */
function getCurrentDateTimeStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

/**
 * Menggeser periode bulan (YYYY-MM) maju/mundur sebanyak `deltaMonths`.
 */
function shiftYm(ym, deltaMonths) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Menyesuaikan saldo akhir dompet berdasarkan selisih nominal (positif/negatif).
 */
async function adjustWalletBalance(familyId, kode, delta) {
  if (!kode || !delta) return;
  const normKode = String(kode).trim().toLowerCase();
  const { data: w } = await supabase
    .from('dompet')
    .select('saldo_akhir')
    .eq('family_id', familyId)
    .eq('kode', normKode)
    .maybeSingle();

  if (w) {
    await supabase
      .from('dompet')
      .update({
        saldo_akhir: (Number(w.saldo_akhir) || 0) + delta,
        updated_at: new Date().toISOString(),
      })
      .eq('family_id', familyId)
      .eq('kode', normKode);
  }
}

/**
 * Menghitung total pengeluaran per bulan (YYYY-MM) tanpa memasukkan transaksi transfer.
 */
function buildPengeluaranPerBulan(txList) {
  return txList.reduce((acc, tx) => {
    const idUpper = String(tx.id || '').toUpperCase();
    const ketLower = String(tx.ket || '').toLowerCase();
    const isTf =
      idUpper.startsWith('TF-') ||
      ketLower.startsWith('transfer ke ') ||
      ketLower.startsWith('transfer dari ');
    if (isTf || tx.tipe !== 'KELUAR') return acc;
    const key = String(tx.tglIso || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) return acc;
    acc[key] = (acc[key] || 0) + (Number(tx.nominal) || 0);
    return acc;
  }, {});
}

/**
 * Mengelompokkan snapshot nilai saham harian menjadi ringkasan 8 minggu terakhir
 * beserta selisih per harinya.
 */
function buildRiwayatSahamMingguan(rows) {
  const mapHarian = {};
  for (const r of rows || []) {
    const tglStr = String(r.tanggal || '').slice(0, 10);
    const nilai = Math.round(Number(r.total_nilai_idr) || 0);
    if (!tglStr || nilai <= 0) continue;
    mapHarian[tglStr] = { tanggal: tglStr, nilai };
  }

  const harian = Object.values(mapHarian).sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal),
  );
  const mingguanMap = {};

  harian.forEach((item, idx) => {
    const isFirstDay = idx === 0;
    const prev = isFirstDay ? item.nilai : harian[idx - 1].nilai;
    const selisih = isFirstDay ? 0 : item.nilai - prev;

    const d = new Date(`${item.tanggal}T00:00:00`);
    const day = d.getDay() || 7;
    const monday = new Date(d);
    monday.setDate(d.getDate() - day + 1);
    const weekKey = monday.toISOString().slice(0, 10);
    const weekLabel = `Mg ${monday.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}`;

    if (!mingguanMap[weekKey]) {
      mingguanMap[weekKey] = {
        key: weekKey,
        label: weekLabel,
        nilaiAkhir: item.nilai,
        harian: [],
      };
    }

    mingguanMap[weekKey].nilaiAkhir = item.nilai;
    mingguanMap[weekKey].harian.push({
      tanggal: item.tanggal,
      isFirstDay,
      nilaiAwal: prev,
      nilaiAkhir: item.nilai,
      selisih,
    });
  });

  return Object.values(mingguanMap).slice(-8);
}

/**
 * Mengambil dan membentuk seluruh data dashboard (dompet, transaksi, cicilan, saham,
 * perhiasan, dan kurs USD) dari Supabase secara paralel.
 */
async function fetchDashboardSupabase(familyId) {
  const [
    dompetRes,
    txRes,
    detailRes,
    bacaRes,
    settingsRes,
    cicilanRes,
    sahamRes,
    riwayatSahamRes,
    logSahamRes,
    perhiasanRes,
  ] = await Promise.all([
    supabase
      .from('dompet')
      .select('*')
      .eq('family_id', familyId)
      .order('kode', { ascending: true }),
    supabase
      .from('transaksi')
      .select('*')
      .eq('family_id', familyId)
      .is('deleted_at', null)
      .order('tanggal', { ascending: false }),
    supabase.from('detail_belanja').select('*').eq('family_id', familyId),
    supabase.from('baca_transaksi').select('*').eq('family_id', familyId),
    supabase
      .from('app_settings')
      .select('kurs_usd_idr')
      .eq('family_id', familyId)
      .maybeSingle(),
    supabase.from('cicilan').select('*').eq('family_id', familyId),
    supabase.from('portofolio_saham').select('*').eq('family_id', familyId),
    supabase
      .from('riwayat_saham')
      .select('*')
      .eq('family_id', familyId)
      .order('tanggal', { ascending: true }),
    supabase
      .from('log_transaksi_saham')
      .select('*')
      .eq('family_id', familyId)
      .order('tanggal', { ascending: false }),
    supabase.from('perhiasan').select('*').eq('family_id', familyId),
  ]);

  if (dompetRes.error) throw dompetRes.error;
  if (txRes.error) throw txRes.error;

  const bacaMap = new Map();
  for (const row of bacaRes.data || []) {
    bacaMap.set(row.id_transaksi, {
      Suami: Boolean(row.suami_baca),
      Istri: Boolean(row.istri_baca),
      ...(row.extra_baca || {}),
    });
  }

  const detailMap = new Map();
  for (const d of detailRes.data || []) {
    if (!detailMap.has(d.id_transaksi)) detailMap.set(d.id_transaksi, []);
    detailMap.get(d.id_transaksi).push({
      nama: d.nama_item || '-',
      harga: Number(d.harga) || 0,
    });
  }

  const dompetList = (dompetRes.data || []).map((w) => ({
    id: w.id,
    kode: w.kode,
    nama: w.nama_dompet,
    nama_dompet: w.nama_dompet,
    nomorRekening: w.nomor_rekening || '',
    saldoAwal: Number(w.saldo_awal) || 0,
    saldo: Number(w.saldo_akhir) || 0,
    saldo_akhir: Number(w.saldo_akhir) || 0,
  }));

  const txList = (txRes.data || []).map((t) => {
    const tglStr = String(t.tanggal || '');
    const tglIso = tglStr.slice(0, 10);
    return {
      id: t.id,
      tgl: tglStr,
      tanggal: tglStr.slice(0, 16),
      tglIso,
      bulan: tglIso.slice(0, 7),
      tipe: t.tipe,
      kategori: t.kategori || 'Lainnya',
      ket: t.keterangan || '',
      nominal: Number(t.nominal) || 0,
      dompet: String(t.dompet || '').toUpperCase(),
      aktor: t.oleh || 'Suami',
      deviceRole: t.device_role || t.oleh || 'Suami',
      details: detailMap.get(t.id) || [],
      statusBaca: bacaMap.get(t.id) || { Suami: false, Istri: false },
    };
  });

  const totalSaldoBank = dompetList.reduce((s, w) => s + w.saldo, 0);

  const perhiasanList = (perhiasanRes.data || []).map((p) => ({
    id: p.id,
    jenis: p.jenis,
    nama: p.nama,
    qty: p.qty !== null && p.qty !== undefined ? String(p.qty) : '1',
    hargaBeli: Number(p.harga_beli) || 0,
    tanggalBeli: p.tanggal_beli ? String(p.tanggal_beli).slice(0, 10) : '',
    pemilik: p.pemilik || 'Istri',
  }));
  const nilaiPerhiasan = perhiasanList.reduce(
    (s, p) => s + (Number(p.hargaBeli) || 0),
    0,
  );

  const kursUSD = Number(settingsRes.data?.kurs_usd_idr) || 18423.9;

  const sahamList = (sahamRes.data || [])
    .filter((r) => (Number(r.qty) || 0) > 0)
    .map((r) => {
      const mataUang = String(r.mata_uang || 'IDR').toUpperCase();
      const qty = Number(r.qty) || 0;
      const hargaAvg = Number(r.harga_beli_avg) || 0;
      const hargaSekarang = Number(r.harga_sekarang) || hargaAvg;
      const kurs = mataUang === 'USD' ? kursUSD : 1;
      const nilai = qty * hargaSekarang * kurs;
      const pl = (hargaSekarang - hargaAvg) * qty * kurs;
      return {
        id: r.id,
        ticker: String(r.ticker || '').toUpperCase(),
        pasar: String(r.pasar || 'IDX').toUpperCase(),
        mataUang,
        qty,
        hargaAvg,
        hargaSekarang,
        chg: Number(r.perubahan_persen) || 0,
        nilai,
        pl,
        sekuritas: String(r.sekuritas || 'AJAIB').toUpperCase(),
        pemilik: r.pemilik || 'Suami',
      };
    });

  const totalNilaiSaham = sahamList.reduce((s, r) => s + r.nilai, 0);
  const totalPLSaham = sahamList.reduce((s, r) => s + r.pl, 0);
  const totalModalSaham = sahamList.reduce(
    (s, r) =>
      s + (r.mataUang === 'USD' ? r.qty * r.hargaAvg * kursUSD : r.qty * r.hargaAvg),
    0,
  );

  const bulanIni = getCurrentYm();
  let totalSisaUtang = 0;
  let kewajibanBulanIni = 0;
  let jumlahAktif = 0;
  let jumlahLunas = 0;

  const cicilanList = (cicilanRes.data || []).map((c) => {
    const totalUtang = Number(c.total_utang) || 0;
    const perBulan = Number(c.cicilan_per_bulan) || 0;
    const tenor = Math.max(1, Number(c.tenor_bulan) || 1);
    const terbayar = Number(c.terbayar_bulan) || 0;
    const status = terbayar >= tenor ? 'LUNAS' : String(c.status || 'AKTIF').toUpperCase();
    const lastPaid = String(c.bulan_terakhir_bayar || '').slice(0, 7);
    const sisaBulan = Math.max(0, tenor - terbayar);
    const sisaUtang = status === 'LUNAS' ? 0 : Math.max(0, totalUtang - terbayar * perBulan);

    if (status === 'LUNAS') {
      jumlahLunas += 1;
    } else {
      jumlahAktif += 1;
      totalSisaUtang += sisaUtang;
      kewajibanBulanIni += perBulan;
    }

    return {
      id: c.id,
      nama: c.nama_cicilan,
      totalUtang,
      perBulan,
      cicilanPerBulan: perBulan,
      tenor,
      tenorBulan: tenor,
      terbayar,
      terbayarBulan: terbayar,
      sisaBulan,
      sisaUtang,
      jatuhTempo: Number(c.tgl_jatuh_tempo) || 1,
      tglJatuhTempo: c.tgl_jatuh_tempo,
      dompet: String(c.sumber_dompet || '').toLowerCase(),
      sumberDompet: c.sumber_dompet,
      pemilik: c.pemilik || 'Berdua',
      status,
      lastPaid,
      bulanTerakhirBayar: lastPaid,
      sudahBayarBulanIni: lastPaid === bulanIni,
    };
  });

  const logTransaksiSaham = (logSahamRes.data || []).map((r) => ({
    id: r.id,
    tanggal: String(r.tanggal || '').slice(0, 10),
    tipe: String(r.tipe || '').toUpperCase(),
    pasar: String(r.pasar || 'IDX').toUpperCase(),
    ticker: String(r.ticker || '').toUpperCase(),
    sekuritas: String(r.sekuritas || '').toUpperCase(),
    pemilik: r.pemilik || 'Suami',
    qty: Number(r.qty) || 0,
    harga: Number(r.harga) || 0,
    avgSaatTransaksi: Number(r.avg_saat_transaksi) || 0,
    realizedPL: Number(r.realized_pl) || 0,
  }));

  const pengeluaranPerBulan = buildPengeluaranPerBulan(txList);

  return {
    familyName: cachedFamilyName || 'Keluarga',
    totalSaldoBank,
    totalKekayaan: totalSaldoBank + nilaiPerhiasan + totalNilaiSaham,
    dompetList,
    txList,
    pengeluaranPerBulan,
    cicilan: {
      list: cicilanList,
      totalSisaUtang,
      kewajibanBulanIni,
      jumlahAktif,
      jumlahLunas,
    },
    saham: {
      list: sahamList,
      items: sahamList,
      totalNilai: totalNilaiSaham,
      totalPL: totalPLSaham,
      totalModal: totalModalSaham,
      kursUSD,
    },
    riwayatSahamMingguan: buildRiwayatSahamMingguan(riwayatSahamRes.data || []),
    logTransaksiSaham,
    perhiasan: {
      list: perhiasanList,
      totalNilai: nilaiPerhiasan,
    },
    kursUSD,
    kurs: { usd: kursUSD },
  };
}

/**
 * Mengekstrak kode status HTTP dan pesan detail dari error Supabase Edge Function.
 */
async function extractEdgeFunctionError(error) {
  let detail = '';
  let status = 0;
  if (error.context && typeof error.context.text === 'function') {
    status = error.context.status || 0;
    try {
      const rawText = await error.context.text();
      try {
        const errBody = JSON.parse(rawText);
        const rawDetail = errBody?.error || errBody?.message || '';
        detail =
          typeof rawDetail === 'string'
            ? rawDetail
            : rawDetail?.message || JSON.stringify(rawDetail);
      } catch {
        detail = rawText.slice(0, 200);
      }
    } catch {
      // abaikan jika body error gagal dibaca
    }
  }
  return { detail, status };
}

/**
 * Mengambil data berdasarkan nama `action` (dashboard, tagihan, budget, tabungan,
 * trash/riwayatHapus, atau kurs) dari Supabase atau fallback Google Apps Script.
 */
export async function apiGet(action) {
  if (!isSupabaseEnabled) {
    const res = await fetch(`${GAS_URL}?action=${encodeURIComponent(action)}`);
    const json = await res.json();
    return json?.data ?? json;
  }

  const familyId = await getFamilyId();

  if (action === 'dashboard') return fetchDashboardSupabase(familyId);

  if (action === 'tagihan') {
    const { data, error } = await supabase
      .from('tagihan_rutin')
      .select('*')
      .eq('family_id', familyId)
      .order('jatuh_tempo', { ascending: true });
    if (error) throw error;
    const bulanIni = getCurrentYm();
    return (data || []).map((r) => {
      const bulanBayar = String(r.bulan_terakhir_bayar || '').slice(0, 7);
      return {
        id: r.id,
        nama: r.nama,
        nominal: Number(r.nominal) || 0,
        jatuhTempo: Number(r.jatuh_tempo) || 1,
        kategori: r.kategori || 'Tagihan & Rutin',
        dompet: String(r.dompet || '').toLowerCase(),
        pemilik: r.pemilik || 'Berdua',
        bulanTerakhirBayar: bulanBayar,
        sudahBayarBulanIni: bulanBayar === bulanIni,
      };
    });
  }

  if (action === 'budget') {
    const { data, error } = await supabase
      .from('budget')
      .select('*')
      .eq('family_id', familyId);
    if (error) throw error;
    return (data || []).map((b) => ({
      kategori: b.kategori,
      limit: Number(b.limit_bulanan) || 0,
      limitBulanan: Number(b.limit_bulanan) || 0,
      updated: b.updated,
    }));
  }

  if (action === 'tabungan') {
    const { data, error } = await supabase
      .from('tabungan')
      .select('*')
      .eq('family_id', familyId);
    if (error) throw error;
    return (data || []).map((g) => {
      const target = Number(g.nominal_target) || 0;
      const terkumpul = Number(g.terkumpul) || 0;
      return {
        id: g.id,
        nama: g.nama_target,
        namaTarget: g.nama_target,
        target,
        nominalTarget: target,
        terkumpul,
        targetTanggal: g.target_tanggal ? String(g.target_tanggal).slice(0, 10) : '',
        pemilik: g.pemilik || 'Berdua',
        status: target > 0 && terkumpul >= target ? 'TERCAPAI' : g.status || 'AKTIF',
        updated: g.updated,
      };
    });
  }

  if (action === 'trash' || action === 'riwayatHapus') {
    const { data, error } = await supabase
      .from('riwayat_hapus')
      .select('*')
      .eq('family_id', familyId)
      .order('waktu_hapus', { ascending: false });
    if (error) throw error;
    return (data || []).map((item) => ({
      id: item.id_hapus,
      waktu: item.waktu_hapus,
      waktuHapus: item.waktu_hapus,
      sumber: item.sumber_tab,
      label: item.label_ringkas,
      data: item.data_json,
      oleh: item.dihapus_oleh,
      dihapusOleh: item.dihapus_oleh,
    }));
  }

  if (action === 'kurs') {
    const { data: settings } = await supabase
      .from('app_settings')
      .select('kurs_usd_idr')
      .eq('family_id', familyId)
      .maybeSingle();

    const fallbackUsd = Number(settings?.kurs_usd_idr) || DEFAULT_KURS_USD;
    const fallbackRates = {
      USD: fallbackUsd,
      SGD: 11900,
      EUR: 17300,
      JPY: 105,
      SAR: Math.round((fallbackUsd / 3.75) * 100) / 100,
      CNY: 2220,
      GBP: 20400,
      AUD: 10500,
    };

    try {
      const { data: liveData, error: liveErr } =
        await supabase.functions.invoke('sync-kurs', { body: {} });
      if (!liveErr && liveData?.ratesIDR?.USD) {
        return {
          base: 'IDR',
          date: liveData.date || getCurrentDateIso(),
          source: liveData.source || 'yahoo-live',
          ratesIDR: { ...fallbackRates, ...liveData.ratesIDR },
        };
      }
    } catch {
      // lanjut ke fallback Frankfurter
    }

    try {
      const resp = await fetch(
        'https://api.frankfurter.app/latest?from=USD&to=IDR,SGD,EUR,JPY,CNY,GBP,AUD',
      );
      if (resp.ok) {
        const json = await resp.json();
        const usdToIdr = Number(json?.rates?.IDR) || fallbackUsd;
        const ratesIDR = {
          USD: Math.round(usdToIdr * 100) / 100,
          SAR: Math.round((usdToIdr / 3.75) * 100) / 100,
        };
        for (const sym of ['SGD', 'EUR', 'JPY', 'CNY', 'GBP', 'AUD']) {
          const usdToSym = Number(json?.rates?.[sym]);
          ratesIDR[sym] =
            usdToSym > 0
              ? Math.round((usdToIdr / usdToSym) * 100) / 100
              : fallbackRates[sym];
        }
        return {
          base: 'IDR',
          date: json?.date || getCurrentDateIso(),
          source: 'frankfurter',
          ratesIDR,
        };
      }
    } catch {
      // fallback ke app_settings
    }

    return {
      base: 'IDR',
      date: getCurrentDateIso(),
      source: 'fallback',
      ratesIDR: fallbackRates,
    };
  }

  return null;
}

/**
 * Menjalankan operasi tulis (simpan, update, hapus, restore, bayar, scan struk,
 * sync saham) berdasarkan nama `action` ke Supabase atau fallback Google Apps Script.
 */
export async function apiPost(action, payload = {}) {
  if (!isSupabaseEnabled) {
    const res = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload }),
    });
    const json = await res.json();
    return json?.data ?? json;
  }

  const familyId = await getFamilyId();

  // --- TRANSAKSI ---
  if (action === 'simpanTransaksi') {
    const tanggal = payload.tglIso || payload.tgl || getCurrentDateTimeStr();
    const nominal = Number(payload.nominal) || 0;
    const aktor = payload.aktor || 'Suami';
    const deviceRole = payload.oleh || aktor;
    const tipe = String(payload.tipe || 'KELUAR').toUpperCase();

    if (nominal <= 0) throw new Error('Nominal harus lebih dari 0.');

    if (tipe === 'TRANSFER') {
      const asal = String(payload.dompet || '').trim().toLowerCase();
      const tujuan = String(payload.dompetTujuan || '').trim().toLowerCase();
      const admin = Number(payload.biayaAdmin) || 0;
      if (!asal || !tujuan || asal === tujuan) {
        throw new Error('Dompet asal dan tujuan harus berbeda.');
      }

      const tfId = `TF-${Date.now().toString().slice(-6)}`;
      const rows = [
        {
          id: `${tfId}-OUT`,
          family_id: familyId,
          tanggal,
          oleh: aktor,
          device_role: deviceRole,
          tipe: 'KELUAR',
          nominal,
          keterangan: `Transfer ke ${tujuan.toUpperCase()}`,
          dompet: asal,
          kategori: 'Transfer',
        },
        {
          id: `${tfId}-IN`,
          family_id: familyId,
          tanggal,
          oleh: aktor,
          device_role: deviceRole,
          tipe: 'MASUK',
          nominal,
          keterangan: `Transfer dari ${asal.toUpperCase()}`,
          dompet: tujuan,
          kategori: 'Transfer',
        },
      ];

      if (admin > 0) {
        rows.push({
          id: `TX-${Date.now().toString().slice(-6)}-ADM`,
          family_id: familyId,
          tanggal,
          oleh: aktor,
          device_role: deviceRole,
          tipe: 'KELUAR',
          nominal: admin,
          keterangan: `Admin transfer ke ${tujuan.toUpperCase()}`,
          dompet: asal,
          kategori: 'Biaya Admin & Bank',
        });
      }

      const { error } = await supabase.from('transaksi').insert(rows);
      if (error) throw error;

      await adjustWalletBalance(familyId, asal, -(nominal + admin));
      await adjustWalletBalance(familyId, tujuan, nominal);
      return { ok: true, id: tfId };
    }

    const id = payload.id || `TX-${Date.now()}`;
    const dompet = String(payload.dompet || '').trim().toLowerCase() || null;
    const { error } = await supabase.from('transaksi').insert({
      id,
      family_id: familyId,
      tanggal,
      oleh: aktor,
      device_role: deviceRole,
      tipe,
      nominal,
      keterangan: payload.ket || (tipe === 'MASUK' ? 'Pemasukan' : 'Pengeluaran'),
      dompet,
      kategori: payload.kategoriManual || payload.kategori || 'Lain-lain',
    });
    if (error) throw error;

    if (Array.isArray(payload.items) && payload.items.length > 0) {
      await supabase.from('detail_belanja').insert(
        payload.items.map((it) => ({
          family_id: familyId,
          id_transaksi: id,
          nama_item: String(it.nama || '-'),
          harga: Number(it.harga) || 0,
        })),
      );
    }

    await supabase.from('baca_transaksi').upsert(
      {
        family_id: familyId,
        id_transaksi: id,
        suami_baca: deviceRole === 'Suami',
        istri_baca: deviceRole === 'Istri',
        updated: new Date().toISOString(),
      },
      { onConflict: 'family_id,id_transaksi' },
    );

    if (dompet) {
      await adjustWalletBalance(
        familyId,
        dompet,
        tipe === 'MASUK' ? nominal : -nominal,
      );
    }

    return { ok: true, id };
  }

  if (action === 'updateTransaksi') {
    const { data: oldTx } = await supabase
      .from('transaksi')
      .select('tipe, nominal, dompet, deleted_at')
      .eq('family_id', familyId)
      .eq('id', payload.id)
      .maybeSingle();

    const dompetBaru = String(payload.dompet || '').trim().toLowerCase() || null;
    const tipeBaru = String(payload.tipe || 'KELUAR').toUpperCase();
    const nominalBaru = Number(payload.nominal) || 0;

    const { error } = await supabase
      .from('transaksi')
      .update({
        tanggal: payload.tglIso || payload.tgl || getCurrentDateTimeStr(),
        oleh: payload.aktor || 'Suami',
        device_role: payload.oleh || payload.aktor || 'Suami',
        tipe: tipeBaru,
        nominal: nominalBaru,
        keterangan: payload.ket || '',
        dompet: dompetBaru,
        kategori: payload.kategoriManual || payload.kategori || '',
        updated_at: new Date().toISOString(),
      })
      .eq('family_id', familyId)
      .eq('id', payload.id);
    if (error) throw error;

    // Sinkronkan saldo dompet bila transaksi aktif berubah nominal/tipe/dompet
    if (oldTx && !oldTx.deleted_at) {
      const oldDompet = String(oldTx.dompet || '').trim().toLowerCase() || null;
      const oldTipe = String(oldTx.tipe || '').toUpperCase();
      const oldNominal = Number(oldTx.nominal) || 0;
      const oldDelta =
        oldTipe === 'MASUK' ? oldNominal : oldTipe === 'KELUAR' ? -oldNominal : 0;
      const newDelta =
        tipeBaru === 'MASUK' ? nominalBaru : tipeBaru === 'KELUAR' ? -nominalBaru : 0;

      if (oldDompet === dompetBaru) {
        if (dompetBaru && newDelta !== oldDelta) {
          await adjustWalletBalance(familyId, dompetBaru, newDelta - oldDelta);
        }
      } else {
        if (oldDompet && oldDelta !== 0) {
          await adjustWalletBalance(familyId, oldDompet, -oldDelta);
        }
        if (dompetBaru && newDelta !== 0) {
          await adjustWalletBalance(familyId, dompetBaru, newDelta);
        }
      }
    }

    if (Array.isArray(payload.items)) {
      await supabase
        .from('detail_belanja')
        .delete()
        .eq('family_id', familyId)
        .eq('id_transaksi', payload.id);
      if (payload.items.length > 0) {
        await supabase.from('detail_belanja').insert(
          payload.items.map((it) => ({
            family_id: familyId,
            id_transaksi: payload.id,
            nama_item: String(it.nama || '-'),
            harga: Number(it.harga) || 0,
          })),
        );
      }
    }

    return { ok: true };
  }

  if (action === 'tandaiBacaTransaksi') {
    const isIstri = payload.aktor === 'Istri';
    const patch = isIstri
      ? { istri_baca: true, updated: new Date().toISOString() }
      : { suami_baca: true, updated: new Date().toISOString() };

    const { error } = await supabase.from('baca_transaksi').upsert(
      {
        family_id: familyId,
        id_transaksi: payload.id,
        ...patch,
      },
      { onConflict: 'family_id,id_transaksi' },
    );
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  if (action === 'tandaiBacaSemuaTransaksi') {
    const ids = Array.isArray(payload.ids) ? payload.ids : [];
    const isIstri = payload.aktor === 'Istri';
    if (ids.length > 0) {
      const rows = ids.map((id_transaksi) => ({
        family_id: familyId,
        id_transaksi,
        ...(isIstri ? { istri_baca: true } : { suami_baca: true }),
        updated: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('baca_transaksi')
        .upsert(rows, { onConflict: 'family_id,id_transaksi' });
      if (error) throw error;
    }
    return fetchDashboardSupabase(familyId);
  }

  // --- SOFT DELETE / RESTORE / TRASH ---
  if (action === 'hapusData') {
    const sumber = payload.sumber || 'Transaksi';
    const idHapus = `DEL-${Date.now()}`;
    const dihapusOleh = payload.oleh || 'Suami';

    if (sumber === 'Transaksi') {
      const { data: tx } = await supabase
        .from('transaksi')
        .select('*')
        .eq('family_id', familyId)
        .eq('id', payload.id)
        .maybeSingle();

      if (tx) {
        await supabase.from('riwayat_hapus').insert({
          id_hapus: idHapus,
          family_id: familyId,
          sumber_tab: 'Transaksi',
          label_ringkas: tx.keterangan || tx.kategori || tx.id,
          data_json: tx,
          dihapus_oleh: dihapusOleh,
        });
      }

      const { error } = await supabase
        .from('transaksi')
        .update({ deleted_at: new Date().toISOString() })
        .eq('family_id', familyId)
        .eq('id', payload.id);
      if (error) throw error;

      // Kembalikan saldo dompet saat transaksi dihapus
      if (tx && !tx.deleted_at && tx.dompet) {
        const txTipe = String(tx.tipe || '').toUpperCase();
        const txNominal = Number(tx.nominal) || 0;
        const reverseDelta =
          txTipe === 'MASUK' ? -txNominal : txTipe === 'KELUAR' ? txNominal : 0;
        if (reverseDelta !== 0) {
          await adjustWalletBalance(familyId, tx.dompet, reverseDelta);
        }
      }
      return fetchDashboardSupabase(familyId);
    }

    if (sumber === 'Portofolio_Saham') {
      let query = supabase
        .from('portofolio_saham')
        .select('*')
        .eq('family_id', familyId);
      if (payload.id) {
        query = query.eq('id', payload.id);
      } else {
        query = query
          .eq('ticker', String(payload.ticker || '').toUpperCase())
          .eq('sekuritas', String(payload.sekuritas || '').toUpperCase())
          .eq('pemilik', payload.pemilik || 'Suami');
      }
      const { data: row } = await query.maybeSingle();
      if (!row) throw new Error('Data saham tidak ditemukan.');

      await supabase.from('riwayat_hapus').insert({
        id_hapus: idHapus,
        family_id: familyId,
        sumber_tab: 'Portofolio_Saham',
        label_ringkas: `${row.ticker} [${row.sekuritas}] (${row.qty} lbr - ${row.pemilik})`,
        data_json: row,
        dihapus_oleh: dihapusOleh,
      });

      const { error } = await supabase
        .from('portofolio_saham')
        .delete()
        .eq('id', row.id);
      if (error) throw error;
      return fetchDashboardSupabase(familyId);
    }

    if (sumber === 'Perhiasan') {
      const { data: row } = await supabase
        .from('perhiasan')
        .select('*')
        .eq('family_id', familyId)
        .eq('id', payload.id)
        .maybeSingle();
      if (row) {
        await supabase.from('riwayat_hapus').insert({
          id_hapus: idHapus,
          family_id: familyId,
          sumber_tab: 'Perhiasan',
          label_ringkas: `${row.nama} [${row.jenis}]`,
          data_json: row,
          dihapus_oleh: dihapusOleh,
        });
      }
      const { error } = await supabase
        .from('perhiasan')
        .delete()
        .eq('family_id', familyId)
        .eq('id', payload.id);
      if (error) throw error;
      return fetchDashboardSupabase(familyId);
    }

    throw new Error(`Sumber hapus "${sumber}" tidak dikenali.`);
  }

  if (action === 'restoreData') {
    const { data: item } = await supabase
      .from('riwayat_hapus')
      .select('*')
      .eq('family_id', familyId)
      .eq('id_hapus', payload.id)
      .maybeSingle();

    if (item?.data_json) {
      if (item.sumber_tab === 'Transaksi' && item.data_json.id) {
        const { data: existingTx } = await supabase
          .from('transaksi')
          .select('tipe, nominal, dompet, deleted_at')
          .eq('family_id', familyId)
          .eq('id', item.data_json.id)
          .maybeSingle();

        await supabase
          .from('transaksi')
          .update({ deleted_at: null, updated_at: new Date().toISOString() })
          .eq('family_id', familyId)
          .eq('id', item.data_json.id);

        // Terapkan kembali saldo dompet saat transaksi dipulihkan dari trash
        if (existingTx?.deleted_at && existingTx.dompet) {
          const txTipe = String(existingTx.tipe || '').toUpperCase();
          const txNominal = Number(existingTx.nominal) || 0;
          const applyDelta =
            txTipe === 'MASUK' ? txNominal : txTipe === 'KELUAR' ? -txNominal : 0;
          if (applyDelta !== 0) {
            await adjustWalletBalance(familyId, existingTx.dompet, applyDelta);
          }
        }
      } else if (item.sumber_tab === 'Portofolio_Saham') {
        await supabase.from('portofolio_saham').upsert(item.data_json);
      } else if (item.sumber_tab === 'Perhiasan') {
        await supabase.from('perhiasan').upsert(item.data_json);
      } else if (item.sumber_tab === 'Tabungan') {
        await supabase.from('tabungan').upsert(item.data_json);
      } else if (item.sumber_tab === 'Cicilan') {
        await supabase.from('cicilan').upsert(item.data_json);
      }
    }

    await supabase
      .from('riwayat_hapus')
      .delete()
      .eq('family_id', familyId)
      .eq('id_hapus', payload.id);

    const dashboard = await fetchDashboardSupabase(familyId);
    const riwayat = await apiGet('riwayatHapus');
    return { dashboard, riwayat };
  }

  if (action === 'hapusPermanen') {
    const { error } = await supabase
      .from('riwayat_hapus')
      .delete()
      .eq('family_id', familyId)
      .eq('id_hapus', payload.id);
    if (error) throw error;
    return apiGet('riwayatHapus');
  }

  // --- DOMPET ---
  if (action === 'simpanDompet' || action === 'updateDompet') {
    const kode = String(payload.kodeLama || payload.kode || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_');
    const saldoAwal = Number(payload.saldoAwal ?? payload.saldo_awal) || 0;
    const saldoAkhir = Number(payload.saldo ?? payload.saldo_akhir ?? saldoAwal) || 0;
    const nomorRekening = String(
      payload.nomorRekening ?? payload.nomor_rekening ?? '',
    ).trim();

    const { error } = await supabase.from('dompet').upsert(
      {
        family_id: familyId,
        kode,
        nama_dompet: payload.nama || payload.nama_dompet || kode.toUpperCase(),
        nomor_rekening: nomorRekening || null,
        saldo_awal: saldoAwal,
        saldo_akhir: saldoAkhir,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'family_id,kode' },
    );
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  if (action === 'hapusDompet') {
    const { error } = await supabase
      .from('dompet')
      .delete()
      .eq('family_id', familyId)
      .eq('kode', String(payload.kode || '').trim().toLowerCase());
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  // --- SAHAM ---
  if (action === 'simpanSaham') {
    const pasar = String(payload.pasar || 'IDX').trim().toUpperCase();
    const rawTicker = String(payload.ticker || '').trim().toUpperCase();
    const ticker =
      pasar === 'IDX' && !rawTicker.startsWith('IDX:')
        ? `IDX:${rawTicker}`
        : rawTicker;
    const sekuritas = String(payload.sekuritas || 'AJAIB').trim().toUpperCase();
    const pemilik = String(payload.pemilik || 'Suami').trim();
    const qtyInput = Number(payload.qty) || 0;
    const qtyLembar = pasar === 'IDX' ? qtyInput * 100 : qtyInput;
    const hargaBeli = Number(payload.harga) || 0;
    const mataUang = pasar === 'US' ? 'USD' : 'IDR';

    if (!rawTicker || qtyLembar <= 0 || hargaBeli <= 0) {
      throw new Error('Ticker, qty, dan harga beli wajib lebih dari 0.');
    }

    const { data: settings } = await supabase
      .from('app_settings')
      .select('kurs_usd_idr')
      .eq('family_id', familyId)
      .maybeSingle();
    const kursUSD = Number(settings?.kurs_usd_idr) || 18423.9;

    const { data: existing } = await supabase
      .from('portofolio_saham')
      .select('*')
      .eq('family_id', familyId)
      .eq('ticker', ticker)
      .eq('sekuritas', sekuritas)
      .eq('pemilik', pemilik)
      .maybeSingle();

    const qtyLama = Number(existing?.qty) || 0;
    const avgLama = Number(existing?.harga_beli_avg) || 0;
    const qtyTotal = qtyLama + qtyLembar;
    const avgBaru =
      qtyTotal > 0 ? (qtyLama * avgLama + qtyLembar * hargaBeli) / qtyTotal : hargaBeli;
    const hargaSkrg = Number(existing?.harga_sekarang) || avgBaru;
    const kurs = mataUang === 'USD' ? kursUSD : 1;

    const { error } = await supabase.from('portofolio_saham').upsert(
      {
        family_id: familyId,
        ticker,
        nama: ticker,
        pasar,
        mata_uang: mataUang,
        qty: qtyTotal,
        harga_beli_avg: avgBaru,
        harga_sekarang: hargaSkrg,
        nilai_idr: qtyTotal * hargaSkrg * kurs,
        profil_loss_idr: (hargaSkrg - avgBaru) * qtyTotal * kurs,
        sekuritas,
        pemilik,
              },
      { onConflict: 'family_id,ticker,sekuritas,pemilik' },
    );
    if (error) throw error;

    await supabase.from('log_transaksi_saham').insert({
      id: `SH-${Date.now().toString().slice(-7)}`,
      family_id: familyId,
      tanggal: getCurrentDateIso(),
      tipe: 'BELI',
      pasar,
      ticker,
      sekuritas,
      pemilik,
      qty: qtyLembar,
      harga: hargaBeli,
      avg_saat_transaksi: avgBaru,
      realized_pl: 0,
    });

    return fetchDashboardSupabase(familyId);
  }

  if (action === 'jualSaham') {
    const pasar = String(payload.pasar || 'IDX').trim().toUpperCase();
    const rawTicker = String(payload.ticker || '').trim().toUpperCase();
    const ticker =
      pasar === 'IDX' && !rawTicker.startsWith('IDX:')
        ? `IDX:${rawTicker}`
        : rawTicker;
    const sekuritas = String(payload.sekuritas || 'AJAIB').trim().toUpperCase();
    const pemilik = String(payload.pemilik || 'Suami').trim();
    const qtyJual = Number(payload.qty) || 0;
    const hargaJual = Number(payload.harga) || 0;

    if (!rawTicker || qtyJual <= 0 || hargaJual <= 0) {
      throw new Error('Ticker, qty jual, dan harga jual wajib lebih dari 0.');
    }

    const { data: pos } = await supabase
      .from('portofolio_saham')
      .select('*')
      .eq('family_id', familyId)
      .eq('ticker', ticker)
      .eq('sekuritas', sekuritas)
      .eq('pemilik', pemilik)
      .maybeSingle();

    if (!pos) throw new Error('Posisi saham tidak ditemukan.');

    const qtyLama = Number(pos.qty) || 0;
    const avgLama = Number(pos.harga_beli_avg) || 0;
    if (qtyJual > qtyLama) {
      throw new Error(`Qty jual (${qtyJual} lbr) melebihi kepemilikan (${qtyLama} lbr).`);
    }

    const { data: settings } = await supabase
      .from('app_settings')
      .select('kurs_usd_idr')
      .eq('family_id', familyId)
      .maybeSingle();
    const kurs =
      String(pos.mata_uang).toUpperCase() === 'USD'
        ? Number(settings?.kurs_usd_idr) || 18423.9
        : 1;
    const realizedPL = (hargaJual - avgLama) * qtyJual * kurs;
    const sisaQty = qtyLama - qtyJual;

    if (sisaQty <= 0) {
      await supabase.from('portofolio_saham').delete().eq('id', pos.id);
    } else {
      const hargaSkrg = Number(pos.harga_sekarang) || avgLama;
      await supabase
        .from('portofolio_saham')
        .update({
          qty: sisaQty,
          nilai_idr: sisaQty * hargaSkrg * kurs,
          profil_loss_idr: (hargaSkrg - avgLama) * sisaQty * kurs,
                  })
        .eq('id', pos.id);
    }

    await supabase.from('log_transaksi_saham').insert({
      id: `SH-${Date.now().toString().slice(-7)}`,
      family_id: familyId,
      tanggal: getCurrentDateIso(),
      tipe: 'JUAL',
      pasar,
      ticker,
      sekuritas,
      pemilik,
      qty: qtyJual,
      harga: hargaJual,
      avg_saat_transaksi: avgLama,
      realized_pl: realizedPL,
    });

    return fetchDashboardSupabase(familyId);
  }

  // --- BUDGET ---
  if (action === 'simpanBudget') {
    const { error } = await supabase.from('budget').upsert(
      {
        family_id: familyId,
        kategori: payload.kategori,
        limit_bulanan: Number(payload.limitBulanan ?? payload.limit) || 0,
        updated: new Date().toISOString(),
      },
      { onConflict: 'family_id,kategori' },
    );
    if (error) throw error;
    return apiGet('budget');
  }

  if (action === 'hapusBudget') {
    const { error } = await supabase
      .from('budget')
      .delete()
      .eq('family_id', familyId)
      .eq('kategori', payload.kategori);
    if (error) throw error;
    return apiGet('budget');
  }

  // --- TABUNGAN ---
  if (action === 'simpanTabungan') {
    const id = payload.id || `TB-${Date.now()}`;
    const target = Number(payload.nominalTarget ?? payload.target) || 0;
    const terkumpul = Number(payload.terkumpul) || 0;
    const { error } = await supabase.from('tabungan').upsert({
      id,
      family_id: familyId,
      nama_target: payload.namaTarget || payload.nama,
      nominal_target: target,
      terkumpul,
      target_tanggal: payload.targetTanggal || null,
      pemilik: payload.pemilik || 'Berdua',
      status: target > 0 && terkumpul >= target ? 'TERCAPAI' : payload.status || 'AKTIF',
      updated: new Date().toISOString(),
    });
    if (error) throw error;
    return apiGet('tabungan');
  }

  if (action === 'tambahSetoranTabungan') {
    const tambah = Number(payload.nominal) || 0;
    const asal = String(payload.dompetAsal || '').trim().toLowerCase();
    const tujuan = String(payload.dompetTabungan || 'tabungan').trim().toLowerCase();
    if (tambah <= 0) throw new Error('Nominal setoran harus lebih dari 0.');
    if (!asal) throw new Error('Pilih dompet asal terlebih dahulu.');
    if (asal === tujuan) throw new Error('Dompet asal dan dompet tabungan tidak boleh sama.');

    const { data: g, error: gErr } = await supabase
      .from('tabungan')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', payload.idTarget)
      .single();
    if (gErr || !g) throw new Error('Target tabungan tidak ditemukan.');

    const baru = (Number(g.terkumpul) || 0) + tambah;
    const target = Number(g.nominal_target) || 0;
    await supabase
      .from('tabungan')
      .update({
        terkumpul: baru,
        status: target > 0 && baru >= target ? 'TERCAPAI' : 'AKTIF',
        updated: new Date().toISOString(),
      })
      .eq('family_id', familyId)
      .eq('id', g.id);

    const tfId = `TF-${Date.now().toString().slice(-6)}`;
    const tgl = getCurrentDateTimeStr();
    await supabase.from('transaksi').insert([
      {
        id: `${tfId}-OUT`,
        family_id: familyId,
        tanggal: tgl,
        oleh: g.pemilik || 'Berdua',
        device_role: g.pemilik || 'Berdua',
        tipe: 'KELUAR',
        nominal: tambah,
        keterangan: `Nabung (${g.nama_target}) ke ${tujuan.toUpperCase()}`,
        dompet: asal,
        kategori: 'Transfer',
      },
      {
        id: `${tfId}-IN`,
        family_id: familyId,
        tanggal: tgl,
        oleh: g.pemilik || 'Berdua',
        device_role: g.pemilik || 'Berdua',
        tipe: 'MASUK',
        nominal: tambah,
        keterangan: `Nabung (${g.nama_target}) dari ${asal.toUpperCase()}`,
        dompet: tujuan,
        kategori: 'Transfer',
      },
    ]);

    await adjustWalletBalance(familyId, asal, -tambah);
    await adjustWalletBalance(familyId, tujuan, tambah);

    const [tabungan, dashboard] = await Promise.all([
      apiGet('tabungan'),
      fetchDashboardSupabase(familyId),
    ]);
    return { tabungan, dashboard };
  }

  if (action === 'hapusTabungan') {
    const { data: row } = await supabase
      .from('tabungan')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', payload.id)
      .maybeSingle();

    if (row) {
      await supabase.from('riwayat_hapus').insert({
        id_hapus: `DEL-${Date.now()}`,
        family_id: familyId,
        sumber_tab: 'Tabungan',
        label_ringkas: `${row.nama_target} (Terkumpul ${row.terkumpul})`,
        data_json: row,
        dihapus_oleh: payload.oleh || 'WebApp',
      });
    }

    const { error } = await supabase
      .from('tabungan')
      .delete()
      .eq('family_id', familyId)
      .eq('id', payload.id);
    if (error) throw error;
    return apiGet('tabungan');
  }

  // --- PERHIASAN ---
  if (action === 'simpanPerhiasan' || action === 'updatePerhiasan') {
    const id = payload.id || `PH-${Date.now()}`;
    const { error } = await supabase.from('perhiasan').upsert({
      id,
      family_id: familyId,
      jenis: payload.jenis || 'Emas Antam',
      nama: payload.nama,
      qty: Number(payload.qty) || 1,
      harga_beli: Number(payload.hargaBeli ?? payload.harga_beli) || 0,
      tanggal_beli: payload.tanggalBeli || null,
      pemilik: payload.pemilik || 'Istri',
    });
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  if (action === 'hapusPerhiasan') {
    const { data: row } = await supabase
      .from('perhiasan')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', payload.id)
      .maybeSingle();

    if (row) {
      await supabase.from('riwayat_hapus').insert({
        id_hapus: `DEL-${Date.now()}`,
        family_id: familyId,
        sumber_tab: 'Perhiasan',
        label_ringkas: `${row.nama} [${row.jenis}]`,
        data_json: row,
        dihapus_oleh: payload.oleh || 'WebApp',
      });
    }

    const { error } = await supabase
      .from('perhiasan')
      .delete()
      .eq('family_id', familyId)
      .eq('id', payload.id);
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  // --- CICILAN ---
  if (action === 'simpanCicilan') {
    const id = payload.id || `CC-${Date.now()}`;
    const perBulan = Number(payload.perBulan ?? payload.cicilanPerBulan) || 0;
    const tenor = Math.max(1, Number(payload.tenor ?? payload.tenorBulan) || 1);
    const terbayar = Number(payload.terbayar ?? payload.terbayarBulan) || 0;
    const totalUtang = Number(payload.totalUtang) || perBulan * tenor;
    const { error } = await supabase.from('cicilan').upsert({
      id,
      family_id: familyId,
      nama_cicilan: payload.nama || payload.nama_cicilan,
      total_utang: totalUtang,
      cicilan_per_bulan: perBulan,
      tenor_bulan: tenor,
      terbayar_bulan: terbayar,
      tgl_jatuh_tempo: Number(payload.jatuhTempo ?? payload.tglJatuhTempo) || 1,
      sumber_dompet: String(payload.dompet ?? payload.sumberDompet ?? '').toLowerCase() || null,
      pemilik: payload.pemilik || 'Berdua',
      status: terbayar >= tenor ? 'LUNAS' : payload.status || 'AKTIF',
      bulan_terakhir_bayar: payload.bulanTerakhirBayar || null,
    });
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  if (action === 'bayarCicilan') {
    const idCicilan = String(payload.id || payload.cicilanId || '').trim();
    const { data: row, error: fetchErr } = await supabase
      .from('cicilan')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', idCicilan)
      .single();
    if (fetchErr || !row) throw new Error('Data cicilan tidak ditemukan.');

    const tenor = Math.max(1, Number(row.tenor_bulan) || 1);
    const terbayarLama = Math.max(0, Number(row.terbayar_bulan) || 0);
    const sisaTenor = Math.max(0, tenor - terbayarLama);
    if (sisaTenor <= 0) throw new Error('Cicilan ini sudah lunas.');

    const jumlahBulan = Math.min(
      sisaTenor,
      Math.max(1, parseInt(payload.jumlahBulan, 10) || 1),
    );
    const perBulanDefault = Number(row.cicilan_per_bulan) || 0;
    const totalBayar =
      Number(payload.nominal) > 0
        ? Number(payload.nominal)
        : perBulanDefault * jumlahBulan;
    const terbayarBaru = terbayarLama + jumlahBulan;
    const dompet = String(payload.dompet || row.sumber_dompet || '').toLowerCase();
    const pemilik = payload.aktor || row.pemilik || 'Berdua';
    const statusBaru = terbayarBaru >= tenor ? 'LUNAS' : 'AKTIF';
    const rawPeriode = String(payload.periode || getCurrentYm()).slice(0, 7);
    const periodeAkhir =
      jumlahBulan > 1 ? shiftYm(rawPeriode, jumlahBulan - 1) : rawPeriode;

    if (!dompet) throw new Error('Pilih dompet sumber terlebih dahulu.');

    const { error: updErr } = await supabase
      .from('cicilan')
      .update({
        terbayar_bulan: terbayarBaru,
        status: statusBaru,
        bulan_terakhir_bayar: periodeAkhir,
              })
      .eq('family_id', familyId)
      .eq('id', idCicilan);
    if (updErr) throw updErr;

    const labelPeriode =
      jumlahBulan > 1 ? `${rawPeriode} s/d ${periodeAkhir}` : rawPeriode;
    const labelTermin =
      jumlahBulan > 1
        ? `${terbayarLama + 1}-${terbayarBaru}/${tenor}`
        : `${terbayarBaru}/${tenor}`;

    await supabase.from('transaksi').insert({
      id: `TX-${Date.now().toString().slice(-6)}-CC`,
      family_id: familyId,
      tanggal: getCurrentDateTimeStr(),
      oleh: pemilik,
      device_role: pemilik,
      tipe: 'KELUAR',
      nominal: totalBayar,
      keterangan: `Bayar Cicilan: ${row.nama_cicilan} (${labelTermin}, ${jumlahBulan} bln) [${labelPeriode}]`,
      dompet,
      kategori: 'Tagihan & Rutin',
    });

    await adjustWalletBalance(familyId, dompet, -totalBayar);
    return fetchDashboardSupabase(familyId);
  }

  if (action === 'hapusCicilan') {
    const { data: row } = await supabase
      .from('cicilan')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', payload.id)
      .maybeSingle();

    if (row) {
      await supabase.from('riwayat_hapus').insert({
        id_hapus: `DEL-${Date.now()}`,
        family_id: familyId,
        sumber_tab: 'Cicilan',
        label_ringkas: `Cicilan: ${row.nama_cicilan}`,
        data_json: row,
        dihapus_oleh: payload.oleh || 'WebApp',
      });
    }

    const { error } = await supabase
      .from('cicilan')
      .delete()
      .eq('family_id', familyId)
      .eq('id', payload.id);
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  // --- TAGIHAN RUTIN ---
  if (action === 'simpanTagihan') {
    const id = payload.id || `TG-${Date.now()}`;
    const { error } = await supabase.from('tagihan_rutin').upsert({
      id,
      family_id: familyId,
      nama: String(payload.nama || '').trim(),
      nominal: Number(payload.nominal) || 0,
      jatuh_tempo: Math.min(31, Math.max(1, Number(payload.jatuhTempo) || 1)),
      kategori: payload.kategori || 'Tagihan & Rutin',
      dompet: String(payload.dompet || '').toLowerCase() || null,
      pemilik: payload.pemilik || 'Berdua',
      bulan_terakhir_bayar: payload.bulanTerakhirBayar || null,
    });
    if (error) throw error;
    return apiGet('tagihan');
  }

  if (action === 'bayarTagihan') {
    const { data: row, error: fetchErr } = await supabase
      .from('tagihan_rutin')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', payload.id)
      .single();
    if (fetchErr || !row) throw new Error('Tagihan tidak ditemukan.');

    const dompet = String(payload.dompet || row.dompet || '').toLowerCase();
    const nominal = Number(row.nominal) || 0;
    const bulanBayar = String(payload.bulan || getCurrentYm()).slice(0, 7);

    await supabase.from('transaksi').insert({
      id: `TX-${Date.now().toString().slice(-6)}-TG`,
      family_id: familyId,
      tanggal: getCurrentDateTimeStr(),
      oleh: row.pemilik || 'Berdua',
      device_role: row.pemilik || 'Berdua',
      tipe: 'KELUAR',
      nominal,
      keterangan: `Bayar Tagihan: ${row.nama}`,
      dompet: dompet || null,
      kategori: row.kategori || 'Tagihan & Rutin',
    });

    if (dompet) await adjustWalletBalance(familyId, dompet, -nominal);

    await supabase
      .from('tagihan_rutin')
      .update({
        bulan_terakhir_bayar: bulanBayar,
              })
      .eq('family_id', familyId)
      .eq('id', payload.id);

    const [tagihan, dashboard] = await Promise.all([
      apiGet('tagihan'),
      fetchDashboardSupabase(familyId),
    ]);
    return { tagihan, dashboard };
  }

  if (action === 'hapusTagihan') {
    const { error } = await supabase
      .from('tagihan_rutin')
      .delete()
      .eq('family_id', familyId)
      .eq('id', payload.id);
    if (error) throw error;
    return apiGet('tagihan');
  }

  if (action === 'syncHargaSaham') {
    const { data, error } = await supabase.functions.invoke('sync-saham', {
      body: { familyId },
    });
    if (error) {
      const { detail, status } = await extractEdgeFunctionError(error);
      if (status === 404) {
        throw new Error('Edge Function "sync-saham" belum di-deploy di Supabase.');
      }
      throw new Error(detail || error.message || 'Gagal sinkronisasi harga saham.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    const dashboard = await fetchDashboardSupabase(familyId);
    return { sync: data, dashboard };
  }

  if (action === 'scanStruk') {
    const { data, error } = await supabase.functions.invoke('scan-struk', {
      body: {
        base64Data: payload.base64Data,
        mimeType: payload.mimeType || 'image/jpeg',
      },
    });
    if (error) {
      const { detail, status } = await extractEdgeFunctionError(error);
      if (status === 404) {
        throw new Error(
          'Edge Function "scan-struk" belum di-deploy di Supabase.',
        );
      }
      if (status === 401) {
        throw new Error(
          detail ||
            'Akses ditolak (401). Coba login ulang atau deploy scan-struk dengan opsi --no-verify-jwt.',
        );
      }
      throw new Error(
        detail ||
          error.message ||
          'Edge Function scan-struk belum di-deploy atau GEMINI_API_KEY belum diset.',
      );
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  }

  if (action === 'scanMutasi') {
    const { data, error } = await supabase.functions.invoke('scan-mutasi', {
      body: {
        files: Array.isArray(payload.files) ? payload.files : [],
      },
    });
    if (error) {
      const { detail, status } = await extractEdgeFunctionError(error);
      if (status === 404) {
        throw new Error(
          'Edge Function "scan-mutasi" belum di-deploy di Supabase.',
        );
      }
      if (status === 401) {
        throw new Error(
          detail ||
            'Akses ditolak (401). Coba login ulang atau deploy scan-mutasi dengan opsi --no-verify-jwt.',
        );
      }
      throw new Error(
        detail ||
          error.message ||
          'Edge Function scan-mutasi belum di-deploy atau GEMINI_API_KEY belum diset.',
      );
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  }

  if (action === 'chatAI') {
    const { data, error } = await supabase.functions.invoke('chat-ai', {
      body: {
        messages: payload.messages || [],
        context: payload.context || {},
      },
    });
    if (error) {
      const { detail, status } = await extractEdgeFunctionError(error);
      if (status === 404) {
        throw new Error(
          'Edge Function "chat-ai" belum di-deploy di Supabase.',
        );
      }
      if (status === 401) {
        throw new Error(
          detail ||
            'Akses ditolak (401). Coba login ulang atau deploy chat-ai dengan opsi --no-verify-jwt.',
        );
      }
      throw new Error(
        detail ||
          error.message ||
          'Edge Function chat-ai belum di-deploy atau GEMINI_API_KEY belum diset.',
      );
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  }

  if (action === 'simpanKursUSD') {
    const nextKurs = Number(payload.kursUSD ?? payload.kurs);
    if (!Number.isFinite(nextKurs) || nextKurs <= 0) {
      throw new Error('Nilai kurs USD harus lebih dari 0.');
    }
    const { error } = await supabase.from('app_settings').upsert(
      {
        family_id: familyId,
        kurs_usd_idr: nextKurs,
      },
      { onConflict: 'family_id' },
    );
    if (error) throw error;
    return fetchDashboardSupabase(familyId);
  }

  throw new Error(`Action "${action}" belum dipetakan di adapter Supabase.`);
}

/**
 * Mengambil seluruh tabel data keluarga dari Supabase secara paralel untuk kebutuhan
 * backup ke file Excel.
 */
export async function exportAllTablesForBackup() {
  if (!isSupabaseEnabled || !supabase) {
    throw new Error('Backup Excel hanya tersedia saat terhubung ke Supabase.');
  }
  const familyId = await getFamilyId();

  const queries = [
    ['dompet', supabase.from('dompet').select('*').eq('family_id', familyId).order('kode', { ascending: true })],
    ['transaksi', supabase.from('transaksi').select('*').eq('family_id', familyId).order('tanggal', { ascending: true })],
    ['detail_belanja', supabase.from('detail_belanja').select('*').eq('family_id', familyId)],
    ['baca_transaksi', supabase.from('baca_transaksi').select('*').eq('family_id', familyId)],
    ['portofolio_saham', supabase.from('portofolio_saham').select('*').eq('family_id', familyId).order('ticker', { ascending: true })],
    ['riwayat_saham', supabase.from('riwayat_saham').select('*').eq('family_id', familyId).order('tanggal', { ascending: true })],
    ['log_transaksi_saham', supabase.from('log_transaksi_saham').select('*').eq('family_id', familyId).order('tanggal', { ascending: true })],
    ['perhiasan', supabase.from('perhiasan').select('*').eq('family_id', familyId)],
    ['cicilan', supabase.from('cicilan').select('*').eq('family_id', familyId)],
    ['budget', supabase.from('budget').select('*').eq('family_id', familyId)],
    ['tabungan', supabase.from('tabungan').select('*').eq('family_id', familyId)],
    ['tagihan_rutin', supabase.from('tagihan_rutin').select('*').eq('family_id', familyId)],
    ['riwayat_hapus', supabase.from('riwayat_hapus').select('*').eq('family_id', familyId).order('waktu_hapus', { ascending: false })],
    ['app_settings', supabase.from('app_settings').select('*').eq('family_id', familyId)],
  ];

  const results = await Promise.all(queries.map(([, q]) => q));
  const out = {};
  queries.forEach(([key], idx) => {
    if (results[idx].error) {
      throw new Error(`Gagal export tabel ${key}: ${results[idx].error.message}`);
    }
    out[key] = results[idx].data || [];
  });
  return out;
}
