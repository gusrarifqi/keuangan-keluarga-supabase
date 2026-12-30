import { useEffect, useMemo, useState } from 'react';
import { Landmark, Smartphone, Banknote } from 'lucide-react';

const JSDELIVR_SVG = 'https://cdn.jsdelivr.net/npm/idn-finlogos@2/dist/icons';
const UNPKG_SVG = 'https://unpkg.com/idn-finlogos@2/dist/icons';
const JSDELIVR_PNG_4X = 'https://cdn.jsdelivr.net/npm/idn-finlogos@2/dist/png';
const IDN_LIB_BASE =
  'https://cdn.jsdelivr.net/gh/Adekabang/indonesia-logo-library@main';

/**
 * Membangun daftar URL fallback logo (SVG/PNG dari beberapa CDN) berdasarkan slug & path.
 */
function buildAutoLogos({ slugs = [], libPaths = [] }) {
  const urls = [];
  for (const slug of slugs) {
    urls.push(`${JSDELIVR_SVG}/${slug}.svg`);
  }
  for (const slug of slugs) {
    urls.push(`${UNPKG_SVG}/${slug}.svg`);
  }
  for (const slug of slugs) {
    urls.push(`${JSDELIVR_PNG_4X}/${slug}@4x.png`);
  }
  for (const path of libPaths) {
    urls.push(`${IDN_LIB_BASE}/${path}`);
  }
  return urls;
}

// Preset warna gradasi & referensi logo untuk bank, e-wallet, dan sekuritas populer
const BRAND_STYLES = [
  {
    match: /(bri|britama)/i,
    short: 'BRI',
    bg: 'from-[#0B3C8C] via-[#1358C2] to-[#2B7DE9]',
    slugs: ['bri'],
    libPaths: ['Bank/Bank%20Logo/BRI.png'],
  },
  {
    match: /bni/i,
    short: 'BNI',
    bg: 'from-[#0D5C63] via-[#16878F] to-[#E86F2C]',
    slugs: ['bni'],
    libPaths: ['Bank/Bank%20Logo/BNI.png'],
  },
  {
    match: /bca\s*digital|blu\b/i,
    short: 'BLU',
    bg: 'from-[#006F78] via-[#00A5B5] to-[#3CD3DF]',
    slugs: ['blu', 'bca-digital'],
    libPaths: ['Bank/Bank%20Logo/Blu%20by%20BCA.png'],
  },
  {
    match: /bca/i,
    short: 'BCA',
    bg: 'from-[#0A357A] via-[#1254B8] to-[#2E7CE8]',
    slugs: ['bca'],
    libPaths: ['Bank/Bank%20Logo/BCA.png'],
  },
  {
    match: /mandiri/i,
    short: 'MDR',
    bg: 'from-[#103263] via-[#1B4F96] to-[#E6B12E]',
    slugs: ['mandiri'],
    libPaths: ['Bank/Bank%20Logo/Mandiri.png'],
  },
  {
    match: /bsi|syariah\s*indonesia/i,
    short: 'BSI',
    bg: 'from-[#005B52] via-[#008275] to-[#29A89B]',
    slugs: ['bsi'],
    libPaths: ['Bank/Bank%20Logo/BSI.png'],
  },
  {
    match: /seabank/i,
    short: 'SB',
    bg: 'from-[#C84B14] via-[#EA6220] to-[#FF8A3D]',
    slugs: ['seabank'],
    libPaths: ['Bank/Bank%20Logo/SeaBank.png'],
  },
  {
    match: /jago/i,
    short: 'JAGO',
    bg: 'from-[#C77D00] via-[#E8A317] to-[#FFC83D]',
    slugs: ['jago'],
    libPaths: ['Bank/Bank%20Logo/Jago.png'],
  },
  {
    match: /krom/i,
    short: 'KROM',
    bg: 'from-[#3B2FD1] via-[#5446E5] to-[#7B6CF6]',
    slugs: ['krom'],
    libPaths: ['Bank/Bank%20Logo/Krom.png'],
  },
  {
    match: /octo|cimb/i,
    short: 'CIMB',
    bg: 'from-[#6B121D] via-[#9E1B2B] to-[#C93647]',
    slugs: ['cimb-niaga', 'cimb'],
    libPaths: ['Bank/Bank%20Logo/CIMB%20Niaga.png'],
  },
  {
    match: /jenius|btpn|smbc/i,
    short: 'JNS',
    bg: 'from-[#0B5FA5] via-[#147FD6] to-[#38A3F1]',
    slugs: ['jenius', 'btpn'],
    libPaths: ['Bank/Bank%20Logo/Jenius.png'],
  },
  {
    match: /permata/i,
    short: 'PMT',
    bg: 'from-[#1F4E2B] via-[#2E7D32] to-[#57A95B]',
    slugs: ['permata'],
    libPaths: ['Bank/Bank%20Logo/Permata.png'],
  },
  {
    match: /danamon/i,
    short: 'DNM',
    bg: 'from-[#B84A00] via-[#E66300] to-[#FF9436]',
    slugs: ['danamon'],
    libPaths: ['Bank/Bank%20Logo/Danamon.png'],
  },
  {
    match: /\bbtn\b/i,
    short: 'BTN',
    bg: 'from-[#0B3C8C] via-[#1557B0] to-[#E6B12E]',
    slugs: ['btn'],
    libPaths: ['Bank/Bank%20Logo/BTN.png'],
  },
  {
    match: /mega\b/i,
    short: 'MEGA',
    bg: 'from-[#8F3A00] via-[#D96000] to-[#F7A41E]',
    slugs: ['mega'],
    libPaths: ['Bank/Bank%20Logo/Bank%20Mega.png'],
  },
  {
    match: /superbank/i,
    short: 'SUP',
    bg: 'from-[#0B4F3B] via-[#0E7A5A] to-[#21B585]',
    slugs: ['superbank'],
    libPaths: [],
  },
  {
    match: /allo/i,
    short: 'ALLO',
    bg: 'from-[#9A1B56] via-[#D62473] to-[#F263A2]',
    slugs: ['allo-bank', 'allobank'],
    libPaths: ['Bank/Bank%20Logo/Allo%20Bank.png'],
  },
  {
    match: /neobank|neo\s*commerce|\bbnc\b/i,
    short: 'NEO',
    bg: 'from-[#A17800] via-[#E0AC00] to-[#FFD23F]',
    slugs: ['neobank', 'bank-neo-commerce'],
    libPaths: ['Bank/Bank%20Logo/Bank%20Neo%20Commerce.png'],
  },
  {
    match: /gopay/i,
    short: 'GP',
    bg: 'from-[#007A6E] via-[#00A896] to-[#26C6DA]',
    slugs: ['gopay'],
    libPaths: ['Payment%20Channel/E-Wallet/Gopay.png'],
  },
  {
    match: /\bovo\b/i,
    short: 'OVO',
    bg: 'from-[#3B1D7A] via-[#5428A8] to-[#7846D4]',
    slugs: ['ovo'],
    libPaths: ['Payment%20Channel/E-Wallet/OVO.png'],
  },
  {
    match: /\bdana\b/i,
    short: 'DANA',
    bg: 'from-[#0A67B5] via-[#108EE9] to-[#42B0FF]',
    slugs: ['dana'],
    libPaths: ['Payment%20Channel/E-Wallet/DANA.png'],
  },
  {
    match: /shopee\s*pay|spay/i,
    short: 'SPAY',
    bg: 'from-[#B83214] via-[#EE4D2D] to-[#FF784F]',
    slugs: ['shopeepay'],
    libPaths: ['Payment%20Channel/E-Wallet/ShopeePay.png'],
  },
  {
    match: /linkaja/i,
    short: 'LAJA',
    bg: 'from-[#991119] via-[#E01E26] to-[#F55960]',
    slugs: ['linkaja'],
    libPaths: ['Payment%20Channel/E-Wallet/LinkAja.png'],
  },
  {
    match: /isaku|i\.saku/i,
    short: 'ISKU',
    bg: 'from-[#0A4D9C] via-[#1272D9] to-[#F3A81D]',
    slugs: ['isaku'],
    libPaths: [],
  },
  {
    match: /stockbit/i,
    short: 'SB',
    bg: 'from-[#0A5C36] via-[#138A52] to-[#28B872]',
    slugs: ['stockbit'],
    libPaths: [],
  },
  {
    match: /ajaib/i,
    short: 'AJB',
    bg: 'from-[#0D4A8A] via-[#1976D2] to-[#42A5F5]',
    slugs: ['ajaib'],
    libPaths: [],
  },
  {
    match: /mirae/i,
    short: 'M',
    bg: 'from-[#0E2F6E] via-[#184EA8] to-[#2A72D6]',
    slugs: ['mirae-asset', 'mirae'],
    libPaths: [],
  },
  {
    match: /(sar|riyal)/i,
    short: 'SAR',
    bg: 'from-[#0F5E3B] via-[#168052] to-[#24A16A]',
    slugs: [],
    libPaths: [],
  },
];

const FALLBACK_THEMES = [
  'from-[#4B392C] via-[#6E5340] to-[#8C6D56]',
  'from-[#354F44] via-[#4F7A5E] to-[#6B9479]',
  'from-[#5C3A35] via-[#8C4F46] to-[#B85C4F]',
  'from-[#3A4A5C] via-[#4F6882] to-[#6E89A6]',
  'from-[#5A4326] via-[#8A6538] to-[#B5894E]',
];

// Menghasilkan nilai hash deterministik untuk memilih tema warna fallback
function hashText(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Menentukan tema gradasi, badge singkat, dan kandidat logo otomatis
 * berdasarkan kode atau nama dompet.
 */
export function resolveWalletTheme(item) {
  const kode = String(item?._kode ?? item?.kode ?? '')
    .trim()
    .toUpperCase();
  const nama = String(
    item?._nama ?? item?.nama ?? item?.Nama_Dompet ?? '',
  ).trim();
  const hay = `${kode} ${nama}`.trim();
  const preset = BRAND_STYLES.find((p) => p.match.test(hay));
  if (preset) {
    return {
      bg: preset.bg,
      badge: preset.short,
      short: preset.short,
      isPreset: true,
      autoLogos: buildAutoLogos(preset),
    };
  }

  const cleanCode = (kode || nama || 'W')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  const short = cleanCode.slice(0, 3) || 'W';
  const bg = FALLBACK_THEMES[hashText(hay || short) % FALLBACK_THEMES.length];
  return {
    bg,
    badge: short,
    short,
    isPreset: false,
    autoLogos: [],
  };
}

/**
 * Menampilkan logo bank/e-wallet/sekuritas dengan mekanisme fallback berurutan
 * ke beberapa URL CDN lalu ikon generik jika semua gagal dimuat.
 */
export default function WalletLogo({
  item,
  jenis = 'Bank',
  theme: themeProp,
  className = 'w-[56px] h-10',
}) {
  const theme = useMemo(
    () => themeProp || resolveWalletTheme(item),
    [themeProp, item],
  );
  const customLogo = String(
    item?.logoUrl || item?.iconUrl || item?.logo || '',
  ).trim();

  const candidateKey = `${customLogo}|${(theme.autoLogos || []).join('|')}`;
  const candidates = useMemo(() => {
    const list = [];
    if (customLogo) list.push(customLogo);
    if (Array.isArray(theme.autoLogos)) list.push(...theme.autoLogos);
    return [...new Set(list.filter(Boolean))];
  }, [customLogo, theme]);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [candidateKey]);

  const activeSrc = candidates[attempt] || '';

  const FallbackIcon =
    jenis === 'Tunai' ? Banknote : jenis === 'E-Wallet' ? Smartphone : Landmark;

  if (activeSrc) {
    return (
      <div
        className={`${className} rounded-xl bg-white p-0.5 border border-white/50 shadow-sm flex items-center justify-center shrink-0 overflow-hidden`}
        title={item?._nama || item?.nama || item?._kode || item?.kode}
      >
        <img
          src={activeSrc}
          alt={item?._nama || item?.nama || item?._kode || item?.kode || 'Logo'}
          decoding="async"
          onError={() => setAttempt((prev) => prev + 1)}
          className="w-full h-full object-contain scale-[1.2] select-none"
        />
      </div>
    );
  }

  return (
    <div
      className="w-10 h-10 rounded-xl bg-white/18 backdrop-blur-xs border border-white/25 flex flex-col items-center justify-center shrink-0 leading-none"
      title={item?._nama || item?.nama || item?._kode || item?.kode}
    >
      {theme.isPreset ? (
        <span className="text-[10px] font-black tracking-tight text-white">
          {theme.badge || theme.short}
        </span>
      ) : (
        <>
          <FallbackIcon className="w-3.5 h-3.5 text-white/90 mb-0.5" />
          <span className="text-[8px] font-bold tracking-tight text-white/90">
            {theme.badge || theme.short}
          </span>
        </>
      )}
    </div>
  );
}
