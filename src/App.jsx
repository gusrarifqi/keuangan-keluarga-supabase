import QuickMenu from './components/QuickMenu';
import PullToRefresh from './components/PullToRefresh';
import AIChatAssistant from './components/AIChatAssistant';
import AddTxModal from './components/AddTxModal';
import TxDetailModal from './components/TxDetailModal';
import LoadingOverlay from './components/LoadingOverlay';
import CicilanPage from './pages/CicilanPage';
import BudgetPage from './pages/BudgetPage';
import ProfilePage from './pages/ProfilePage';
import SahamPage from './pages/SahamPage';
import TagihanPage from './pages/TagihanPage';
import TabunganPage from './pages/TabunganPage';
import PerhiasanPage from './pages/PerhiasanPage';
import KategoriChart from './components/KategoriChart';
import TrenPengeluaranCard from './components/TrenPengeluaranCard';
import TrashModal from './components/TrashModal';
import TransaksiPage from './pages/TransaksiPage';
import KalenderTransaksi from './components/KalenderTransaksi';
import DompetPage from './pages/DompetPage';
import KursPage from './pages/KursPage';
import LoginModal from './components/LoginModal';
import { supabase, isSupabaseEnabled } from './supabaseClient';
import {
  apiGet,
  apiPost,
  clearSupabaseFamilyCache,
  DEFAULT_KURS_USD,
  updateUserProfile,
} from './api';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Camera,
  PenLine,
  X,
  RefreshCw,
  Trash2,
  Eye,
  EyeOff,
  Bell,
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
  Check,
  Loader2,
  LogOut,
  Menu,
  Sun,
  Moon,
  PiggyBank,
} from 'lucide-react';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

// Mengubah format periode YYYY-MM menjadi label singkat seperti "Des 2026"
const formatBulanLabel = (ym) => {
  if (!ym || !ym.includes('-')) return ym || '';
  const bulan = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const [y, m] = ym.split('-').map(Number);
  return `${bulan[m - 1]} ${y}`;
};

// Mengecek apakah transaksi sudah ditandai dibaca oleh aktor tertentu
const isSudahDibaca = (tx, aktor) => {
  const sb = tx?.statusBaca || {};
  return aktor === 'Istri'
    ? Boolean(sb.Istri ?? sb.istri)
    : Boolean(sb.Suami ?? sb.suami);
};

/**
 * Komponen utama aplikasi: mengelola autentikasi, sinkronisasi data dashboard,
 * navigasi tab, modal global, dan aksi CRUD lintas halaman.
 */
export default function App() {
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(!isSupabaseEnabled);
  const [openAddTx, setOpenAddTx] = useState(false);
  const [tab, setTab] = useState('dashboard');
  const [navTransition, setNavTransition] = useState('tab-fade-in');

  const PRIMARY_TABS = ['dashboard', 'dompet', 'riwayat', 'profile'];
  const navigateTo = useCallback(
    (nextTab) => {
      if (nextTab === tab) return;
      const fromIdx = PRIMARY_TABS.indexOf(tab);
      const toIdx = PRIMARY_TABS.indexOf(nextTab);

      if (fromIdx !== -1 && toIdx !== -1) {
        setNavTransition(toIdx > fromIdx ? 'tab-slide-left' : 'tab-slide-right');
      } else if (toIdx === -1) {
        setNavTransition('page-push-in');
      } else {
        setNavTransition('page-pop-in');
      }
      setTab(nextTab);
    },
    [tab],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState(() => {
    try {
      const raw = localStorage.getItem('keuangan_cache_v1');
      return raw ? JSON.parse(raw)?.dashboard ?? null : null;
    } catch {
      return null;
    }
  });
  const [tagihan, setTagihan] = useState(() => {
    try {
      const raw = localStorage.getItem('keuangan_cache_v1');
      const arr = raw ? JSON.parse(raw)?.tagihan : null;
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });
  const [budgetList, setBudgetList] = useState(() => {
    try {
      const raw = localStorage.getItem('keuangan_cache_v1');
      const arr = raw ? JSON.parse(raw)?.budgetList : null;
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });
  const [tabunganList, setTabunganList] = useState(() => {
    try {
      const raw = localStorage.getItem('keuangan_cache_v1');
      const arr = raw ? JSON.parse(raw)?.tabunganList : null;
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });
  const [openPlusMenu, setOpenPlusMenu] = useState(false);
  const [openHeaderMenu, setOpenHeaderMenu] = useState(false);
  const strukInputRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [hideSaldo, setHideSaldo] = useState(true);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('nataq_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const themeTransitionTimerRef = useRef(null);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('nataq_theme', theme);
    } catch {
      // abaikan jika storage tidak tersedia
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#17120F' : '#6E5340');
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (themeTransitionTimerRef.current) {
        clearTimeout(themeTransitionTimerRef.current);
      }
    };
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    if (themeTransitionTimerRef.current) {
      clearTimeout(themeTransitionTimerRef.current);
    }
    themeTransitionTimerRef.current = setTimeout(() => {
      root.classList.remove('theme-transition');
    }, 360);
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };
  const [openTrash, setOpenTrash] = useState(false);
  const [selectedTx, setSelectedTx] = useState(null);
  const [overlay, setOverlay] = useState({
    open: false,
    label: 'Memproses...',
    sublabel: isSupabaseEnabled
      ? 'Sinkron ke Supabase'
      : 'Sinkron ke Google Sheets',
  });
  const [aktorAktif] = useState(
    () => localStorage.getItem('keuangan_role') || 'Suami',
  );
  const lastUserIdRef = useRef(null);
  const inFlightLoadRef = useRef(false);
  const activeUserId = session?.user?.id ?? null;

  const [kursUSD, setKursUSD] = useState(
    () => Number(localStorage.getItem('keuangan_kurs_usd')) || DEFAULT_KURS_USD,
  );

  useEffect(() => {
    if (!dashboard) return;
    try {
      localStorage.setItem(
        'keuangan_cache_v1',
        JSON.stringify({ dashboard, tagihan, budgetList, tabunganList }),
      );
    } catch {
      // abaikan jika kuota localStorage penuh
    }
  }, [dashboard, tagihan, budgetList, tabunganList]);

  useEffect(() => {
    const sheetKurs = Number(
      dashboard?.kursUSD ?? dashboard?.kurs?.usd ?? dashboard?.saham?.kursUSD,
    );
    if (Number.isFinite(sheetKurs) && sheetKurs > 0) {
      setKursUSD(sheetKurs);
      localStorage.setItem('keuangan_kurs_usd', String(sheetKurs));
    }
  }, [dashboard]);

  const [editTx, setEditTx] = useState(null);
  const [deletingTxId, setDeletingTxId] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const [sahamSyncing, setSahamSyncing] = useState(false);
  const [sahamSyncStatus, setSahamSyncStatus] = useState(null);
  const [lastSahamSyncAt, setLastSahamSyncAt] = useState(
    () => localStorage.getItem('keuangan_saham_synced_at') || null,
  );
  const inFlightSahamSyncRef = useRef(false);
  const lastSahamSyncMsRef = useRef(0);
  const sahamSyncTimerRef = useRef(null);
  const hasSahamRef = useRef(false);
  const activeTabRef = useRef(tab);

  useEffect(() => {
    activeTabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    hasSahamRef.current = (dashboard?.saham?.list?.length || 0) > 0;
  }, [dashboard?.saham?.list]);

  // Menampilkan notifikasi toast singkat di bagian atas layar
  const showToast = useCallback((message, kind = 'success', duration = 2200) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, kind });
    if (duration > 0) {
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, duration);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (sahamSyncTimerRef.current) clearTimeout(sahamSyncTimerRef.current);
    };
  }, []);

  // Menyinkronkan harga saham live melalui Edge Function `sync-saham`
  // dengan cooldown agar perpindahan tab/aplikasi tidak memicu spam request
  const syncSaham = useCallback(
    async ({ force = false, silent = false } = {}) => {
      if (!isSupabaseEnabled || !activeUserId) return null;
      if (inFlightSahamSyncRef.current) return null;

      const now = Date.now();
      if (
        !force &&
        lastSahamSyncMsRef.current > 0 &&
        now - lastSahamSyncMsRef.current < 30 * 1000
      ) {
        return null;
      }

      inFlightSahamSyncRef.current = true;
      setSahamSyncing(true);
      if (!silent) setSahamSyncStatus(null);
      if (sahamSyncTimerRef.current) {
        clearTimeout(sahamSyncTimerRef.current);
        sahamSyncTimerRef.current = null;
      }

      try {
        const res = await apiPost('syncHargaSaham');
        if (res?.dashboard && typeof res.dashboard === 'object') {
          setDashboard(res.dashboard);
        }

        const updatedCount = Number(res?.sync?.updatedCount ?? 0);
        const totalSymbols = Number(res?.sync?.totalSymbols ?? 0);
        const syncedAt = res?.sync?.updatedAt || new Date().toISOString();

        lastSahamSyncMsRef.current = Date.now();
        setLastSahamSyncAt(syncedAt);
        try {
          localStorage.setItem('keuangan_saham_synced_at', syncedAt);
        } catch {
          // abaikan jika kuota localStorage penuh
        }

        if ((totalSymbols > 0 || hasSahamRef.current) && updatedCount === 0) {
          const detail =
            res?.sync?.updateErrors?.[0] ||
            (res?.sync?.failedQuotes?.[0]
              ? `${res.sync.failedQuotes[0].symbol}: ${res.sync.failedQuotes[0].reason}`
              : '') ||
            res?.sync?.message ||
            '';
          setSahamSyncStatus({
            ok: false,
            text: detail
              ? `Harga saham belum berubah (${detail})`
              : 'Harga saham belum berubah (0 posisi terupdate). Redeploy sync-saham untuk melihat detail error.',
          });
        } else {
          setSahamSyncStatus({
            ok: true,
            text: `Harga saham diperbarui (${updatedCount} posisi)`,
          });
          sahamSyncTimerRef.current = setTimeout(() => {
            setSahamSyncStatus(null);
          }, 3500);
        }
        return res;
      } catch (err) {
        setSahamSyncStatus({
          ok: false,
          text: err?.message || 'Gagal memperbarui harga saham.',
        });
        return null;
      } finally {
        inFlightSahamSyncRef.current = false;
        setSahamSyncing(false);
      }
    },
    [activeUserId],
  );

  // Memuat ulang seluruh data utama (dashboard, tagihan, budget, tabungan) secara paralel
  const loadAll = useCallback(
    async ({ withOverlay = true, isInitial = false } = {}) => {
      if (isSupabaseEnabled && !activeUserId) {
        setLoading(false);
        setOverlay((prev) => ({ ...prev, open: false }));
        return;
      }
      if (inFlightLoadRef.current) return;
      inFlightLoadRef.current = true;

      setLoading(true);
      setError('');
      if (withOverlay) {
        setOverlay({
          open: true,
          label: isInitial
            ? 'Menyiapkan data keluarga...'
            : 'Menyinkronkan data...',
          sublabel: 'Mengambil saldo dompet, cicilan, budget & tabungan',
        });
      }
      try {
        const [dashRes, tgRes, budgetRes, tabunganRes] =
          await Promise.allSettled([
            apiGet('dashboard'),
            apiGet('tagihan'),
            apiGet('budget'),
            apiGet('tabungan'),
          ]);

        if (dashRes.status === 'fulfilled') {
          setDashboard(dashRes.value);
          const hasSaham = (dashRes.value?.saham?.list?.length || 0) > 0;
          hasSahamRef.current = hasSaham;
          if (isSupabaseEnabled && (hasSaham || activeTabRef.current === 'saham')) {
            const syncPromise = syncSaham({
              force: !isInitial,
              silent: isInitial,
            });
            if (!isInitial && activeTabRef.current === 'saham') {
              await syncPromise;
            }
          }
        } else {
          throw dashRes.reason;
        }

        setTagihan(
          tgRes.status === 'fulfilled' && Array.isArray(tgRes.value)
            ? tgRes.value
            : [],
        );
        if (
          budgetRes.status === 'fulfilled' &&
          Array.isArray(budgetRes.value)
        ) {
          setBudgetList(budgetRes.value);
        }
        if (
          tabunganRes.status === 'fulfilled' &&
          Array.isArray(tabunganRes.value)
        ) {
          setTabunganList(tabunganRes.value);
        }
      } catch (err) {
        setError(
          err?.message ||
            (isSupabaseEnabled
              ? 'Gagal memuat data dari Supabase'
              : 'Gagal memuat data dari Google Sheets'),
        );
      } finally {
        inFlightLoadRef.current = false;
        setLoading(false);
        if (withOverlay) {
          setOverlay((prev) => ({ ...prev, open: false }));
        }
      }
    },
    [activeUserId, syncSaham],
  );

  useEffect(() => {
    if (!isSupabaseEnabled || !supabase) {
      setAuthChecked(true);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextSession = data?.session ?? null;
      lastUserIdRef.current = nextSession?.user?.id ?? null;
      setSession(nextSession);
      setAuthChecked(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      const nextUserId = nextSession?.user?.id ?? null;
      const userChanged = nextUserId !== lastUserIdRef.current;

      if (event === 'TOKEN_REFRESHED' && !userChanged) {
        setSession(nextSession);
        return;
      }

      if (event === 'SIGNED_OUT' || userChanged) {
        clearSupabaseFamilyCache();
      }

      lastUserIdRef.current = nextUserId;
      setSession(nextSession ?? null);
      setAuthChecked(true);
      if (!nextSession) {
        setDashboard(null);
        setTagihan([]);
        setBudgetList([]);
        setTabunganList([]);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (isSupabaseEnabled && !activeUserId) {
      setLoading(false);
      setOverlay((prev) => ({ ...prev, open: false }));
      return;
    }
    const hasCache = Boolean(localStorage.getItem('keuangan_cache_v1'));
    loadAll({ withOverlay: !hasCache, isInitial: true });
  }, [authChecked, activeUserId, loadAll]);

  // Sinkronkan harga saham live otomatis saat membuka menu Saham
  useEffect(() => {
    if (tab !== 'saham' || !isSupabaseEnabled || !activeUserId) return undefined;
    const timerId = setTimeout(() => {
      syncSaham({ force: false, silent: true });
    }, 0);
    return () => clearTimeout(timerId);
  }, [tab, activeUserId, syncSaham]);

  // Sinkronkan ulang harga saham saat aplikasi kembali aktif dari background (PWA / iOS)
  useEffect(() => {
    if (!isSupabaseEnabled || !activeUserId) return undefined;
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        (activeTabRef.current === 'saham' || hasSahamRef.current)
      ) {
        syncSaham({ force: false, silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeUserId, syncSaham]);

  // Mengeluarkan user dari sesi Supabase dan membersihkan cache lokal
  const handleLogout = async () => {
    if (!isSupabaseEnabled || !supabase) return;
    await supabase.auth.signOut();
    clearSupabaseFamilyCache();
    try {
      localStorage.removeItem('keuangan_cache_v1');
      localStorage.removeItem('keuangan_saham_synced_at');
    } catch {
      // ignore
    }
    lastSahamSyncMsRef.current = 0;
    setLastSahamSyncAt(null);
    setSahamSyncStatus(null);
    setSession(null);
    setDashboard(null);
    setTagihan([]);
    setBudgetList([]);
    setTabunganList([]);
    setError('');
    showToast('Berhasil keluar dari akun keluarga', 'success', 2000);
  };

  // Memperbarui state dashboard dari respons API atau memicu muat ulang bila tidak lengkap
  const handleRefreshDashboard = (nextDash) => {
    const dash = nextDash?.data ?? nextDash;
    if (dash && typeof dash === 'object' && !Array.isArray(dash)) {
      setDashboard(dash);
    } else {
      loadAll({ withOverlay: false });
    }
  };

  // Menyimpan nilai kurs USD baru ke database (jika Supabase aktif) dan localStorage
  const updateKursUSD = async (nextKurs) => {
    const num = Number(nextKurs);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error('Nilai kurs USD tidak valid.');
    }
    if (isSupabaseEnabled) {
      const dash = await apiPost('simpanKursUSD', { kursUSD: num });
      handleRefreshDashboard(dash);
    }
    setKursUSD(num);
    localStorage.setItem('keuangan_kurs_usd', String(num));
    showToast('Kurs USD disimpan ke database', 'success', 2200);
  };

  // Memulihkan item dari Riwayat Hapus (Trash) dan menyegarkan dashboard
  const handleRestoreTrash = async (item) => {
    const res = await apiPost('restoreData', { id: item.id });
    if (res?.dashboard) {
      handleRefreshDashboard(res.dashboard);
    } else if (res) {
      handleRefreshDashboard(res);
    }
    return res;
  };

  // Menghapus item secara permanen dari Riwayat Hapus
  const handleHapusPermanenTrash = async (item) => {
    const label = item?.label || 'Item';
    showToast(`Menghapus permanen "${label}"...`, 'loading', 0);
    try {
      const res = await apiPost('hapusPermanen', { id: item.id });
      showToast('Item dihapus permanen dari Riwayat Hapus', 'deleted', 2600);
      return res;
    } catch (err) {
      setToast(null);
      throw err;
    }
  };

  // Menghapus beberapa item secara permanen dari Riwayat Hapus sekaligus
  const handleHapusBatchTrash = async (items = []) => {
    const valid = items.filter((item) => item?.id);
    if (valid.length === 0) return null;
    showToast(`Menghapus permanen ${valid.length} item...`, 'loading', 0);
    try {
      let lastRes = null;
      for (const item of valid) {
        lastRes = await apiPost('hapusPermanen', { id: item.id });
      }
      showToast(
        `${valid.length} item dihapus permanen dari Riwayat Hapus`,
        'deleted',
        2600,
      );
      return lastRes;
    } catch (err) {
      setToast(null);
      throw err;
    }
  };

  // Menyimpan data perhiasan baru lalu memperbarui dashboard
  const handleSimpanPerhiasan = async (payload) => {
    const dash = await apiPost('simpanPerhiasan', payload);
    handleRefreshDashboard(dash);
  };

  // Memperbarui data perhiasan yang sudah ada
  const handleUpdatePerhiasan = async (payload) => {
    const dash = await apiPost('updatePerhiasan', payload);
    handleRefreshDashboard(dash);
  };

  // Memindahkan data perhiasan ke Riwayat Hapus
  const handleHapusPerhiasan = async (item) => {
    const dash = await apiPost('hapusPerhiasan', {
      id: item.id,
      oleh: aktorAktif,
    });
    handleRefreshDashboard(dash);
  };

  // Menambahkan dompet/rekening baru
  const handleSimpanDompet = async (payload) => {
    const dash = await apiPost('simpanDompet', payload);
    handleRefreshDashboard(dash);
    return dash;
  };

  // Memperbarui data dompet/rekening yang sudah ada
  const handleUpdateDompet = async (payload) => {
    const dash = await apiPost('updateDompet', payload);
    handleRefreshDashboard(dash);
    return dash;
  };

  // Menghapus dompet berdasarkan kode
  const handleHapusDompet = async (item) => {
    const dash = await apiPost('hapusDompet', {
      kode: item?.kode,
      oleh: aktorAktif || 'WebApp',
    });
    handleRefreshDashboard(dash);
    return dash;
  };

  // Mencatat pembelian / average down posisi saham
  const handleSimpanSaham = async (payload) => {
    const dash = await apiPost('simpanSaham', payload);
    handleRefreshDashboard(dash);
    return dash;
  };

  // Menghapus posisi saham (dipindahkan ke Riwayat Hapus)
  const handleHapusSaham = async (item) => {
    const pemilik = item?.pemilik || 'Suami';
    const dash = await apiPost('hapusData', {
      sumber: item?.sumber || 'Portofolio_Saham',
      id: item?.id,
      ticker: item?.ticker,
      sekuritas: item?.sekuritas,
      pemilik,
      oleh: item?.oleh || aktorAktif || 'WebApp',
    });
    handleRefreshDashboard(dash);
    return dash;
  };

  // Mencatat penjualan sebagian atau seluruh posisi saham
  const handleJualSaham = async (payload) => {
    const dash = await apiPost('jualSaham', payload);
    handleRefreshDashboard(dash);
    return dash;
  };

  // Menyimpan atau memperbarui batas budget bulanan per kategori
  const handleSimpanBudget = async (payload) => {
    const list = await apiPost('simpanBudget', payload);
    if (Array.isArray(list)) setBudgetList(list);
    return list;
  };

  // Menghapus batas budget untuk kategori tertentu
  const handleHapusBudget = async (kategori) => {
    const list = await apiPost('hapusBudget', { kategori });
    if (Array.isArray(list)) setBudgetList(list);
    return list;
  };

  // Menambahkan data cicilan baru
  const handleTambahCicilan = async (payload) => {
    const dash = await apiPost('simpanCicilan', payload);
    handleRefreshDashboard(dash);
  };

  // Menghapus cicilan (dipindahkan ke Riwayat Hapus)
  const handleHapusCicilan = async (item) => {
    const dash = await apiPost('hapusCicilan', { id: item.id });
    handleRefreshDashboard(dash);
  };

  // Membayar cicilan satu atau beberapa bulan sekaligus (bom bayar)
  const handleBayarCicilan = async (payload) => {
    const jml = Number(payload.jumlahBulan) || 1;
    const idempotencyKey =
      payload.idempotencyKey ||
      `CC-${payload.cicilanId}-${payload.periode || 'now'}-${jml}-${Date.now()}`;

    const dash = await apiPost('bayarCicilan', {
      id: payload.cicilanId,
      dompet: payload.dompet,
      nominal: payload.nominal,
      jumlahBulan: jml,
      periode: payload.periode,
      aktor: aktorAktif,
      idempotencyKey,
    });
    handleRefreshDashboard(dash);
  };

  // Menyimpan target tabungan baru
  const handleSimpanTabungan = async (payload) => {
    const updated = await apiPost('simpanTabungan', payload);
    if (Array.isArray(updated)) setTabunganList(updated);
    return updated;
  };

  // Menambahkan setoran ke target tabungan beserta transfer antar dompet
  const handleSetorTabungan = async (payload) => {
    const res = await apiPost('tambahSetoranTabungan', payload);
    if (Array.isArray(res?.tabungan)) setTabunganList(res.tabungan);
    if (res?.dashboard) handleRefreshDashboard(res.dashboard);
    return res;
  };

  // Menghapus target tabungan (dipindahkan ke Riwayat Hapus)
  const handleHapusTabungan = async (item) => {
    const updated = await apiPost('hapusTabungan', {
      id: item.id,
      oleh: aktorAktif,
    });
    if (Array.isArray(updated)) setTabunganList(updated);
    return updated;
  };

  // Memperbarui status baca transaksi secara lokal (optimistic update)
  const markTxReadLocally = (txId, aktor) => {
    const roleLower = aktor.toLowerCase();
    setDashboard((prev) => {
      if (!prev?.txList) return prev;
      return {
        ...prev,
        txList: prev.txList.map((item) =>
          item.id === txId
            ? {
                ...item,
                statusBaca: {
                  ...(item.statusBaca || {}),
                  [aktor]: true,
                  [roleLower]: true,
                },
              }
            : item,
        ),
      };
    });
  };

  // Membuka modal detail transaksi dan menandai sudah dibaca bila belum terbaca
  const handleBukaDetailTx = async (tx) => {
    setSelectedTx(tx);
    if (!tx?.id || isSudahDibaca(tx, aktorAktif)) return;

    markTxReadLocally(tx.id, aktorAktif);

    try {
      const dash = await apiPost('tandaiBacaTransaksi', {
        id: tx.id,
        aktor: aktorAktif,
      });
      handleRefreshDashboard(dash);
      markTxReadLocally(tx.id, aktorAktif);
    } catch {
      // pertahankan status optimis di UI bila jaringan tersendat
    }
  };

  // Menandai seluruh transaksi pada daftar ID sebagai sudah dibaca
  const handleBacaSemuaTx = async (ids = []) => {
    const roleLower = aktorAktif.toLowerCase();
    const idSet = new Set(ids.map((id) => String(id || '').trim()));

    setDashboard((prev) => {
      if (!prev?.txList) return prev;
      return {
        ...prev,
        txList: prev.txList.map((item) => {
          const isTf = String(item.id || '')
            .toUpperCase()
            .startsWith('TF-');
          if (isTf) return item;
          if (idSet.size > 0 && !idSet.has(String(item.id || '').trim())) {
            return item;
          }
          return {
            ...item,
            statusBaca: {
              ...(item.statusBaca || {}),
              [aktorAktif]: true,
              [roleLower]: true,
            },
          };
        }),
      };
    });

    try {
      const dash = await apiPost('tandaiBacaSemuaTransaksi', {
        aktor: aktorAktif,
        ids,
      });
      handleRefreshDashboard(dash);
    } catch (err) {
      alert('Gagal menandai semua dibaca: ' + err.message);
    }
  };

  // Mengompresi foto struk ke JPEG (maks. 1024px) dalam format base64 sebelum dikirim ke AI
  const compressImage = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            const MAX = 1024;
            let { width, height } = img;
            if (width > MAX || height > MAX) {
              const ratio = Math.min(MAX / width, MAX / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Browser gagal memproses kanvas gambar.'));
              return;
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
            const base64 = dataUrl.split(',')[1];
            if (!base64) {
              reject(new Error('Hasil kompresi gambar kosong.'));
              return;
            }
            resolve({
              base64,
              mimeType: 'image/jpeg',
            });
          } catch (err) {
            reject(
              err instanceof Error
                ? err
                : new Error('Gagal mengompresi foto struk.'),
            );
          }
        };
        img.onerror = () =>
          reject(
            new Error(
              'Format foto tidak didukung browser ini. Coba gunakan JPG/PNG atau ambil ulang foto.',
            ),
          );
        img.src = ev.target.result;
      };
      reader.onerror = () =>
        reject(new Error('Gagal membaca file foto struk dari perangkat.'));
      reader.readAsDataURL(file);
    });

  // Memproses file foto struk terpilih lewat Edge Function scan-struk lalu membuka form transaksi
  const handleStrukSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanning(true);
    try {
      const { base64, mimeType } = await compressImage(file);
      const res = await apiPost('scanStruk', {
        base64Data: base64,
        mimeType,
      });
      setScanResult({
        tipe: 'KELUAR',
        nominal: res?.total || res?.nominal || '',
        ket: res?.toko || res?.ket || 'Belanja Struk',
        kategori: res?.kategori || '',
        items: Array.isArray(res?.items) ? res.items : [],
      });
      setOpenAddTx(true);
    } catch (err) {
      alert('Gagal membaca struk: ' + err.message);
    } finally {
      setScanning(false);
    }
  };

  // Meminta izin push notification browser dan mendaftarkan subscription ke OneSignal
  async function aktifkanNotifikasi() {
    if (!('Notification' in window)) {
      alert('Notification API tidak tersedia di mode ini.');
      return;
    }

    const currentPerm = Notification.permission;
    if (currentPerm === 'granted') {
      alert('Izin iOS sudah aktif (granted). Cek OneSignal Subscriptions.');
      return;
    }

    try {
      const result = await Notification.requestPermission();
      alert('Hasil native requestPermission: ' + result);
    } catch (err) {
      alert('Error native requestPermission: ' + (err?.message || err));
    }

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.Login?.();
        if (OneSignal?.User?.PushSubscription?.optIn) {
          await OneSignal.User.PushSubscription.optIn();
        }
      } catch {
        // abaikan error sinkronisasi lanjutan
      }
    });
  }

  const dompetList = dashboard?.dompetList || [];

  const bulanIniKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const pengeluaranBulanIni =
    Number(dashboard?.pengeluaranPerBulan?.[bulanIniKey]) || 0;

  const pemasukanBulanIni = useMemo(() => {
    const raw = dashboard?.txList || [];
    return raw.reduce((acc, t) => {
      const idUpper = String(t.id || '').toUpperCase();
      const ketLower = String(t.ket || '').toLowerCase();
      const isTf =
        idUpper.startsWith('TF-') ||
        ketLower.startsWith('transfer ke ') ||
        ketLower.startsWith('transfer dari ');
      const tgl = String(t.tglIso || t.tgl || '');
      const isBulanIni = tgl.startsWith(bulanIniKey);
      if (!isTf && isBulanIni && t.tipe === 'MASUK') {
        return acc + (Number(t.nominal) || 0);
      }
      return acc;
    }, 0);
  }, [dashboard, bulanIniKey]);

  const selisihBulanIni = pemasukanBulanIni - pengeluaranBulanIni;

  const tabunganBulanIni = useMemo(() => {
    const raw = dashboard?.txList || [];
    return raw.reduce((acc, t) => {
      const tgl = String(t.tglIso || t.tgl || '');
      if (!tgl.startsWith(bulanIniKey) || t.tipe !== 'KELUAR') return acc;
      const ketLower = String(t.ket || '').toLowerCase();
      const katLower = String(t.kategori || '').toLowerCase();
      const isSetorTabungan =
        ketLower.startsWith('nabung (') ||
        ketLower.startsWith('setor tabungan') ||
        katLower === 'tabungan';
      return isSetorTabungan ? acc + (Number(t.nominal) || 0) : acc;
    }, 0);
  }, [dashboard, bulanIniKey]);

  const persenTabunganBulanIni =
    pemasukanBulanIni > 0 ? (tabunganBulanIni / pemasukanBulanIni) * 100 : 0;
  const labelPersenTabungan =
    pemasukanBulanIni > 0
      ? persenTabunganBulanIni >= 10
        ? `${Math.round(persenTabunganBulanIni)}%`
        : `${persenTabunganBulanIni.toFixed(1).replace('.', ',')}%`
      : tabunganBulanIni > 0
        ? '—'
        : '0%';

  const unreadCount = useMemo(() => {
    const raw = dashboard?.txList || [];
    return raw.filter((t) => {
      const isTf = String(t.id || '')
        .toUpperCase()
        .startsWith('TF-');
      return !isTf && !isSudahDibaca(t, aktorAktif);
    }).length;
  }, [dashboard, aktorAktif]);

  // Menyimpan transaksi baru atau hasil edit lalu memuat ulang data
  const handleSimpanTx = async (payload) => {
    const isEdit = Boolean(editTx && editTx.id);
    if (isEdit) {
      await apiPost('updateTransaksi', { ...payload, id: editTx.id });
    } else {
      await apiPost('simpanTransaksi', payload);
    }
    setEditTx(null);
    await loadAll({ withOverlay: false });
    showToast(
      isEdit ? 'Perubahan transaksi disimpan' : 'Transaksi tersimpan',
      'success',
    );
  };

  // Menyimpan banyak transaksi hasil Upload Mutasi secara berurutan lalu memuat ulang dashboard
  const handleSimpanBatchTx = async (payloads = []) => {
    if (!Array.isArray(payloads) || payloads.length === 0) return;
    showToast(`Menyimpan ${payloads.length} transaksi...`, 'loading', 0);
    for (const p of payloads) {
      await apiPost('simpanTransaksi', p);
    }
    await loadAll({ withOverlay: false });
    showToast(`${payloads.length} transaksi mutasi tersimpan`, 'success', 2600);
  };

  // Menghapus transaksi (soft delete ke Riwayat Hapus) setelah konfirmasi user
  const handleHapusTx = async (t) => {
    const label = t.ket || t.kategori || 'Transaksi';
    if (
      !confirm(
        `Hapus transaksi "${label}" (${rp(t.nominal)})?\n(Bisa dikembalikan nanti di menu Riwayat Hapus)`,
      )
    )
      return false;
    setDeletingTxId(t.id);
    showToast(`Menghapus "${label}"...`, 'loading', 0);
    try {
      const dash = await apiPost('hapusData', {
        sumber: 'Transaksi',
        id: t.id,
        oleh: aktorAktif || 'WebApp',
      });
      handleRefreshDashboard(dash);
      showToast('Transaksi dipindah ke Riwayat Hapus', 'deleted', 2400);
      return true;
    } catch (err) {
      setToast(null);
      alert('Gagal menghapus transaksi: ' + err.message);
      return false;
    } finally {
      setDeletingTxId(null);
    }
  };

  // Menghapus beberapa transaksi terpilih sekaligus (soft delete ke Riwayat Hapus)
  const handleHapusBatchTx = async (txItems = []) => {
    const valid = txItems.filter((t) => t?.id);
    if (valid.length === 0) return false;
    if (
      !confirm(
        `Hapus ${valid.length} transaksi terpilih?\n(Bisa dikembalikan nanti di menu Riwayat Hapus)`,
      )
    ) {
      return false;
    }

    showToast(`Menghapus ${valid.length} transaksi...`, 'loading', 0);
    try {
      let lastDash = null;
      for (const t of valid) {
        lastDash = await apiPost('hapusData', {
          sumber: 'Transaksi',
          id: t.id,
          oleh: aktorAktif || 'WebApp',
        });
      }
      if (lastDash) handleRefreshDashboard(lastDash);
      else await loadAll({ withOverlay: false });
      showToast(
        `${valid.length} transaksi dipindah ke Riwayat Hapus`,
        'deleted',
        2600,
      );
      return true;
    } catch (err) {
      setToast(null);
      alert('Gagal menghapus transaksi terpilih: ' + err.message);
      await loadAll({ withOverlay: false });
      return false;
    }
  };

  const userProfile = useMemo(() => {
    const meta = session?.user?.user_metadata || {};
    const emailPrefix = String(session?.user?.email || '').split('@')[0] || '';
    const displayName =
      String(meta.display_name || meta.full_name || meta.name || emailPrefix || 'User').trim();
    const accountType =
      meta.account_type === 'pribadi' ? 'pribadi' : 'keluarga';
    const rawFamilyName = String(
      meta.family_name || dashboard?.familyName || displayName,
    ).trim();
    const formattedFamilyName = rawFamilyName.toLowerCase().startsWith('keluarga')
      ? rawFamilyName
      : `Keluarga ${rawFamilyName}`;
    const greetingLabel =
      accountType === 'pribadi'
        ? `Hi, ${displayName}`
        : `Hi, ${formattedFamilyName}`;
    const actorOptions =
      accountType === 'pribadi'
        ? [displayName]
        : ['Suami', 'Istri', 'Anak', 'Berdua'];

    return {
      displayName,
      accountType,
      familyName: rawFamilyName,
      formattedFamilyName,
      greetingLabel,
      actorOptions,
    };
  }, [session, dashboard?.familyName]);

  // Memperbarui profil user/keluarga dan menyinkronkan state lokal
  const handleUpdateProfile = async ({ displayName, accountType, familyName }) => {
    const res = await updateUserProfile({ displayName, accountType, familyName });
    if (res?.user) {
      setSession((prev) => (prev ? { ...prev, user: res.user } : prev));
    }
    setDashboard((prev) =>
      prev ? { ...prev, familyName: res.familyName } : prev,
    );
    showToast('Data user diperbarui', 'success', 2000);
  };

  const needsLogin = isSupabaseEnabled && authChecked && !session;

  // Reset posisi scroll saat berpindah dari halaman login ke dashboard atau ganti tab
  // (mencegah kartu atas terpotong akibat scroll keyboard iOS Safari)
  useEffect(() => {
    const resetScroll = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    resetScroll();
    const rafId = requestAnimationFrame(resetScroll);
    const timerId = setTimeout(resetScroll, 120);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [activeUserId, needsLogin, tab]);

  if (isSupabaseEnabled && !authChecked) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-[#735844]">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-xs font-medium">Memeriksa sesi login...</p>
      </div>
    );
  }

  if (needsLogin) {
    return (
      <LoginModal
        onSuccess={(nextSession) => {
          setSession(nextSession);
          setError('');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#3D3129] pb-28 max-w-md mx-auto relative">
      {/* HEADER */}
      <header className="sticky top-0 z-20 bg-[#FAF8F5]/85 backdrop-blur-md border-b border-[#EDE6DF]/80 px-4 py-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <img
              src="/favicon.svg"
              alt="NataQ"
              className="w-6 h-6 rounded-lg shadow-xs shrink-0"
            />
            <h1 className="text-[17px] font-extrabold tracking-tight text-[#2E241E] truncate">
              NataQ
            </h1>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFE7DF] text-[#735844] text-[10px] font-semibold border border-[#E5DAD0] max-w-[180px] truncate"
              title={userProfile.greetingLabel}
            >
              <span className="live-dot w-1.5 h-1.5 rounded-full bg-[#4F7A5E] shrink-0" />
              <span className="truncate">{userProfile.greetingLabel}</span>
            </span>
            <span className="text-[10px] text-[#9A8E85] font-medium">
              {formatBulanLabel(bulanIniKey)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-full border border-[#EDE6DF] bg-white text-[#735844] hover:bg-[#F7F2EC] shadow-xs flex items-center justify-center active:scale-90 transition"
            title={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
            aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
          >
            {theme === 'dark' ? (
              <Sun key="sun" className="w-4 h-4 theme-icon-swap" />
            ) : (
              <Moon key="moon" className="w-4 h-4 theme-icon-swap" />
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenHeaderMenu((prev) => !prev)}
              className={`w-9 h-9 rounded-full border shadow-xs flex items-center justify-center active:scale-95 transition ${
                openHeaderMenu
                  ? 'bg-[#735844] border-[#735844] text-white'
                  : 'bg-white border-[#EDE6DF] text-[#735844] hover:bg-[#F7F2EC]'
              }`}
              title="Menu aksi"
              aria-expanded={openHeaderMenu}
            >
              {openHeaderMenu ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>

            {openHeaderMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setOpenHeaderMenu(false)}
                />
                <div className="dropdown-in absolute right-0 top-11 z-40 w-48 rounded-2xl bg-white border border-[#EDE6DF] shadow-xl p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenHeaderMenu(false);
                      aktifkanNotifikasi();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#3D3129] hover:bg-[#FAF8F5] active:scale-[0.98] transition text-left"
                  >
                    <Bell className="w-4 h-4 text-[#735844] shrink-0" />
                    Notifikasi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenHeaderMenu(false);
                      setOpenTrash(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#3D3129] hover:bg-[#FAF8F5] active:scale-[0.98] transition text-left"
                  >
                    <Trash2 className="w-4 h-4 text-[#735844] shrink-0" />
                    Riwayat Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenHeaderMenu(false);
                      loadAll({ withOverlay: true, isInitial: false });
                    }}
                    disabled={loading || overlay.open || needsLogin}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#3D3129] hover:bg-[#FAF8F5] active:scale-[0.98] transition text-left disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-[#735844] shrink-0 ${loading ? 'animate-spin' : ''}`}
                    />
                    Muat Ulang
                  </button>
                  {isSupabaseEnabled && session && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenHeaderMenu(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#3D3129] hover:bg-[#FDF2F0] hover:text-[#B85C4F] active:scale-[0.98] transition text-left border-t border-[#F3ECE6] mt-0.5 pt-2.5 rounded-t-none"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      Keluar Akun
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <PullToRefresh
        onRefresh={() => loadAll({ withOverlay: false, isInitial: false })}
        disabled={
          loading ||
          overlay.open ||
          needsLogin ||
          openAddTx ||
          openPlusMenu ||
          openHeaderMenu ||
          openTrash ||
          Boolean(selectedTx)
        }
      >
      <main className="p-4 space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-[#B85C4F]/10 border border-[#B85C4F]/30 text-xs text-[#B85C4F] font-medium">
            {error}
          </div>
        )}

        <div key={tab} className={`${navTransition} space-y-4`}>
          {tab === 'dashboard' && (
            <div className="space-y-4">
              <div className="card-pop relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4B392C] via-[#6E5340] to-[#8C6D56] p-5 text-white shadow-lg shadow-[#6E5340]/20">
                <div className="hero-orb-1 pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/10 blur-2xl" />
                <div className="hero-orb-2 pointer-events-none absolute -bottom-12 -left-8 w-32 h-32 rounded-full bg-[#F5DFC6]/10 blur-2xl" />

                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-white/80">
                      <Sparkles className="w-3.5 h-3.5 text-[#F5DFC6]" />
                      Total Saldo Dompet
                    </div>
                    <button
                      type="button"
                      onClick={() => setHideSaldo((prev) => !prev)}
                      className="p-1.5 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 text-white active:scale-90 transition hover:bg-white/25"
                      title={
                        hideSaldo ? 'Tampilkan saldo' : 'Sembunyikan saldo'
                      }
                    >
                      {hideSaldo ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="text-[28px] font-extrabold tracking-tight mt-1.5 leading-tight">
                    {hideSaldo
                      ? 'Rp •••••••'
                      : rp(dashboard?.totalSaldoBank ?? 0)}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <div className="text-[11px] text-white/75">
                      Total Kekayaan:{' '}
                      <span className="font-semibold text-white">
                        {hideSaldo
                          ? 'Rp •••••••'
                          : rp(dashboard?.totalKekayaan ?? 0)}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm ${
                        selisihBulanIni >= 0
                          ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/20'
                          : 'bg-rose-400/20 text-rose-100 border border-rose-300/20'
                      }`}
                    >
                      {hideSaldo
                        ? '•••'
                        : `${selisihBulanIni >= 0 ? '+' : ''}${rp(selisihBulanIni)}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 mt-4">
                    <div className="rounded-2xl bg-white/12 backdrop-blur-sm border border-white/15 p-3">
                      <div className="flex items-center gap-1.5 text-[10px] text-white/75 font-medium">
                        <span className="w-5 h-5 rounded-full bg-emerald-400/20 flex items-center justify-center">
                          <ArrowDownLeft className="w-3 h-3 text-emerald-200" />
                        </span>
                        Pemasukan
                      </div>
                      <div className="text-sm font-bold text-white mt-1.5 truncate">
                        {hideSaldo ? 'Rp •••••' : rp(pemasukanBulanIni)}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/12 backdrop-blur-sm border border-white/15 p-3">
                      <div className="flex items-center gap-1.5 text-[10px] text-white/75 font-medium">
                        <span className="w-5 h-5 rounded-full bg-rose-400/20 flex items-center justify-center">
                          <ArrowUpRight className="w-3 h-3 text-rose-200" />
                        </span>
                        Pengeluaran
                      </div>
                      <div className="text-sm font-bold text-white mt-1.5 truncate">
                        {hideSaldo ? 'Rp •••••' : rp(pengeluaranBulanIni)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigateTo('tabungan')}
                    className="w-full mt-2.5 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-sm border border-white/15 px-3 py-2 text-left active:scale-[0.99] transition"
                    title="Lihat target tabungan"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="inline-flex items-center gap-1.5 text-white/80 font-medium">
                        <PiggyBank className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                        Tabungan bulan ini
                      </span>
                      <span className="font-bold text-white truncate">
                        {labelPersenTabungan}
                        {!hideSaldo && tabunganBulanIni > 0
                          ? ` (${rp(tabunganBulanIni)})`
                          : ''}
                      </span>
                    </div>
                    <div className="relative h-1.5 w-full rounded-full bg-white/15 overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full bg-emerald-300 transition-all duration-500 ease-out"
                        style={{
                          width: `${Math.min(100, Math.max(0, persenTabunganBulanIni))}%`,
                        }}
                      />
                    </div>
                  </button>
                </div>
              </div>

              <div style={{ animationDelay: "55ms" }} className="card-pop bg-white/70 border border-[#EDE6DF] rounded-3xl p-3 shadow-xs">
                <QuickMenu onSelect={(menuId) => navigateTo(menuId)} />
              </div>

              <TrenPengeluaranCard
                txList={dashboard?.txList || []}
                hideSaldo={hideSaldo}
              />

              <KategoriChart
                txList={dashboard?.txList || []}
                initialBulan={bulanIniKey}
                hideSaldo={hideSaldo}
              />
              <KalenderTransaksi
                txList={dashboard?.txList || []}
                aktorAktif={aktorAktif}
                onSelectTx={handleBukaDetailTx}
              />
            </div>
          )}

          {tab === 'tagihan' && (
            <TagihanPage
              tagihan={tagihan}
              setTagihan={setTagihan}
              dompetList={dompetList}
              onBack={() => navigateTo('dashboard')}
              onRefreshDashboard={handleRefreshDashboard}
            />
          )}

          {tab === 'riwayat' && (
            <TransaksiPage
              txList={dashboard?.txList || []}
              dompetList={dompetList}
              aktorAktif={aktorAktif}
              actorOptions={userProfile.actorOptions}
              deletingTxId={deletingTxId}
              onSelectTx={handleBukaDetailTx}
              onMarkAllRead={handleBacaSemuaTx}
              onEdit={(t) => {
                setEditTx(t);
                setScanResult(null);
                setOpenAddTx(true);
              }}
              onDelete={handleHapusTx}
              onDeleteBatch={handleHapusBatchTx}
            />
          )}

          {tab === 'dompet' && (
            <DompetPage
              dompetList={dompetList}
              totalSaldoBank={dashboard?.totalSaldoBank || 0}
              hideSaldo={hideSaldo}
              onToggleHideSaldo={() => setHideSaldo((prev) => !prev)}
              onRefreshDashboard={handleRefreshDashboard}
              onSave={handleSimpanDompet}
              onUpdate={handleUpdateDompet}
              onDelete={handleHapusDompet}
            />
          )}

          {tab === 'cicilan' && (
            <CicilanPage
              cicilan={dashboard?.cicilan}
              dompetList={dompetList}
              aktorAktif={aktorAktif}
              onPay={handleBayarCicilan}
              onAdd={handleTambahCicilan}
              onDelete={handleHapusCicilan}
              onBack={() => navigateTo('dashboard')}
            />
          )}

          {tab === 'kurs' && (
            <KursPage
              kursUSD={kursUSD}
              onApplyKursUSD={updateKursUSD}
              onBack={() => navigateTo('dashboard')}
            />
          )}

          {tab === 'budget' && (
            <BudgetPage
              txList={dashboard?.txList || []}
              bulanKey={bulanIniKey}
              budgetList={budgetList}
              onChangeBudgetList={setBudgetList}
              onSaveBudget={handleSimpanBudget}
              onDeleteBudget={handleHapusBudget}
              onBack={() => navigateTo('dashboard')}
            />
          )}

          {tab === 'profile' && (
            <ProfilePage
              dashboard={dashboard}
              onRefresh={loadAll}
              session={session}
              userProfile={userProfile}
              onUpdateProfile={handleUpdateProfile}
              onLogout={handleLogout}
            />
          )}

          {tab === 'tabungan' && (
            <TabunganPage
              dompetList={dompetList}
              tabunganList={tabunganList}
              onChangeTabunganList={setTabunganList}
              onBack={() => navigateTo('dashboard')}
              onRefreshDashboard={handleRefreshDashboard}
              onSaveGoal={handleSimpanTabungan}
              onSetorGoal={handleSetorTabungan}
              onDeleteGoal={handleHapusTabungan}
            />
          )}

          {tab === 'saham' && (
            <SahamPage
              saham={dashboard?.saham}
              riwayatSahamMingguan={dashboard?.riwayatSahamMingguan || []}
              logTransaksiSaham={dashboard?.logTransaksiSaham || []}
              kursUSD={kursUSD}
              syncing={sahamSyncing}
              syncMsg={sahamSyncStatus}
              lastSyncAt={lastSahamSyncAt}
              onSync={() => syncSaham({ force: true, silent: false })}
              onBack={() => navigateTo('dashboard')}
              onRefreshDashboard={handleRefreshDashboard}
              onSave={handleSimpanSaham}
              onSell={handleJualSaham}
              onDelete={handleHapusSaham}
            />
          )}

          {tab === 'perhiasan' && (
            <PerhiasanPage
              perhiasan={dashboard?.perhiasan}
              onBack={() => navigateTo('dashboard')}
              onRefreshDashboard={handleRefreshDashboard}
              onSave={handleSimpanPerhiasan}
              onUpdate={handleUpdatePerhiasan}
              onDelete={handleHapusPerhiasan}
            />
          )}
        </div>
      </main>
      </PullToRefresh>

      {/* BOTTOM NAVIGATION (5 MENU) */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/90 backdrop-blur-lg border-t border-[#EDE6DF] rounded-t-3xl px-3 py-2 flex items-center justify-around z-30 shadow-[0_-4px_20px_rgba(61,49,41,0.05)]">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className={`flex flex-col items-center gap-0.5 flex-1 py-1 rounded-2xl transition-colors duration-200 active:scale-95 ${
            tab === 'dashboard' ? 'text-[#6E5340]' : 'text-[#9A8E85]'
          }`}
        >
          <img
            src="/icons/beranda.png"
            alt="Beranda"
            className={`w-7 h-7 object-contain transition-all duration-250 ${
              tab === 'dashboard'
                ? 'nav-active-bounce scale-110 opacity-100 drop-shadow-xs'
                : 'opacity-70 grayscale-[15%]'
            }`}
          />
          <span className="text-[10px] font-semibold">Beranda</span>
          <span
            className={`h-0.5 w-4 rounded-full bg-[#6E5340] transition-opacity ${
              tab === 'dashboard' ? 'nav-active-dot opacity-100' : 'opacity-0'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => navigateTo('dompet')}
          className={`flex flex-col items-center gap-0.5 flex-1 py-1 rounded-2xl transition-colors duration-200 active:scale-95 ${
            tab === 'dompet' ? 'text-[#6E5340]' : 'text-[#9A8E85]'
          }`}
        >
          <img
            src="/icons/dompet.png"
            alt="Dompet"
            className={`w-7 h-7 object-contain transition-all duration-250 ${
              tab === 'dompet'
                ? 'nav-active-bounce scale-110 opacity-100 drop-shadow-xs'
                : 'opacity-70 grayscale-[15%]'
            }`}
          />
          <span className="text-[10px] font-semibold">Dompet</span>
          <span
            className={`h-0.5 w-4 rounded-full bg-[#6E5340] transition-opacity ${
              tab === 'dompet' ? 'nav-active-dot opacity-100' : 'opacity-0'
            }`}
          />
        </button>

        <div className="flex-1 flex justify-center">
          <input
            ref={strukInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleStrukSelected}
          />
          <button
            type="button"
            onClick={() => {
              setScanResult(null);
              setEditTx(null);
              setOpenAddTx(true);
            }}
            disabled={scanning || needsLogin}
            className="-mt-8 w-14 h-14 rounded-full bg-gradient-to-br from-[#6E5340] to-[#8C6D56] text-white shadow-lg shadow-[#6E5340]/30 border-4 border-[#FAF8F5] flex items-center justify-center active:scale-90 transition disabled:opacity-70"
            title="Catat Transaksi"
          >
            {scanning ? (
              <RefreshCw className="w-6 h-6 animate-spin" />
            ) : (
              <Plus
                className={`w-6 h-6 transition-transform duration-200 ${openAddTx ? 'rotate-45' : ''}`}
              />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('riwayat')}
          className={`relative flex flex-col items-center gap-0.5 flex-1 py-1 rounded-2xl transition-colors duration-200 active:scale-95 ${
            tab === 'riwayat' ? 'text-[#6E5340]' : 'text-[#9A8E85]'
          }`}
        >
          <img
            src="/icons/transaksi.png"
            alt="Transaksi"
            className={`w-7 h-7 object-contain transition-all duration-250 ${
              tab === 'riwayat'
                ? 'nav-active-bounce scale-110 opacity-100 drop-shadow-xs'
                : 'opacity-70 grayscale-[15%]'
            }`}
          />
          {unreadCount > 0 && (
            <span className="absolute top-0 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D97706] text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          <span className="text-[10px] font-semibold">Transaksi</span>
          <span
            className={`h-0.5 w-4 rounded-full bg-[#6E5340] transition-opacity ${
              tab === 'riwayat' ? 'nav-active-dot opacity-100' : 'opacity-0'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => navigateTo('profile')}
          className={`flex flex-col items-center gap-0.5 flex-1 py-1 rounded-2xl transition-colors duration-200 active:scale-95 ${
            tab === 'profile' ? 'text-[#6E5340]' : 'text-[#9A8E85]'
          }`}
        >
          <img
            src="/icons/profil.png"
            alt="Profil"
            className={`w-7 h-7 object-contain transition-all duration-250 ${
              tab === 'profile'
                ? 'nav-active-bounce scale-110 opacity-100 drop-shadow-xs'
                : 'opacity-70 grayscale-[15%]'
            }`}
          />
          <span className="text-[10px] font-semibold">Profil</span>
          <span
            className={`h-0.5 w-4 rounded-full bg-[#6E5340] transition-opacity ${
              tab === 'profile' ? 'nav-active-dot opacity-100' : 'opacity-0'
            }`}
          />
        </button>
      </nav>

      {/* MENU PILIHAN TOMBOL + */}
      {openPlusMenu && (
        <div
          className="backdrop-fade fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end justify-center"
          onClick={(e) =>
            e.target === e.currentTarget && setOpenPlusMenu(false)
          }
        >
          <div className="sheet-up w-full max-w-md bg-white rounded-t-3xl p-5 space-y-3 border-t border-[#EDE6DF] shadow-2xl">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-bold text-[#2E241E]">
                Tambah Transaksi
              </h3>
              <button
                type="button"
                onClick={() => setOpenPlusMenu(false)}
                className="p-1.5 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF]"
              >
                <X className="w-4 h-4 text-[#735844]" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenPlusMenu(false);
                setScanResult(null);
                setEditTx(null);
                setOpenAddTx(true);
              }}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF] active:scale-[0.98] transition text-left hover:bg-[#F3ECE5]/60"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
                <PenLine className="w-5 h-5 text-[#735844]" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#2E241E]">
                  Isi Manual
                </div>
                <div className="text-[11px] text-[#8A7E75]">
                  Ketik pemasukan atau pengeluaran sendiri
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenPlusMenu(false);
                strukInputRef.current?.click();
              }}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EDE6DF] active:scale-[0.98] transition text-left hover:bg-[#F3ECE5]/60"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5 text-[#735844]" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#2E241E]">
                  Scan Struk
                </div>
                <div className="text-[11px] text-[#8A7E75]">
                  Foto struk belanja agar terisi otomatis
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      <AddTxModal
        open={openAddTx}
        onClose={() => {
          setOpenAddTx(false);
          setScanResult(null);
          setEditTx(null);
        }}
        dompetList={dompetList}
        txList={dashboard?.txList || []}
        actorOptions={userProfile.actorOptions}
        initialData={editTx || scanResult}
        onSubmit={handleSimpanTx}
        onSubmitBatch={handleSimpanBatchTx}
      />

      <TxDetailModal
        tx={selectedTx}
        deletingTxId={deletingTxId}
        onClose={() => setSelectedTx(null)}
        onEdit={(t) => {
          setEditTx(t);
          setScanResult(null);
          setOpenAddTx(true);
        }}
        onDelete={handleHapusTx}
      />

      <TrashModal
        open={openTrash}
        onClose={() => setOpenTrash(false)}
        onRefreshDashboard={handleRefreshDashboard}
        onRestore={handleRestoreTrash}
        onDeletePermanent={handleHapusPermanenTrash}
        onDeletePermanentBatch={handleHapusBatchTrash}
      />

      {toast && (
        <div
          key={toast.message}
          className="fixed top-[70px] left-1/2 -translate-x-1/2 z-[60] pointer-events-none max-w-[calc(100vw-2rem)] px-3.5 py-2 rounded-full shadow-lg border flex items-center gap-2 text-xs font-semibold whitespace-nowrap tab-fade-in bg-white/95 backdrop-blur-md border-[#EDE6DF] text-[#3D3129]"
        >
          {toast.kind === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#8C6D56]" />
          ) : toast.kind === 'deleted' ? (
            <span className="w-4 h-4 shrink-0 rounded-full bg-[#B85C4F]/15 text-[#B85C4F] flex items-center justify-center">
              <Trash2 className="w-2.5 h-2.5" />
            </span>
          ) : (
            <span className="w-4 h-4 shrink-0 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Check className="w-2.5 h-2.5" strokeWidth={3} />
            </span>
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}

      <AIChatAssistant
        dashboard={dashboard}
        dompetList={dompetList}
        tagihan={tagihan}
        budgetList={budgetList}
        tabunganList={tabunganList}
        aktorAktif={aktorAktif}
        actorOptions={userProfile.actorOptions}
        onSaveTx={handleSimpanTx}
      />

      <LoadingOverlay
        open={overlay.open}
        label={overlay.label}
        sublabel={overlay.sublabel}
      />
    </div>
  );
}
