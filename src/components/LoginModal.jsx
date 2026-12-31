import { useState } from 'react';
import { Users, User, Mail, Lock, Loader2, Sparkles } from 'lucide-react';
import { supabase } from '../supabaseClient';

/**
 * Halaman login dan pendaftaran akun (email/password & Google OAuth)
 * dengan pilihan mode akun Keluarga atau Pribadi.
 */
export default function LoginModal({ onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [accountType, setAccountType] = useState('keluarga'); // 'keluarga' | 'pribadi'
  const [displayName, setDisplayName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const isRegister = mode === 'register';

  // Berpindah antara tab Masuk dan Daftar Baru sekaligus mereset pesan error/info
  function switchMode(nextMode) {
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
  }

  // Menerjemahkan pesan error bawaan Supabase Auth ke Bahasa Indonesia yang jelas
  function formatAuthError(err, fallback) {
    const raw = String(err?.message || '').trim();
    const lower = raw.toLowerCase();
    if (lower.includes('invalid login credentials')) {
      return 'Email atau password salah. Silakan cek kembali.';
    }
    if (lower.includes('email not confirmed')) {
      return 'Email belum dikonfirmasi. Silakan cek inbox atau folder Spam kamu.';
    }
    if (
      lower.includes('user already registered') ||
      lower.includes('already been registered')
    ) {
      return 'Email ini sudah terdaftar. Silakan langsung masuk.';
    }
    if (lower.includes('password should be at least')) {
      return 'Password minimal 6 karakter.';
    }
    if (lower.includes('rate limit')) {
      return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
    }
    if (lower.includes('is invalid') || lower.includes('invalid email')) {
      return 'Alamat email tidak valid. Gunakan email aktif yang benar.';
    }
    return raw || fallback;
  }

  // Menangani proses login atau registrasi akun menggunakan email & password
  async function handleSubmit(e) {
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!supabase) {
      setErrorMsg('Supabase belum terkonfigurasi di environment.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      if (isRegister) {
        const cleanName = displayName.trim();
        if (!cleanName) {
          setErrorMsg('Nama panggilan / lengkap wajib diisi.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password minimal 6 karakter.');
          setLoading(false);
          return;
        }

        const cleanFamily =
          accountType === 'keluarga'
            ? familyName.trim() || cleanName
            : cleanName;

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: cleanName,
              full_name: cleanName,
              account_type: accountType,
              family_name: cleanFamily,
            },
          },
        });

        if (error) {
          setErrorMsg(formatAuthError(error, 'Gagal mendaftar akun baru.'));
          return;
        }

        if (data?.session) {
          // Sinkronkan nama keluarga ke tabel families jika session langsung aktif
          const dbName =
            accountType === 'keluarga'
              ? cleanFamily.toLowerCase().startsWith('keluarga')
                ? cleanFamily
                : `Keluarga ${cleanFamily}`
              : cleanName;

          await supabase
            .from('families')
            .update({ name: dbName })
            .eq('owner_user_id', data.session.user.id);

          onSuccess?.(data.session);
          return;
        }

        setInfoMsg(
          'Akun berhasil dibuat! Silakan cek inbox email untuk konfirmasi lalu login.',
        );
        setMode('login');
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMsg(formatAuthError(error, 'Email atau password salah.'));
        return;
      }

      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      onSuccess?.(data.session);
    } catch (err) {
      setErrorMsg(err?.message || 'Terjadi kesalahan. Coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  // Memulai alur autentikasi Google OAuth melalui Supabase
  async function handleGoogleAuth() {
    if (!supabase) {
      setErrorMsg('Supabase belum terkonfigurasi di environment.');
      return;
    }

    setGoogleLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setErrorMsg(error.message || 'Gagal memulai login Google.');
        setGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal terhubung ke Google.');
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-sm border border-[#EDE6DF]">
        {/* Branding */}
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#5C4636] to-[#8C6D56] flex items-center justify-center text-white shadow-sm shrink-0">
            <Sparkles className="w-5 h-5 text-[#F5DFC6]" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#2E241E] leading-tight">
              Keuangan Keluarga
            </h2>
            <p className="text-[11px] text-[#8A7E75]">
              Catat keuangan pribadi atau keluarga bersama
            </p>
          </div>
        </div>

        {/* Switch Masuk / Daftar */}
        <div className="grid grid-cols-2 gap-1 bg-[#EFE7DF]/80 p-1 rounded-2xl border border-[#E5DAD0]">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              !isRegister
                ? 'bg-white text-[#2E241E] shadow-xs'
                : 'text-[#8A7E75] hover:text-[#5C4636]'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              isRegister
                ? 'bg-white text-[#2E241E] shadow-xs'
                : 'text-[#8A7E75] hover:text-[#5C4636]'
            }`}
          >
            Daftar Baru
          </button>
        </div>

        {errorMsg ? (
          <div className="mt-3 rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-xs text-[#B85C4F] font-medium">
            {errorMsg}
          </div>
        ) : null}

        {infoMsg ? (
          <div className="mt-3 rounded-xl border border-[#4F7A5E]/30 bg-[#4F7A5E]/10 px-3 py-2 text-xs text-[#4F7A5E] font-medium">
            {infoMsg}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5">
          {isRegister && (
            <>
              {/* Pilih Jenis Akun: Keluarga / Sendiri */}
              <div>
                <span className="block text-[11px] font-semibold text-[#4A3B31] mb-1.5">
                  Aplikasi ini digunakan untuk:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountType('keluarga')}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      accountType === 'keluarga'
                        ? 'bg-[#FFFDF9] border-[#735844] ring-1 ring-[#735844]/20'
                        : 'bg-white border-[#E5DAD0] opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E241E]">
                      <Users className="w-3.5 h-3.5 text-[#735844]" />
                      Keluarga
                    </div>
                    <p className="text-[10px] text-[#8A7E75] mt-0.5 leading-snug">
                      Aktor: Suami, Istri & Anak
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccountType('pribadi')}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      accountType === 'pribadi'
                        ? 'bg-[#FFFDF9] border-[#735844] ring-1 ring-[#735844]/20'
                        : 'bg-white border-[#E5DAD0] opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E241E]">
                      <User className="w-3.5 h-3.5 text-[#735844]" />
                      Sendiri
                    </div>
                    <p className="text-[10px] text-[#8A7E75] mt-0.5 leading-snug">
                      Mode pribadi (1 user)
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#4A3B31]">
                  Nama Panggilan / Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={
                    accountType === 'keluarga'
                      ? 'Contoh: Gusra'
                      : 'Contoh: Budi'
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5DAD0] bg-white px-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
                />
              </div>

              {accountType === 'keluarga' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#4A3B31]">
                    Nama Keluarga{' '}
                    <span className="font-normal text-[#8A7E75]">
                      (opsional)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    placeholder="Contoh: Rifqi (tampil: Hi, Keluarga Rifqi)"
                    className="mt-1 w-full rounded-xl border border-[#E5DAD0] bg-white px-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[#4A3B31]">
              Email
            </label>
            <div className="relative mt-1">
              <Mail className="w-3.5 h-3.5 text-[#9A8E85] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-[#E5DAD0] bg-white pl-9 pr-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#4A3B31]">
              Password
            </label>
            <div className="relative mt-1">
              <Lock className="w-3.5 h-3.5 text-[#9A8E85] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={isRegister ? 6 : undefined}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? 'Minimal 6 karakter' : '••••••••'}
                className="w-full rounded-xl border border-[#E5DAD0] bg-white pl-9 pr-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="mt-2 w-full rounded-xl bg-gradient-to-r from-[#5C4636] to-[#735844] py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.99] transition disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading
              ? isRegister
                ? 'Mendaftarkan...'
                : 'Memverifikasi...'
              : isRegister
                ? 'Daftar Sekarang'
                : 'Masuk'}
          </button>
        </form>

        {/* Pemisah */}
        <div className="my-3 flex items-center gap-2">
          <div className="h-px flex-1 bg-[#E5DAD0]" />
          <span className="text-[10px] font-semibold text-[#9A8E85] uppercase tracking-wider">
            atau
          </span>
          <div className="h-px flex-1 bg-[#E5DAD0]" />
        </div>

        {/* Tombol Google */}
        <button
          type="button"
          onClick={handleGoogleAuth}
          disabled={loading || googleLoading}
          className="w-full rounded-xl bg-white border border-[#E5DAD0] py-2.5 px-3 text-xs font-semibold text-[#2E241E] shadow-xs hover:bg-[#F5F1EB] active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#735844]" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
          )}
          {googleLoading
            ? 'Menghubungkan ke Google...'
            : isRegister
              ? 'Daftar dengan Google'
              : 'Masuk dengan Google'}
        </button>
      </div>
    </div>
  );
}
