import { useEffect, useState } from 'react';
import {
  TrendingUp,
  Gem,
  Landmark,
  RefreshCw,
  UserCog,
  Users,
  User,
  LogOut,
  Check,
  Loader2,
  X,
  Download,
} from 'lucide-react';
import { downloadBackupExcel } from '../utils/exportExcel';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/**
 * Halaman profil pengguna & ringkasan kekayaan: edit data user/mode keluarga,
 * pantau saldo/saham/perhiasan, export backup Excel (.xlsx), dan logout.
 */
export default function ProfilePage({
  dashboard,
  onRefresh,
  session,
  userProfile,
  onUpdateProfile,
  onLogout,
}) {
  const saham = dashboard?.saham || {};
  const perhiasan = dashboard?.perhiasan || {};
  const pl = Number(saham.totalPL) || 0;

  const isPribadi = userProfile?.accountType === 'pribadi';
  const email = session?.user?.email || '';

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || '',
  );
  const [accountType, setAccountType] = useState(
    userProfile?.accountType || 'keluarga',
  );
  const [familyName, setFamilyName] = useState(userProfile?.familyName || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState('');
  const [exportErr, setExportErr] = useState('');

  useEffect(() => {
    setDisplayName(userProfile?.displayName || '');
    setAccountType(userProfile?.accountType || 'keluarga');
    setFamilyName(userProfile?.familyName || '');
  }, [
    userProfile?.displayName,
    userProfile?.accountType,
    userProfile?.familyName,
  ]);

  // Memvalidasi dan menyimpan perubahan profil user (nama, mode akun, nama keluarga)
  async function handleSave(e) {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName) {
      setErrorMsg('Nama user tidak boleh kosong.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setSavedMsg('');
    try {
      await onUpdateProfile?.({
        displayName: cleanName,
        accountType,
        familyName:
          accountType === 'keluarga'
            ? familyName.trim() || cleanName
            : cleanName,
      });
      setSavedMsg('Data user berhasil diperbarui.');
      setEditing(false);
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal memperbarui data user.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {/* Header Profil */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-bold text-[#2E241E] truncate">
              {isPribadi
                ? userProfile?.displayName || 'Pengguna'
                : userProfile?.greetingLabel?.replace(/^Hi,\s*/i, '') ||
                  dashboard?.familyName ||
                  'Keuangan Keluarga'}
            </h2>
          </div>
          <p className="text-[11px] text-[#8A7E75] mt-0.5 truncate">
            {isPribadi
              ? 'Mode Sendiri (Pribadi)'
              : 'Mode Keluarga • Suami, Istri & Anak'}
          </p>
          {email && (
            <p className="text-[10px] text-[#9A8E85] truncate mt-0.5">{email}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onUpdateProfile && (
            <button
              type="button"
              onClick={() => {
                setEditing((prev) => !prev);
                setErrorMsg('');
              }}
              className="p-2 rounded-xl bg-[#F3ECE5] text-[#735844] active:scale-95 transition"
              title="Edit data user"
            >
              {editing ? (
                <X className="w-4 h-4" />
              ) : (
                <UserCog className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 rounded-xl bg-[#F3ECE5] text-[#8C6D56] active:scale-95 transition"
            title="Sinkronkan ulang"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-[#4F7A5E]/30 bg-[#4F7A5E]/10 px-3 py-2 text-xs text-[#4F7A5E] font-semibold flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          {savedMsg}
        </div>
      )}

      {/* Form Edit Data User */}
      {editing && onUpdateProfile && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-3 shadow-xs tab-fade-in"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#735844]">
            <UserCog className="w-4 h-4" /> Edit Data User
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-xs text-[#B85C4F] font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold text-[#4A3B31] block mb-1">
              Nama User
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nama panggilan / lengkap"
              className="w-full rounded-xl border border-[#E5DAD0] bg-[#FAF8F5] px-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
            />
          </div>

          <div>
            <span className="text-[11px] font-semibold text-[#4A3B31] block mb-1.5">
              Penggunaan Aplikasi
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAccountType('keluarga')}
                className={`p-2.5 rounded-xl border text-left transition ${
                  accountType === 'keluarga'
                    ? 'bg-[#FAF8F5] border-[#735844] ring-1 ring-[#735844]/20'
                    : 'bg-white border-[#E5DAD0] opacity-70'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E241E]">
                  <Users className="w-3.5 h-3.5 text-[#735844]" />
                  Keluarga
                </div>
                <div className="text-[10px] text-[#8A7E75] mt-0.5">
                  Suami, Istri & Anak
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAccountType('pribadi')}
                className={`p-2.5 rounded-xl border text-left transition ${
                  accountType === 'pribadi'
                    ? 'bg-[#FAF8F5] border-[#735844] ring-1 ring-[#735844]/20'
                    : 'bg-white border-[#E5DAD0] opacity-70'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2E241E]">
                  <User className="w-3.5 h-3.5 text-[#735844]" />
                  Sendiri
                </div>
                <div className="text-[10px] text-[#8A7E75] mt-0.5">
                  Mode pribadi
                </div>
              </button>
            </div>
          </div>

          {accountType === 'keluarga' && (
            <div>
              <label className="text-[11px] font-semibold text-[#4A3B31] block mb-1">
                Nama Keluarga
              </label>
              <input
                type="text"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="Contoh: Rifqi"
                className="w-full rounded-xl border border-[#E5DAD0] bg-[#FAF8F5] px-3 py-2 text-sm text-[#2E241E] outline-none focus:border-[#735844]"
              />
              <p className="text-[10px] text-[#8A7E75] mt-1">
                Tampil di header sebagai{' '}
                <span className="font-semibold text-[#5C4636]">
                  Hi,{' '}
                  {(familyName.trim() || displayName.trim() || 'User')
                    .toLowerCase()
                    .startsWith('keluarga')
                    ? familyName.trim() || displayName.trim() || 'User'
                    : `Keluarga ${familyName.trim() || displayName.trim() || 'User'}`}
                </span>
              </p>
            </div>
          )}

          {accountType === 'pribadi' && (
            <p className="text-[10px] text-[#8A7E75]">
              Tampil di header sebagai{' '}
              <span className="font-semibold text-[#5C4636]">
                Hi, {displayName.trim() || 'User'}
              </span>
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="flex-1 py-2 rounded-xl bg-[#F3ECE5] text-[#735844] text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-xl bg-gradient-to-r from-[#5C4636] to-[#735844] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {saving ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      )}

      {/* Ringkasan Kekayaan */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8C6D56]">
          <Landmark className="w-4 h-4" /> Ringkasan Kekayaan
        </div>
        <div className="text-2xl font-bold">
          {rp(dashboard?.totalKekayaan ?? 0)}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EDE6DF]">
          <div>
            <div className="text-[11px] text-[#8A7E75]">
              Saldo Bank & Dompet
            </div>
            <div className="text-sm font-semibold">
              {rp(dashboard?.totalSaldoBank ?? 0)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8A7E75]">Sisa Cicilan</div>
            <div className="text-sm font-semibold text-[#B85C4F]">
              {rp(dashboard?.cicilan?.totalSisaUtang ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Portofolio Saham */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8C6D56]">
          <TrendingUp className="w-4 h-4" /> Portofolio Saham
        </div>
        <div className="flex justify-between items-baseline">
          <span className="text-sm font-bold">{rp(saham.totalNilai ?? 0)}</span>
          <span
            className={`text-xs font-semibold ${pl >= 0 ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'}`}
          >
            P/L: {pl >= 0 ? '+' : ''}
            {rp(pl)}
          </span>
        </div>
        <div className="text-[11px] text-[#8A7E75]">
          Modal: {rp(saham.totalModal ?? 0)} • {(saham.list || []).length}{' '}
          emiten
        </div>
      </div>

      {/* Aset Perhiasan */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-1">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8C6D56]">
          <Gem className="w-4 h-4" /> Aset Perhiasan
        </div>
        <div className="text-sm font-bold">{rp(perhiasan.totalNilai ?? 0)}</div>
        <div className="text-[11px] text-[#8A7E75]">
          {(perhiasan.list || []).length} item tercatat
        </div>
      </div>

      {/* Backup Database ke Excel */}
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C6D56]">
              <Download className="w-4 h-4" /> Backup Database (.xlsx)
            </div>
            <p className="text-[10px] text-[#8A7E75] mt-0.5">
              Export semua tabel ke 1 file Excel multi-sheet (siap di-import ke Google Sheets)
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              setExportErr('');
              setExportMsg('');
              try {
                const { filename, tableCount } = await downloadBackupExcel();
                setExportMsg(`Berhasil export ${tableCount} sheet (${filename})`);
                setTimeout(() => setExportMsg(''), 4000);
              } catch (err) {
                setExportErr(err?.message || 'Gagal mengekspor data ke Excel.');
              } finally {
                setExporting(false);
              }
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#735844] text-white text-xs font-semibold active:scale-95 transition disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exporting ? 'Export...' : 'Export'}
          </button>
        </div>

        {exportMsg && (
          <div className="rounded-xl border border-[#4F7A5E]/30 bg-[#4F7A5E]/10 px-3 py-2 text-[11px] text-[#4F7A5E] font-medium flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{exportMsg}</span>
          </div>
        )}
        {exportErr && (
          <div className="rounded-xl border border-[#B85C4F]/30 bg-[#B85C4F]/10 px-3 py-2 text-[11px] text-[#B85C4F] font-medium">
            {exportErr}
          </div>
        )}
      </div>

      {onLogout && session && (
        <button
          type="button"
          onClick={onLogout}
          className="w-full py-2.5 rounded-2xl bg-[#FDF2F0] border border-[#B85C4F]/25 text-[#B85C4F] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
        >
          <LogOut className="w-4 h-4" /> Keluar Akun
        </button>
      )}
    </div>
  );
}
