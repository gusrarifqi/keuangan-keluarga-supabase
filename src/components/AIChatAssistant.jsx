import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  Check,
  Loader2,
  Pencil,
  Ban,
} from 'lucide-react';
import { apiPost } from '../api';

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

const QUICK_PROMPTS = [
  'Pengeluaran bulan ini',
  'Kategori terbesar',
  'Cek saldo',
  'Saran hemat',
];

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

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Halo! Aku siap bantu cek ringkasan keuanganmu atau catat transaksi lewat chat. Contoh: "beli kopi 35rb pakai BCA".',
  time: '',
  draftTx: null,
  draftStatus: null,
};

function getTimeLabel() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * Komponen mandiri Asisten Keuangan AI: tombol bulat mengambang (FAB)
 * + bottom-sheet chat untuk tanya-jawab keuangan & konfirmasi draft transaksi.
 */
export default function AIChatAssistant({
  dashboard,
  dompetList = [],
  tagihan = [],
  budgetList = [],
  tabunganList = [],
  aktorAktif = 'Suami',
  actorOptions = ['Suami', 'Istri', 'Anak', 'Berdua'],
  onSaveTx,
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [savingMsgId, setSavingMsgId] = useState(null);

  const listEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(t);
  }, [open, messages, sending, editingMsgId]);

  const walletNameMap = useMemo(() => {
    const map = {};
    for (const w of dompetList) {
      const k = String(w.kode || '').trim().toLowerCase();
      if (k) map[k] = w.nama || w.nama_dompet || k.toUpperCase();
    }
    return map;
  }, [dompetList]);

  // Merangkum konteks keuangan lengkap untuk dikirim ke Edge Function chat-ai
  const buildContext = () => {
    const now = new Date();
    const bulanIni = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const tanggalHariIni = `${bulanIni}-${String(now.getDate()).padStart(2, '0')}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const bulanLalu = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const rawTx = Array.isArray(dashboard?.txList) ? dashboard.txList : [];
    const nonTfTx = rawTx.filter((t) => {
      const idUpper = String(t.id || '').toUpperCase();
      const ketLower = String(t.ket || '').toLowerCase();
      return !(
        idUpper.startsWith('TF-') ||
        ketLower.startsWith('transfer ke ') ||
        ketLower.startsWith('transfer dari ')
      );
    });

    let pemasukanBulanIni = 0;
    let pengeluaranBulanIni = 0;
    const katMapIni = {};
    const katMapLalu = {};
    const bulananMap = {};

    for (const t of nonTfTx) {
      const tgl = String(t.tglIso || t.tgl || '');
      const ym = tgl.slice(0, 7);
      const nom = Number(t.nominal) || 0;

      if (/^\d{4}-\d{2}$/.test(ym)) {
        if (!bulananMap[ym]) {
          bulananMap[ym] = { bulan: ym, pemasukan: 0, pengeluaran: 0 };
        }
        if (t.tipe === 'MASUK') bulananMap[ym].pemasukan += nom;
        else if (t.tipe === 'KELUAR') bulananMap[ym].pengeluaran += nom;
      }

      if (ym === bulanIni) {
        if (t.tipe === 'MASUK') {
          pemasukanBulanIni += nom;
        } else if (t.tipe === 'KELUAR') {
          pengeluaranBulanIni += nom;
          const kat = t.kategori || 'Lain-lain';
          katMapIni[kat] = (katMapIni[kat] || 0) + nom;
        }
      } else if (ym === bulanLalu && t.tipe === 'KELUAR') {
        const kat = t.kategori || 'Lain-lain';
        katMapLalu[kat] = (katMapLalu[kat] || 0) + nom;
      }
    }

    const ringkasanBulanan = Object.values(bulananMap)
      .sort((a, b) => a.bulan.localeCompare(b.bulan))
      .slice(-6)
      .map((b) => ({
        bulan: b.bulan,
        pemasukan: Math.round(b.pemasukan),
        pengeluaran: Math.round(b.pengeluaran),
        selisih: Math.round(b.pemasukan - b.pengeluaran),
      }));

    const kategoriBulanIni = Object.entries(katMapIni)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([kategori, total]) => ({ kategori, total: Math.round(total) }));

    const kategoriBulanLalu = Object.entries(katMapLalu)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([kategori, total]) => ({ kategori, total: Math.round(total) }));

    const transaksiTerbaru = nonTfTx.slice(0, 60).map((t) => {
      const row = {
        tgl: String(t.tglIso || t.tgl || '').slice(0, 10),
        tipe: t.tipe,
        nominal: Math.round(Number(t.nominal) || 0),
        ket: String(t.ket || '').slice(0, 60),
        kategori: t.kategori || '',
        dompet: String(t.dompet || '').toLowerCase(),
        aktor: t.aktor || '',
      };
      if (Array.isArray(t.details) && t.details.length > 0) {
        row.items = t.details.slice(0, 10).map((d) => ({
          nama: String(d.nama || '').slice(0, 40),
          harga: Math.round(Number(d.harga) || 0),
        }));
      }
      return row;
    });

    const cicilanAktif = (dashboard?.cicilan?.list || [])
      .filter((c) => String(c.status || '').toUpperCase() !== 'LUNAS')
      .map((c) => ({
        nama: c.nama,
        perBulan: Math.round(Number(c.perBulan) || 0),
        sisaBulan: Number(c.sisaBulan) || 0,
        sisaUtang: Math.round(Number(c.sisaUtang) || 0),
        jatuhTempo: Number(c.jatuhTempo) || 1,
        sudahBayarBulanIni: Boolean(c.sudahBayarBulanIni),
      }));

    const budget = (Array.isArray(budgetList) ? budgetList : []).map((b) => {
      const limit = Math.round(Number(b.limit ?? b.limitBulanan) || 0);
      const terpakai = Math.round(Number(katMapIni[b.kategori]) || 0);
      return {
        kategori: b.kategori,
        limit,
        terpakaiBulanIni: terpakai,
        sisa: limit - terpakai,
      };
    });

    const tabungan = (Array.isArray(tabunganList) ? tabunganList : []).map((g) => {
      const target = Math.round(Number(g.target ?? g.nominalTarget) || 0);
      const terkumpul = Math.round(Number(g.terkumpul) || 0);
      return {
        nama: g.nama || g.namaTarget,
        target,
        terkumpul,
        persen: target > 0 ? Math.round((terkumpul / target) * 100) : 0,
        targetTanggal: g.targetTanggal || '',
        status: g.status || 'AKTIF',
      };
    });

    const tagihanRutin = (Array.isArray(tagihan) ? tagihan : []).map((tg) => ({
      nama: tg.nama,
      nominal: Math.round(Number(tg.nominal) || 0),
      jatuhTempo: Number(tg.jatuhTempo) || 1,
      kategori: tg.kategori || '',
      sudahBayarBulanIni: Boolean(tg.sudahBayarBulanIni),
    }));

    const sahamPosisi = (dashboard?.saham?.list || [])
      .slice()
      .sort((a, b) => (Number(b.nilai) || 0) - (Number(a.nilai) || 0))
      .slice(0, 15)
      .map((s) => ({
        ticker: s.ticker,
        pasar: s.pasar,
        qty: Number(s.qty) || 0,
        hargaAvg: Number(s.hargaAvg) || 0,
        hargaSekarang: Number(s.hargaSekarang) || 0,
        nilaiIdr: Math.round(Number(s.nilai) || 0),
        plIdr: Math.round(Number(s.pl) || 0),
        sekuritas: s.sekuritas || '',
        pemilik: s.pemilik || '',
      }));

    const perhiasanList = (dashboard?.perhiasan?.list || []).map((p) => ({
      jenis: p.jenis,
      nama: p.nama,
      qty: p.qty,
      hargaBeli: Math.round(Number(p.hargaBeli) || 0),
      tanggalBeli: p.tanggalBeli || '',
      pemilik: p.pemilik || '',
    }));

    return {
      tanggalHariIni,
      bulanIni,
      bulanLalu,
      totalSaldoBank: Math.round(Number(dashboard?.totalSaldoBank) || 0),
      totalKekayaan: Math.round(Number(dashboard?.totalKekayaan) || 0),
      pemasukanBulanIni: Math.round(pemasukanBulanIni),
      pengeluaranBulanIni: Math.round(pengeluaranBulanIni),
      ringkasanBulanan,
      dompet: dompetList.map((w) => ({
        kode: String(w.kode || '').trim().toLowerCase(),
        nama: w.nama || w.nama_dompet || String(w.kode || '').toUpperCase(),
        saldo: Math.round(Number(w.saldo) || 0),
      })),
      kategoriBulanIni,
      kategoriBulanLalu,
      transaksiTerbaru,
      cicilan: {
        totalSisaUtang: Math.round(Number(dashboard?.cicilan?.totalSisaUtang) || 0),
        kewajibanBulanIni: Math.round(Number(dashboard?.cicilan?.kewajibanBulanIni) || 0),
        aktif: cicilanAktif,
      },
      tagihanRutin,
      budget,
      tabungan,
      saham: {
        totalNilai: Math.round(Number(dashboard?.saham?.totalNilai) || 0),
        totalModal: Math.round(Number(dashboard?.saham?.totalModal) || 0),
        totalPL: Math.round(Number(dashboard?.saham?.totalPL) || 0),
        kursUSD: Number(dashboard?.kursUSD ?? dashboard?.saham?.kursUSD) || 0,
        posisi: sahamPosisi,
      },
      perhiasan: {
        totalNilai: Math.round(Number(dashboard?.perhiasan?.totalNilai) || 0),
        list: perhiasanList,
      },
      defaultAktor: aktorAktif || actorOptions[0] || 'Suami',
      actorOptions,
    };
  };

  const handleSend = async (rawText) => {
    const text = String(rawText ?? input).trim();
    if (!text || sending) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: getTimeLabel(),
      draftTx: null,
      draftStatus: null,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await apiPost('chatAI', {
        messages: apiMessages,
        context: buildContext(),
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res?.reply || 'Oke, ada lagi yang bisa kubantu?',
        time: getTimeLabel(),
        draftTx: res?.draftTx || null,
        draftStatus: res?.draftTx ? 'pending' : null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text:
            err?.message ||
            'Gagal menghubungi Asisten AI. Pastikan Edge Function chat-ai sudah di-deploy.',
          time: getTimeLabel(),
          isError: true,
          draftTx: null,
          draftStatus: null,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setEditingMsgId(null);
    setEditDraft(null);
    setInput('');
  };

  const handleCancelDraft = (msgId) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, draftStatus: 'cancelled' } : m)),
    );
    if (editingMsgId === msgId) {
      setEditingMsgId(null);
      setEditDraft(null);
    }
  };

  const handleStartEdit = (msg) => {
    setEditingMsgId(msg.id);
    setEditDraft({ ...msg.draftTx });
  };

  const handleApplyEdit = (msgId) => {
    const cleanNom = Number(editDraft?.nominal) || 0;
    if (cleanNom <= 0) {
      alert('Nominal harus lebih dari 0.');
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, draftTx: { ...editDraft, nominal: cleanNom } } : m,
      ),
    );
    setEditingMsgId(null);
    setEditDraft(null);
  };

  const handleConfirmSave = async (msg) => {
    const draft = editingMsgId === msg.id && editDraft ? editDraft : msg.draftTx;
    if (!draft || !onSaveTx) return;

    const nominal = Number(draft.nominal) || 0;
    if (nominal <= 0) {
      alert('Nominal harus lebih dari 0.');
      return;
    }
    if (draft.tipe === 'TRANSFER') {
      if (!draft.dompet || !draft.dompetTujuan || draft.dompet === draft.dompetTujuan) {
        alert('Dompet asal dan tujuan transfer harus berbeda. Klik "Ubah" untuk memilih dompet.');
        return;
      }
    }

    setSavingMsgId(msg.id);
    try {
      await onSaveTx({
        tipe: draft.tipe,
        nominal,
        ket: draft.ket || '',
        dompet: draft.dompet || dompetList[0]?.kode || '',
        dompetTujuan: draft.tipe === 'TRANSFER' ? draft.dompetTujuan : '',
        biayaAdmin: draft.tipe === 'TRANSFER' ? Number(draft.biayaAdmin) || 0 : 0,
        aktor: draft.aktor || aktorAktif || 'Suami',
        kategoriManual: draft.tipe === 'TRANSFER' ? '' : draft.kategori || '',
        items: [],
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, draftTx: { ...draft, nominal }, draftStatus: 'saved' }
            : m,
        ),
      );
      if (editingMsgId === msg.id) {
        setEditingMsgId(null);
        setEditDraft(null);
      }
    } catch (err) {
      alert('Gagal menyimpan transaksi: ' + (err?.message || err));
    } finally {
      setSavingMsgId(null);
    }
  };

  const renderDraftCard = (msg) => {
    const d = msg.draftTx;
    if (!d) return null;

    const isEditing = editingMsgId === msg.id && editDraft;
    const isSaving = savingMsgId === msg.id;
    const tipeBadgeClass =
      d.tipe === 'MASUK'
        ? 'text-[#4F7A5E]'
        : d.tipe === 'TRANSFER'
          ? 'text-[#8C6D56]'
          : 'text-[#B85C4F]';

    const dompetLabel = (kode) =>
      walletNameMap[String(kode || '').toLowerCase()] ||
      String(kode || '-').toUpperCase();

    return (
      <div className="mt-2 rounded-2xl bg-white border border-[#EDE6DF] p-3.5 shadow-xs space-y-2.5 text-[#3D3129]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8C6D56]">
            <Sparkles className="w-3 h-3" />
            Draft Transaksi
          </span>
          {msg.draftStatus === 'pending' && !isEditing && (
            <button
              type="button"
              onClick={() => handleStartEdit(msg)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#735844] hover:text-[#4B392C] px-2 py-0.5 rounded-lg bg-[#FAF8F5] border border-[#EDE6DF]"
            >
              <Pencil className="w-2.5 h-2.5" />
              Ubah
            </button>
          )}
          {msg.draftStatus === 'saved' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#4F7A5E] bg-[#4F7A5E]/10 px-2 py-0.5 rounded-full">
              <Check className="w-2.5 h-2.5" />
              Tersimpan
            </span>
          )}
          {msg.draftStatus === 'cancelled' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8A7E75] bg-[#EFE7DF] px-2 py-0.5 rounded-full">
              <Ban className="w-2.5 h-2.5" />
              Dibatalkan
            </span>
          )}
        </div>

        {isEditing ? (
          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={editDraft.tipe}
                onChange={(e) => {
                  const nextTipe = e.target.value;
                  setEditDraft((prev) => ({
                    ...prev,
                    tipe: nextTipe,
                    kategori:
                      nextTipe === 'TRANSFER'
                        ? 'Transfer'
                        : nextTipe === 'MASUK'
                          ? 'Pemasukan'
                          : 'Lain-lain',
                  }));
                }}
                className="border border-[#EDE6DF] rounded-xl px-2 py-1.5 bg-[#FAF8F5] outline-none"
              >
                <option value="KELUAR">Keluar</option>
                <option value="MASUK">Masuk</option>
                <option value="TRANSFER">Transfer</option>
              </select>
              <input
                type="number"
                inputMode="numeric"
                value={editDraft.nominal}
                onChange={(e) =>
                  setEditDraft((prev) => ({ ...prev, nominal: e.target.value }))
                }
                placeholder="Nominal"
                className="border border-[#EDE6DF] rounded-xl px-2 py-1.5 bg-[#FAF8F5] font-semibold outline-none"
              />
            </div>

            <input
              type="text"
              value={editDraft.ket}
              onChange={(e) =>
                setEditDraft((prev) => ({ ...prev, ket: e.target.value }))
              }
              placeholder="Keterangan"
              className="w-full border border-[#EDE6DF] rounded-xl px-2.5 py-1.5 bg-[#FAF8F5] outline-none"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={editDraft.dompet}
                onChange={(e) =>
                  setEditDraft((prev) => ({ ...prev, dompet: e.target.value }))
                }
                className="border border-[#EDE6DF] rounded-xl px-2 py-1.5 bg-[#FAF8F5] outline-none"
              >
                {dompetList.map((w) => (
                  <option key={w.kode} value={String(w.kode).toLowerCase()}>
                    {w.nama || w.kode}
                  </option>
                ))}
              </select>

              {editDraft.tipe === 'TRANSFER' ? (
                <select
                  value={editDraft.dompetTujuan}
                  onChange={(e) =>
                    setEditDraft((prev) => ({
                      ...prev,
                      dompetTujuan: e.target.value,
                    }))
                  }
                  className="border border-[#EDE6DF] rounded-xl px-2 py-1.5 bg-[#FAF8F5] outline-none"
                >
                  <option value="">Ke dompet...</option>
                  {dompetList.map((w) => (
                    <option key={w.kode} value={String(w.kode).toLowerCase()}>
                      {w.nama || w.kode}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={editDraft.kategori}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, kategori: e.target.value }))
                  }
                  className="border border-[#EDE6DF] rounded-xl px-2 py-1.5 bg-[#FAF8F5] outline-none"
                >
                  {(editDraft.tipe === 'MASUK'
                    ? KATEGORI_MASUK
                    : KATEGORI_KELUAR
                  ).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingMsgId(null);
                  setEditDraft(null);
                }}
                className="py-1.5 rounded-xl border border-[#EDE6DF] text-[#735844] font-semibold bg-[#FAF8F5]"
              >
                Batal Ubah
              </button>
              <button
                type="button"
                onClick={() => handleApplyEdit(msg.id)}
                className="py-1.5 rounded-xl bg-[#735844] text-white font-semibold"
              >
                Terapkan
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-0.5">
              <div className="text-sm font-extrabold tracking-tight">
                <span className={tipeBadgeClass}>{d.tipe}</span>
                <span className="text-[#9A8E85] mx-1.5">•</span>
                <span>{rp(d.nominal)}</span>
              </div>
              <div className="text-xs font-bold text-[#2E241E]">{d.ket}</div>
              <div className="text-[11px] text-[#8A7E75] space-y-0.5 pt-0.5">
                {d.tipe !== 'TRANSFER' && <div>Kategori: {d.kategori}</div>}
                <div>
                  Dompet:{' '}
                  {d.tipe === 'TRANSFER'
                    ? `${dompetLabel(d.dompet)} → ${dompetLabel(d.dompetTujuan)}`
                    : dompetLabel(d.dompet)}
                </div>
                {d.tipe === 'TRANSFER' && Number(d.biayaAdmin) > 0 && (
                  <div>Biaya Admin: {rp(d.biayaAdmin)}</div>
                )}
              </div>
            </div>

            {msg.draftStatus === 'pending' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleCancelDraft(msg.id)}
                  className="py-2 rounded-xl border border-[#EDE6DF] bg-[#FAF8F5] text-xs font-semibold text-[#735844] active:scale-[0.98] transition disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleConfirmSave(msg)}
                  className="py-2 rounded-xl bg-[#6E5340] hover:bg-[#5E4635] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Menyimpan
                    </>
                  ) : (
                    'Simpan Transaksi'
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Tombol mengambang Asisten AI di kanan bawah (di atas bottom navigation) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-[86px] right-[max(1rem,calc(50%-224px+1rem))] z-30 w-12 h-12 rounded-full bg-gradient-to-br from-[#4B392C] via-[#6E5340] to-[#8C6D56] text-white shadow-lg shadow-[#6E5340]/35 border-2 border-[#FAF8F5] flex items-center justify-center active:scale-90 transition"
          title="Asisten Keuangan AI"
          aria-label="Buka Asisten Keuangan AI"
        >
          <Sparkles className="w-5 h-5 text-[#F5DFC6]" />
        </button>
      )}

      {/* Panel Bottom-Sheet Chat AI */}
      {open && (
        <div
          className="backdrop-fade fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end justify-center"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="sheet-up w-full max-w-md bg-[#FAF8F5] rounded-t-3xl border-t border-[#EDE6DF] shadow-2xl flex flex-col max-h-[84vh] h-[640px]">
            {/* Drag bar + Header */}
            <div className="pt-2 pb-2.5 px-4 bg-white rounded-t-3xl border-b border-[#EDE6DF] shrink-0">
              <div className="w-9 h-1 rounded-full bg-[#E5DAD0] mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#6E5340] to-[#8C6D56] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#F5DFC6]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#2E241E] truncate">
                      Asisten Keuangan AI
                    </h3>
                    <p className="text-[10px] text-[#8A7E75] truncate">
                      Tanya insight & catat transaksi lewat chat
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="p-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-[#735844] active:scale-95 transition"
                    title="Reset percakapan"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="p-2 rounded-xl bg-[#FAF8F5] border border-[#EDE6DF] text-[#735844] active:scale-95 transition"
                    title="Tutup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick prompt chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2.5 pb-0.5">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend(chip)}
                    className="shrink-0 px-3 py-1 rounded-full bg-[#FAF8F5] hover:bg-[#EFE7DF] border border-[#EDE6DF] text-[11px] font-semibold text-[#735844] transition active:scale-95 disabled:opacity-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Area Percakapan */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6E5340] to-[#8C6D56] flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#F5DFC6]" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-[#4B392C] text-white rounded-tr-sm'
                            : msg.isError
                              ? 'bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-[#B85C4F] rounded-tl-sm'
                              : 'bg-[#EFE7DF] text-[#3D3129] rounded-tl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      {!isUser && msg.draftTx && (
                        <div className="w-full">{renderDraftCard(msg)}</div>
                      )}
                      {msg.time && (
                        <span className="text-[9px] text-[#9A8E85] mt-1 px-1">
                          {msg.time}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start gap-2">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6E5340] to-[#8C6D56] flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-[#F5DFC6]" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm bg-[#EFE7DF] px-3.5 py-2.5 text-xs text-[#735844] inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Sedang berpikir...
                  </div>
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3 bg-white border-t border-[#EDE6DF] flex items-center gap-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder="Tanya atau catat transaksi..."
                className="flex-1 min-w-0 rounded-full bg-[#FAF8F5] border border-[#EDE6DF] px-4 py-2.5 text-xs text-[#3D3129] placeholder:text-[#9A8E85] outline-none focus:border-[#8C6D56] transition disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="w-10 h-10 rounded-full bg-[#4B392C] hover:bg-[#3D2E23] text-white flex items-center justify-center shrink-0 active:scale-90 transition disabled:opacity-40"
                aria-label="Kirim pesan"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
