import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/**
 * Mengonversi kode ticker aplikasi menjadi simbol Yahoo Finance (menambahkan `.JK` untuk saham IDX).
 */
function toYahooSymbol(ticker: string, pasar: string): string {
  const clean = String(ticker || '').trim().toUpperCase();
  const isIDX =
    String(pasar || '').toUpperCase() === 'IDX' || clean.startsWith('IDX:');
  const base = clean.replace(/^IDX:/i, '').replace(/\.JK$/i, '');
  if (!base) return '';
  return isIDX ? `${base}.JK` : base;
}

/**
 * Mengambil harga terakhir dan persentase perubahan harian sebuah simbol dari Yahoo Finance
 * dengan fallback dari `query1` ke `query2` serta mengembalikan alasan gagal bila ada.
 */
async function fetchYahooQuote(
  symbol: string,
): Promise<{
  quote: { price: number; changePct: number } | null;
  error?: string;
}> {
  if (!symbol) return { quote: null, error: 'Simbol kosong' };

  const endpoints = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol,
    )}?interval=1d&range=2d`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol,
    )}?interval=1m&range=1d`,
  ];

  let lastErr = 'Tidak ada data';
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KeuanganKeluarga/1.0)',
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }

      const json = await res.json();
      const meta = json?.chart?.result?.[0]?.meta;
      const price = Number(meta?.regularMarketPrice);
      if (!Number.isFinite(price) || price <= 0) {
        lastErr = 'regularMarketPrice kosong/invalid';
        continue;
      }

      const prevClose = Number(
        meta?.chartPreviousClose ?? meta?.previousClose ?? price,
      );
      const changePct =
        Number.isFinite(prevClose) && prevClose > 0
          ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
          : 0;

      return { quote: { price, changePct } };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  return { quote: null, error: lastErr };
}

// Handler utama Edge Function: memperbarui kurs USD, harga saham portofolio, dan snapshot harian riwayat_saham
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          error: 'Konfigurasi Supabase environment belum lengkap.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json().catch(() => ({}));
    let familyId = String(body?.familyId || '').trim();

    if (!familyId) {
      const authHeader = req.headers.get('Authorization') || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (token) {
        const { data: userData } = await admin.auth.getUser(token);
        const userId = userData?.user?.id;
        if (userId) {
          const { data: fam } = await admin
            .from('families')
            .select('id')
            .eq('owner_user_id', userId)
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
          if (fam?.id) familyId = fam.id;
        }
      }
    }

    if (!familyId) {
      return new Response(
        JSON.stringify({ error: 'familyId tidak ditemukan.' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // 1. Ambil kurs USD/IDR terbaru
    const { data: settings } = await admin
      .from('app_settings')
      .select('kurs_usd_idr')
      .eq('family_id', familyId)
      .maybeSingle();

    let kursUSD = Number(settings?.kurs_usd_idr) || 16000;
    const fxRes = await fetchYahooQuote('IDR=X');
    const fxQuote = fxRes.quote;
    if (fxQuote?.price && fxQuote.price > 10000) {
      kursUSD = Math.round(fxQuote.price * 100) / 100;
      const { error: fxErr } = await admin
        .from('app_settings')
        .upsert(
          {
            family_id: familyId,
            kurs_usd_idr: kursUSD,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'family_id' },
        );
      if (fxErr) {
        console.warn('[sync-saham] gagal update app_settings:', fxErr.message);
      }
    }

    // 2. Ambil seluruh posisi saham aktif
    const { data: positions, error: posErr } = await admin
      .from('portofolio_saham')
      .select('*')
      .eq('family_id', familyId);

    if (posErr) throw new Error(`Gagal baca portofolio_saham: ${posErr.message}`);
    if (!positions || positions.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          updatedCount: 0,
          kursUSD,
          message: 'Belum ada posisi saham.',
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Cache quote per simbol Yahoo agar ticker ganda (Suami/Istri) hanya di-fetch sekali
    const uniqueSymbols = Array.from(
      new Set(
        positions
          .map((p) => toYahooSymbol(p.ticker, p.pasar))
          .filter(Boolean),
      ),
    );
    const quoteMap = new Map<string, { price: number; changePct: number }>();
    const failedQuotes: Array<{ symbol: string; reason: string }> = [];

    await Promise.all(
      uniqueSymbols.map(async (sym) => {
        const res = await fetchYahooQuote(sym);
        if (res.quote) {
          quoteMap.set(sym, res.quote);
        } else {
          failedQuotes.push({ symbol: sym, reason: res.error || 'Gagal fetch' });
          console.warn(`[sync-saham] gagal fetch ${sym}:`, res.error);
        }
      }),
    );

    let updatedCount = 0;
    let failedUpdates = 0;
    const updateErrors: string[] = [];
    let totalModalIDR = 0;
    let totalNilaiIDR = 0;

    for (const p of positions) {
      const qty = Number(p.qty) || 0;
      if (qty <= 0) continue;

      const sym = toYahooSymbol(p.ticker, p.pasar);
      const q = quoteMap.get(sym);
      const isUSD = String(p.mata_uang || '').toUpperCase() === 'USD';
      const kurs = isUSD ? kursUSD : 1;
      const hargaAvg = Number(p.harga_beli_avg) || 0;
      const hargaSkrg = q?.price ?? (Number(p.harga_sekarang) || hargaAvg);
      const perubahan = q?.changePct ?? (Number(p.perubahan_persen) || 0);

      const modalIdr = qty * hargaAvg * kurs;
      const nilaiIdr = qty * hargaSkrg * kurs;
      const plIdr = nilaiIdr - modalIdr;

      totalModalIDR += modalIdr;
      totalNilaiIDR += nilaiIdr;

      const updatePayload = {
        harga_sekarang: hargaSkrg,
        perubahan_persen: perubahan,
        nilai_idr: Math.round(nilaiIdr),
        profil_loss_idr: Math.round(plIdr),
      };

      let updQuery = admin.from('portofolio_saham').update(updatePayload);
      if (p.id !== undefined && p.id !== null && String(p.id) !== '') {
        updQuery = updQuery.eq('id', p.id);
      } else {
        updQuery = updQuery
          .eq('family_id', familyId)
          .eq('ticker', p.ticker)
          .eq('sekuritas', p.sekuritas)
          .eq('pemilik', p.pemilik);
      }

      const { error: updErr } = await updQuery;

      if (updErr) {
        failedUpdates += 1;
        const msg = `${p.ticker}: ${updErr.message}`;
        updateErrors.push(msg);
        console.error(`[sync-saham] gagal update ${msg}`);
      } else if (q) {
        updatedCount += 1;
      }
    }

    if (positions.length > 0 && updatedCount === 0) {
      const detail =
        updateErrors.length > 0
          ? `Gagal update DB portofolio_saham: ${updateErrors[0]}`
          : failedQuotes.length > 0
            ? `Gagal ambil harga Yahoo Finance (${failedQuotes[0].symbol}: ${failedQuotes[0].reason})`
            : 'Tidak ada posisi saham aktif (qty > 0) yang diperbarui.';
      return new Response(
        JSON.stringify({
          error: detail,
          updatedCount,
          failedUpdates,
          totalSymbols: uniqueSymbols.length,
          fetchedQuotesCount: quoteMap.size,
          failedQuotes,
          updateErrors,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // 3. Catat snapshot harian ke riwayat_saham (WIB / Asia/Jakarta)
    const todayWib = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    const floatingPL = totalNilaiIDR - totalModalIDR;

    const { data: prevSnap } = await admin
      .from('riwayat_saham')
      .select('total_nilai_idr')
      .eq('family_id', familyId)
      .lt('tanggal', todayWib)
      .order('tanggal', { ascending: false })
      .limit(1)
      .maybeSingle();

    const prevNilai = Number(prevSnap?.total_nilai_idr) || 0;
    const dailyPct =
      prevNilai > 0
        ? Number((((totalNilaiIDR - prevNilai) / prevNilai) * 100).toFixed(2))
        : 0;

    const { data: todaySnap } = await admin
      .from('riwayat_saham')
      .select('id')
      .eq('family_id', familyId)
      .eq('tanggal', todayWib)
      .limit(1)
      .maybeSingle();

    if (todaySnap?.id) {
      const { error: snapUpdErr } = await admin
        .from('riwayat_saham')
        .update({
          sesi: 'CLOSE',
          total_modal_idr: Math.round(totalModalIDR),
          total_nilai_idr: Math.round(totalNilaiIDR),
          floating_pl_idr: Math.round(floatingPL),
          perubahan_hari_ini_persen: dailyPct,
        })
        .eq('id', todaySnap.id);
      if (snapUpdErr) {
        console.warn('[sync-saham] gagal update riwayat_saham:', snapUpdErr.message);
      }
    } else {
      const { error: snapInsErr } = await admin.from('riwayat_saham').insert({
        family_id: familyId,
        tanggal: todayWib,
        sesi: 'CLOSE',
        total_modal_idr: Math.round(totalModalIDR),
        total_nilai_idr: Math.round(totalNilaiIDR),
        floating_pl_idr: Math.round(floatingPL),
        perubahan_hari_ini_persen: dailyPct,
      });
      if (snapInsErr) {
        console.warn('[sync-saham] gagal insert riwayat_saham:', snapInsErr.message);
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        updatedCount,
        failedUpdates,
        totalSymbols: uniqueSymbols.length,
        fetchedQuotesCount: quoteMap.size,
        failedQuotes,
        updateErrors,
        kursUSD,
        tanggal: todayWib,
        updatedAt: new Date().toISOString(),
        totalNilaiIDR: Math.round(totalNilaiIDR),
        floatingPL: Math.round(floatingPL),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : JSON.stringify(err);
    return new Response(
      JSON.stringify({
        error: msg,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
