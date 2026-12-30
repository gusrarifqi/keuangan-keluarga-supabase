import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PROMPT = [
  'Kamu adalah asisten pembaca struk belanja Indonesia.',
  'Ekstrak data dari gambar struk ini dan kembalikan HANYA JSON murni (tanpa markdown, tanpa ```json, tanpa teks tambahan) dengan format:',
  '{"toko":"Nama Toko/Minimarket","total":125000,"items":[{"nama":"Nama Barang","harga":15000}]}',
  'Aturan penting:',
  '- Semua angka (total dan harga) harus berupa integer Rupiah tanpa titik, koma, atau "Rp".',
  '- Jika ada kuantitas (misal 2x), masukkan total harga baris tersebut pada field "harga".',
  '- Abaikan baris subtotal, diskon jika tidak jelas, tunai, dan kembalian.',
  '- Jika nama toko tidak terlihat, isi "Transaksi".',
].join('\n');

// Handler utama Edge Function: menerima foto struk base64 dan mengekstrak toko, total, serta item via Gemini API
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
            'Secret GEMINI_API_KEY belum diset di Supabase Edge Function (scan-struk).',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const body = await req.json();
    const base64Data = String(body?.base64Data || '').trim();
    const mimeType = String(body?.mimeType || 'image/jpeg').trim();

    if (!base64Data) {
      return new Response(
        JSON.stringify({ error: 'Gambar struk kosong.' }),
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
      contents: [
        {
          parts: [
            { text: PROMPT },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    };

    // Mengirim permintaan pembacaan struk ke satu model Gemini tertentu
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

    // Mem-parsing dan menormalkan respons JSON Gemini menjadi `{ toko, total, items }`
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
      const toInt = (val: unknown) => {
        if (typeof val === 'number' && Number.isFinite(val)) {
          return Math.round(val);
        }
        const digits = String(val ?? '').replace(/[^0-9]/g, '');
        return digits ? parseInt(digits, 10) : 0;
      };

      return {
        toko: String(parsed?.toko || parsed?.ket || 'Transaksi').trim(),
        total: toInt(parsed?.total ?? parsed?.nominal),
        items: Array.isArray(parsed?.items)
          ? parsed.items
              .map((it: { nama?: unknown; harga?: unknown }) => ({
                nama: String(it?.nama || '').trim(),
                harga: toInt(it?.harga),
              }))
              .filter((it: { nama: string; harga: number }) => it.nama)
          : [],
      };
    };

    const tried = new Set<string>();
    const errorLog: string[] = [];
    let lastStatus = 500;
    let lastBody = '';
    let allNotFound = true;

    // Mencoba daftar kandidat model Gemini secara berurutan hingga satu berhasil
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

    // Auto-discover model flash aktif dari API key bila semua kandidat default 404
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
        error: `Gagal membaca struk [${errorLog.join(', ')}] (HTTP ${lastStatus}): ${lastBody.slice(0, 220)}`,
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
