import { useState } from 'react';
import { supabase } from '../supabaseClient';

export default function LoginModal({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    if (!supabase) {
      setErrorMsg('Supabase belum terkonfigurasi di .env.local.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);

    if (error) {
      setErrorMsg(error.message || 'Gagal login akun keluarga.');
      return;
    }

    onSuccess?.(data.session);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-sm rounded-3xl bg-[#FAF8F5] p-6 shadow-2xl border border-[#EDE6DF]"
      >
        <h2 className="text-base font-bold text-[#2E241E]">
          Login Akun Keluarga
        </h2>
        <p className="mt-1 text-xs text-[#8A7E75]">
          Masuk untuk mengakses data dompet, transaksi, dan aset di Supabase.
        </p>

        {errorMsg ? (
          <div className="mt-3 rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-xs text-[#B85C4F] font-medium">
            {errorMsg}
          </div>
        ) : null}

        <label className="mt-4 block text-xs font-semibold text-[#4A3B31]">
          Email
        </label>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="keluarga@email.com"
          className="mt-1 w-full rounded-xl border border-[#E5DAD0] bg-white px-3 py-2.5 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
        />

        <label className="mt-3 block text-xs font-semibold text-[#4A3B31]">
          Password
        </label>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="mt-1 w-full rounded-xl border border-[#E5DAD0] bg-white px-3 py-2.5 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
        />

        <button
          type="submit"
          disabled={loading}
          className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#5C4636] to-[#735844] py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60"
        >
          {loading ? 'Memverifikasi...' : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
