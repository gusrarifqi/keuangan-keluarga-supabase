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

// Mengonversi nilai apa pun ke integer Rupiah non-negatif
const toInt = (val: unknown) => {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  const digits = String(val ?? '').replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
};

// Membangun system prompt untuk Asisten Keuangan Keluarga dengan konteks data terbaru
function buildSystemPrompt(context: Record<string, unknown>) {
  return [
    'Kamu adalah "Asisten Keuangan AI" di aplikasi Keuangan Keluarga berbahasa Indonesia.',
    'Gaya bicaramu ramah, ringkas, jelas, praktis, dan langsung ke inti (gunakan format Rupiah seperti Rp 35.000).',
    'Tugasmu ada 2:',
    '1. Menjawab pertanyaan & memberi insight akurat berdasarkan DATA KEUANGAN di bawah (saldo, pengeluaran bulan ini, pemasukan, kategori terbesar, cicilan, saham, saran hemat). Jangan mengarang angka yang tidak ada di data.',
    '2. Jika pengguna berniat MENCATAT transaksi baru (contoh: "beli kopi 35rb pakai BCA", "gajian masuk 8jt ke mandiri", "transfer 500rb dari bca ke gopay"), buat object `draftTx` agar pengguna bisa mengonfirmasi sebelum disimpan ke database.',
    '',
    'Kembalikan HANYA JSON murni (tanpa markdown, tanpa ```json, tanpa teks di luar JSON) dengan skema:',
    '{"reply":"Teks jawaban bahasa Indonesia","draftTx":null}',
    'Atau jika user ingin mencatat transaksi:',
    '{"reply":"Penjelasan singkat draft transaksi agar user cek dulu sebelum klik Simpan.","draftTx":{"tipe":"KELUAR","nominal":35000,"ket":"Kopi Kenangan","kategori":"Makan & Minum","dompet":"bca","dompetTujuan":"","biayaAdmin":0,"aktor":"Suami"}}',
    '',
    'Aturan ketat `draftTx`:',
    '- `tipe`: hanya "KELUAR", "MASUK", atau "TRANSFER".',
    '- `nominal`: integer Rupiah > 0 (contoh: "35rb" = 35000, "1,5jt" = 1500000). Jika user tidak menyebut nominal, set `draftTx` = null dan tanyakan nominalnya.',
    `- Kategori KELUAR valid: ${KATEGORI_KELUAR.join(', ')}.`,
    `- Kategori MASUK valid: ${KATEGORI_MASUK.join(', ')}.`,
    '- Untuk `TRANSFER`, isi `dompet` (kode asal), `dompetTujuan` (kode tujuan), `biayaAdmin` (integer >= 0), dan `kategori`: "Transfer".',
    '- Cocokkan `dompet` / `dompetTujuan` ke `kode` dompet yang ada di DATA KEUANGAN (huruf kecil). Jika tidak disebutkan, pakai kode dompet pertama atau kosongkan jika ragu.',
    '- `aktor`: pilih dari `actorOptions` di DATA KEUANGAN; jika tidak disebut, gunakan `defaultAktor`.',
    '- Jika user hanya bertanya / ngobrol biasa (bukan mencatat transaksi), WAJIB set `draftTx`: null.',
    '',
    'DATA KEUANGAN PENGGUNA:',
    JSON.stringify(context ?? {}),
  ].join('\n');
}

// Menormalkan object draftTx dari output Gemini agar aman dipakai di frontend
function normalizeDraftTx(
  raw: Record<string, unknown> | null | undefined,
  context: Record<string, unknown>,
) {
  if (!raw || typeof raw !== 'object') return null;

  const tipeRaw = String(raw.tipe || 'KELUAR').toUpperCase();
  const tipe =
    tipeRaw === 'MASUK' || tipeRaw === 'TRANSFER' ? tipeRaw : 'KELUAR';
  const nominal = toInt(raw.nominal);
  if (nominal <= 0) return null;

  const dompetList = Array.isArray(context?.dompet)
    ? (context.dompet as Array<{ kode?: string }>)
    : [];
  const validCodes = new Set(
    dompetList.map((d) => String(d?.kode || '').trim().toLowerCase()).filter(Boolean),
  );
  const defaultKode = dompetList[0]?.kode
    ? String(dompetList[0].kode).trim().toLowerCase()
    : '';

  const pickDompet = (val: unknown, fallback = '') => {
    const k = String(val || '').trim().toLowerCase();
    if (k && (validCodes.size === 0 || validCodes.has(k))) return k;
    return fallback;
  };

  const dompet = pickDompet(raw.dompet, defaultKode);
  const dompetTujuan =
    tipe === 'TRANSFER' ? pickDompet(raw.dompetTujuan, '') : '';
  const actorOptions = Array.isArray(context?.actorOptions)
    ? (context.actorOptions as string[])
    : [];
  const defaultAktor = String(context?.defaultAktor || actorOptions[0] || 'Suami');
  const rawAktor = String(raw.aktor || '').trim();
  const aktor =
    actorOptions.length > 0 && actorOptions.includes(rawAktor)
      ? rawAktor
      : rawAktor || defaultAktor;

  const rawKat = String(raw.kategori || '').trim();
  const validKat =
    tipe === 'TRANSFER'
      ? 'Transfer'
      : tipe === 'MASUK'
        ? KATEGORI_MASUK.includes(rawKat)
          ? rawKat
          : 'Pemasukan'
        : KATEGORI_KELUAR.includes(rawKat)
          ? rawKat
          : 'Lain-lain';

  return {
    tipe,
    nominal,
    ket:
      String(raw.ket || '').trim() ||
      (tipe === 'TRANSFER'
        ? 'Transfer antar dompet'
        : tipe === 'MASUK'
          ? 'Pemasukan'
          : 'Pengeluaran'),
    kategori: validKat,
    dompet,
    dompetTujuan,
    biayaAdmin: tipe === 'TRANSFER' ? toInt(raw.biayaAdmin) : 0,
    aktor,
  };
}

// Handler utama Edge Function: chat tanya-jawab & draft transaksi via Gemini API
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
            'Secret GEMINI_API_KEY belum diset di Supabase Edge Function (chat-ai).',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const body = await req.json();
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const context =
      body?.context && typeof body.context === 'object' ? body.context : {};

    const cleanedMessages = rawMessages
      .slice(-10)
      .map((m: { role?: string; text?: string }) => ({
        role: m?.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m?.text || '').trim().slice(0, 1000) }],
      }))
      .filter((m: { parts: Array<{ text: string }> }) => m.parts[0].text);

    if (cleanedMessages.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Pesan chat tidak boleh kosong.' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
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
      system_instruction: {
        parts: [{ text: buildSystemPrompt(context) }],
      },
      contents: cleanedMessages,
      generationConfig: {
        temperature: 0.35,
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
      const parts = json?.candidates?.[0]?.content?.parts || [];
      const textPart = parts.find((p: { text?: string }) => p?.text);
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
      const reply = String(
        parsed?.reply || 'Maaf, saya belum bisa memproses pesan itu.',
      ).trim();
      const draftTx = normalizeDraftTx(parsed?.draftTx, context);

      return { reply, draftTx };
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
        error: `Gagal menghubungi AI [${errorLog.join(', ')}] (HTTP ${lastStatus}): ${lastBody.slice(0, 220)}`,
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
