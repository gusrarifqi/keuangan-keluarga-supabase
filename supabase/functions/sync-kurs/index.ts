import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const PAIRS: Array<{ code: string; symbol: string }> = [
  { code: 'USD', symbol: 'IDR=X' },
  { code: 'SGD', symbol: 'SGDIDR=X' },
  { code: 'EUR', symbol: 'EURIDR=X' },
  { code: 'JPY', symbol: 'JPYIDR=X' },
  { code: 'SAR', symbol: 'SARIDR=X' },
  { code: 'CNY', symbol: 'CNYIDR=X' },
  { code: 'GBP', symbol: 'GBPIDR=X' },
  { code: 'AUD', symbol: 'AUDIDR=X' },
];

/**
 * Mengambil kurs live satu pasangan mata uang terhadap IDR dari Yahoo Finance.
 */
async function fetchYahooRate(symbol: string): Promise<number | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol,
    )}?interval=1m&range=1d`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KeuanganKeluarga/1.0)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;

    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    if (!Number.isFinite(price) || price <= 0) return null;
    return Math.round(price * 100) / 100;
  } catch {
    return null;
  }
}

// Handler utama Edge Function: mengambil kurs seluruh mata uang secara paralel dan mengembalikannya dalam basis IDR
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const ratesIDR: Record<string, number> = {};

    await Promise.all(
      PAIRS.map(async ({ code, symbol }) => {
        const rate = await fetchYahooRate(symbol);
        if (rate !== null && rate > 0) {
          ratesIDR[code] = rate;
        }
      }),
    );

    if (!ratesIDR.USD) {
      throw new Error('Gagal mengambil kurs USD/IDR dari Yahoo Finance.');
    }

    if (!ratesIDR.SAR && ratesIDR.USD) {
      ratesIDR.SAR = Math.round((ratesIDR.USD / 3.75) * 100) / 100;
    }

    const todayWib = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    return new Response(
      JSON.stringify({
        base: 'IDR',
        date: todayWib,
        updatedAt: new Date().toISOString(),
        source: 'yahoo-live',
        ratesIDR,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Gagal mengambil kurs live.';
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
