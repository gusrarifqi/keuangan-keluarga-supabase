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
    const models = Array.from(
      new Set(
        [configuredModel, 'gemini-3.8-flash', 'gemini-2.5-flash'].filter(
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

    let lastStatus = 500;
    let lastBody = '';

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      lastStatus = res.status;
      lastBody = await res.text();

      if (res.ok) {
        const json = JSON.parse(lastBody);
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

        const normalized = {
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

        return new Response(JSON.stringify(normalized), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (lastStatus !== 404 && lastStatus !== 429 && lastStatus !== 503) {
        break;
      }
    }

    return new Response(
      JSON.stringify({
        error: `Gagal membaca struk (HTTP ${lastStatus}): ${lastBody.slice(0, 250)}`,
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
