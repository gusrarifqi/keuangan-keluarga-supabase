import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const KATEGORI_KELUAR = [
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

const KATEGORI_MASUK = ['Pemasukan', 'Gaji', 'Bonus', 'Lain-lain'];

// Mengonversi nilai angka/string mutasi bank menjadi integer Rupiah non-negatif
const toInt = (val: unknown) => {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  const str = String(val ?? '').trim();
  // Tangani format Indonesia/Internasional dengan desimal .00 atau ,00 di akhir
  const withoutDec = str.replace(/[.,]\d{2}$/, '');
  const digits = withoutDec.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
};

// Memvalidasi tanggal YYYY-MM-DD, fallback ke tanggal hari ini (WIB)
const normalizeDate = (val: unknown) => {
  const s = String(val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
};

// Menyusun prompt ekstraksi e-statement PDF / screenshot mutasi mobile banking
const buildPrompt = () => {
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return [
    'Kamu adalah sistem pembaca mutasi rekening bank Indonesia (BCA, Mandiri/Livin, BNI, BRI, BSI, Seabank, Jago, Jenius, GoPay, OVO, Dana, ShopeePay, dll).',
    'Ekstrak SEMUA baris transaksi yang terlihat pada file PDF atau screenshot mutasi bank yang dilampirkan.',
    'Abaikan saldo awal, saldo akhir, ringkasan total debet/kredit, header tabel, dan nomor halaman.',
    '',
    'Kembalikan HANYA JSON murni (tanpa markdown, tanpa ```json, tanpa teks tambahan) dengan skema:',
    '{"bankTerdeteksi":"BCA","transaksi":[{"tgl":"YYYY-MM-DD","tipe":"KELUAR","nominal":50000,"ket":"QRIS Kopi Kenangan","kategori":"Makan & Minum"}]}',
    '',
    'Aturan ketat:',
    `- Jika tahun tidak tertulis pada mutasi, gunakan tahun dari hari ini (${today.slice(0, 4)}).`,
    '- `tipe`: hanya "KELUAR" (debit / DB / uang keluar / tanda minus) atau "MASUK" (kredit / CR / uang masuk / tanda plus).',
    '- `nominal`: integer Rupiah > 0 (tanpa titik, koma, Rp, atau sen .00).',
    '- `ket`: rapikan keterangan transaksi agar singkat dan mudah dibaca (contoh: "TRSF E-BANKING DB 12/04 KOPI KENANGAN" -> "Kopi Kenangan").',
    `- Kategori KELUAR valid: ${KATEGORI_KELUAR.join(', ')}.`,
    `- Kategori MASUK valid: ${KATEGORI_MASUK.join(', ')}.`,
    '- Jika tidak ada transaksi yang terbaca, kembalikan {"bankTerdeteksi":"","transaksi":[]}.',
  ].join('\n');
};

// Menormalkan daftar transaksi hasil parsing JSON dari Gemini
const normalizeTransactions = (rawList: unknown) => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const tipeRaw = String(r.tipe || 'KELUAR').toUpperCase();
      const tipe = tipeRaw === 'MASUK' ? 'MASUK' : 'KELUAR';
      const nominal = toInt(r.nominal);
      if (nominal <= 0) return null;

      const rawKat = String(r.kategori || '').trim();
      const kategori =
        tipe === 'MASUK'
          ? KATEGORI_MASUK.includes(rawKat)
            ? rawKat
            : 'Pemasukan'
          : KATEGORI_KELUAR.includes(rawKat)
            ? rawKat
            : 'Lain-lain';

      return {
        tgl: normalizeDate(r.tgl),
        tipe,
        nominal,
        ket: String(r.ket || '').trim().slice(0, 120) || 'Transaksi Mutasi',
        kategori,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
};

// Handler utama Edge Function: menerima 1–5 file PDF/gambar mutasi dan mengekstrak transaksi via Gemini
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error:
            'Secret GEMINI_API_KEY belum diset di Supabase Edge Function (scan-mutasi).',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const body = await req.json();
    const rawFiles = Array.isArray(body?.files)
      ? body.files
      : body?.base64Data
        ? [{ base64Data: body.base64Data, mimeType: body.mimeType }]
        : [];

    const validFiles = rawFiles
      .slice(0, 5)
      .map((f: { base64Data?: string; mimeType?: string }) => ({
        base64Data: String(f?.base64Data || '')
          .replace(/^data:[^;]+;base64,/, '')
          .trim(),
        mimeType: String(f?.mimeType || 'image/jpeg').trim(),
      }))
      .filter((f: { base64Data: string }) => f.base64Data.length > 0);

    if (validFiles.length === 0) {
      return new Response(
        JSON.stringify({
          error: 'File PDF atau gambar mutasi tidak boleh kosong.',
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const parts: Array<Record<string, unknown>> = [{ text: buildPrompt() }];
    for (const f of validFiles) {
      parts.push({
        inline_data: {
          mime_type: f.mimeType,
          data: f.base64Data,
        },
      });
    }

    const configuredModel = Deno.env.get('GEMINI_MODEL')?.trim();
    const initialModels = Array.from(
      new Set(
        [configuredModel, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'].filter(
          (m): m is string => Boolean(m),
        ),
      ),
    );

    const payload = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    };

    const tryModel = async (modelName: string) => {
      const cleanName = modelName.replace(/^models\//, '');
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanName}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      return { model: cleanName, ok: res.ok, status: res.status, text };
    };

    const parseGeminiOk = (rawBody: string) => {
      const json = JSON.parse(rawBody);
      const resParts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = resParts.find((p: { text?: string }) => p?.text);
      const rawText = String(textPart?.text || '')
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

      if (!rawText) {
        throw new Error('Respons AI kosong dari Gemini.');
      }

      const firstBrace = rawText.indexOf('{');
      const lastBrace = rawText.lastIndexOf('}');
      const jsonStr =
        firstBrace !== -1 && lastBrace > firstBrace
          ? rawText.slice(firstBrace, lastBrace + 1)
          : rawText;

      const parsed = JSON.parse(jsonStr);
      return {
        bankTerdeteksi: String(parsed?.bankTerdeteksi || '').trim(),
        transaksi: normalizeTransactions(parsed?.transaksi),
      };
    };

    const tried = new Set<string>();
    const errorLog: string[] = [];
    let lastStatus = 500;
    let lastBody = '';
    let allNotFound = true;

    const runCandidates = async (candidates: string[]) => {
      for (const candidate of candidates) {
        const clean = candidate.replace(/^models\//, '');
        if (!clean || tried.has(clean)) continue;
        tried.add(clean);

        const result = await tryModel(clean);
        lastStatus = result.status;
        lastBody = result.text;

        if (result.ok) {
          const normalized = parseGeminiOk(result.text);
          return new Response(JSON.stringify(normalized), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        errorLog.push(`${clean}: HTTP ${result.status}`);
        if (result.status !== 404) {
          allNotFound = false;
        }
        if (
          result.status !== 404 &&
          result.status !== 429 &&
          result.status !== 503
        ) {
          break;
        }
      }
      return null;
    };

    const initialRes = await runCandidates(initialModels);
    if (initialRes) return initialRes;

    if (allNotFound) {
      try {
        const listRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
        );
        if (listRes.ok) {
          const listJson = await listRes.json();
          const available = (listJson?.models || [])
            .filter(
              (m: { name?: string; supportedGenerationMethods?: string[] }) => {
                const name = String(m?.name || '').toLowerCase();
                const methods = Array.isArray(m?.supportedGenerationMethods)
                  ? m.supportedGenerationMethods
                  : [];
                return (
                  methods.includes('generateContent') &&
                  name.includes('flash') &&
                  !name.includes('tts') &&
                  !name.includes('image') &&
                  !name.includes('embedding') &&
                  !name.includes('audio') &&
                  !name.includes('live')
                );
              },
            )
            .map((m: { name: string }) => m.name.replace(/^models\//, ''))
            .sort((a: string, b: string) => b.localeCompare(a))
            .slice(0, 4);

          const discoveredRes = await runCandidates(available);
          if (discoveredRes) return discoveredRes;
        }
      } catch {
        // lanjut kembalikan error di bawah
      }
    }

    return new Response(
      JSON.stringify({
        error: `Gagal membaca mutasi [${errorLog.join(', ')}] (HTTP ${lastStatus}): ${lastBody.slice(0, 220)}`,
      }),
      {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : String(err),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
