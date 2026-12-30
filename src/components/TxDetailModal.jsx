import { useEffect, useState } from 'react';
import {
  X,
  Receipt,
  Pencil,
  Trash2,
  Calendar,
  Wallet,
  User,
  Tag,
  Loader2,
} from 'lucide-react';

// Memformat angka menjadi string Rupiah tanpa desimal
const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/**
 * Menormalkan berbagai format rincian item belanja (JSON string/object/array)
 * menjadi array seragam `{ id, nama, qty, harga, subtotal }`.
 */
function normalizeItems(raw) {
  let list = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }

  if (list && typeof list === 'object' && !Array.isArray(list)) {
    if (Array.isArray(list.items)) list = list.items;
    else if (Array.isArray(list.data)) list = list.data;
    else if (Array.isArray(list.detail)) list = list.detail;
  }

  if (!Array.isArray(list)) return [];

  return list
    .map((it, idx) => {
      if (typeof it === 'string') {
        return { id: idx, nama: it, qty: 1, harga: 0, subtotal: 0 };
      }
      const nama =
        it?.Nama_Item ??
        it?.nama_item ??
        it?.nama ??
        it?.name ??
        it?.item ??
        '';
      const qty = Number(it?.qty ?? it?.jumlah ?? 1) || 1;
      const harga =
        Number(it?.Harga ?? it?.harga ?? it?.price ?? it?.satuan ?? 0) || 0;
      const subtotal =
        Number(it?.subtotal ?? it?.total ?? qty * harga) || qty * harga;
      return {
        id: it?.id ?? it?.ID ?? `${idx}-${nama}`,
        nama: String(nama).trim(),
        qty,
        harga,
        subtotal,
      };
    })
    .filter((it) => it.nama);
}

/**
 * Modal detail transaksi yang menampilkan metadata, rincian item belanja,
 * selisih diskon/biaya tambahan, serta tombol Edit dan Hapus.
 */
export default function TxDetailModal({
  tx,
  deletingTxId,
  onClose,
  onEdit,
  onDelete,
}) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!tx) {
      setItems([]);
      return;
    }

    const embeddedRaw =
      tx.details ??
      tx.items ??
      tx.detailItems ??
      tx.detailBelanja ??
      tx.rincian ??
      tx.itemList ??
      tx.itemsJson ??
      tx.items_json ??
      [];

    setItems(normalizeItems(embeddedRaw));
  }, [tx]);

  if (!tx) return null;

  const isMasuk = tx.tipe === 'MASUK';
  const nominalTx = Number(tx.nominal) || 0;
  const adminFee = Number(tx.biayaAdmin ?? tx.admin ?? tx.fee ?? 0) || 0;
  const totalItems = items.reduce((s, it) => s + (Number(it.subtotal) || 0), 0);
  const selisih = nominalTx - totalItems;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 border-t sm:border border-[#EDE6DF] max-h-[88vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F3ECE5] flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5 text-[#8C6D56]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#3D3129] leading-snug">
                {tx.ket || tx.kategori || 'Detail Transaksi'}
              </h3>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span
                  className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isMasuk
                      ? 'bg-[#4F7A5E]/10 text-[#4F7A5E]'
                      : 'bg-[#B85C4F]/10 text-[#B85C4F]'
                  }`}
                >
                  {isMasuk ? 'PEMASUKAN' : 'PENGELUARAN'}
                </span>
                {tx.id && (
                  <span className="text-[10px] text-[#8A7E75] font-mono">
                    {tx.id}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#FAF8F5] text-[#3D3129]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nominal Utama */}
        <div className="bg-[#FAF8F5] border border-[#EDE6DF] rounded-2xl p-4">
          <div className="text-[11px] text-[#8A7E75]">Total Nominal</div>
          <div
            className={`text-2xl font-bold mt-0.5 ${
              isMasuk ? 'text-[#4F7A5E]' : 'text-[#3D3129]'
            }`}
          >
            {isMasuk ? '+' : '-'} {rp(nominalTx)}
          </div>
          {adminFee > 0 && (
            <div className="text-[11px] text-[#8A7E75] mt-1">
              Termasuk biaya admin:{' '}
              <span className="font-semibold">{rp(adminFee)}</span>
            </div>
          )}
        </div>

        {/* Metadata */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="bg-white border border-[#EDE6DF] rounded-xl p-3 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#8C6D56] shrink-0" />
            <div>
              <div className="text-[10px] text-[#8A7E75]">Tanggal</div>
              <div className="font-semibold text-[#3D3129]">
                {tx.tgl || tx.tglIso || tx.tanggal || '-'}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#EDE6DF] rounded-xl p-3 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#8C6D56] shrink-0" />
            <div>
              <div className="text-[10px] text-[#8A7E75]">Dompet</div>
              <div className="font-semibold text-[#3D3129]">
                {tx.dompetLabel || String(tx.dompet || '-').toUpperCase()}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#EDE6DF] rounded-xl p-3 flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#8C6D56] shrink-0" />
            <div>
              <div className="text-[10px] text-[#8A7E75]">Kategori</div>
              <div className="font-semibold text-[#3D3129]">
                {tx.kategori || '-'}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#EDE6DF] rounded-xl p-3 flex items-center gap-2">
            <User className="w-4 h-4 text-[#8C6D56] shrink-0" />
            <div>
              <div className="text-[10px] text-[#8A7E75]">Aktor</div>
              <div className="font-semibold text-[#3D3129]">
                {tx.aktor || '-'}
              </div>
            </div>
          </div>
        </div>

        {/* Daftar Item */}
        <div className="border border-[#EDE6DF] rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-[#3D3129]">
              Rincian Item ({items.length})
            </div>
            {items.length > 0 && (
              <div className="text-[11px] text-[#8A7E75]">
                Subtotal Item:{' '}
                <span className="font-semibold text-[#3D3129]">
                  {rp(totalItems)}
                </span>
              </div>
            )}
          </div>

          {items.length === 0 ? (
            <div className="text-xs text-[#8A7E75] py-2">
              Tidak ada rincian item tersimpan untuk transaksi ini.
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#EDE6DF]">
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#3D3129]">
                        {it.nama}
                      </div>
                      {it.qty > 1 && (
                        <div className="text-[11px] text-[#8A7E75]">
                          {it.qty} × {rp(it.harga)}
                        </div>
                      )}
                    </div>
                    <div className="font-bold text-[#3D3129] shrink-0">
                      {rp(it.subtotal)}
                    </div>
                  </div>
                ))}
              </div>

              {selisih !== 0 && (
                <div className="pt-2.5 border-t border-[#EDE6DF] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8A7E75]">
                      {selisih < 0
                        ? 'Diskon / Potongan'
                        : 'Biaya Tambahan / Selisih'}
                    </span>
                    <span
                      className={`font-semibold ${
                        selisih < 0 ? 'text-[#4F7A5E]' : 'text-[#B85C4F]'
                      }`}
                    >
                      {selisih < 0 ? '-' : '+'} {rp(Math.abs(selisih))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-[#3D3129] pt-1 border-t border-dashed border-[#EDE6DF]">
                    <span>Total Transaksi</span>
                    <span>{rp(nominalTx)}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Aksi */}
        <div className="flex items-center gap-2 pt-1">
          {onEdit && (
            <button
              type="button"
              disabled={Boolean(deletingTxId)}
              onClick={() => {
                onClose?.();
                onEdit(tx);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#8C6D56] text-white text-xs font-semibold active:scale-95 transition disabled:opacity-50"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              disabled={deletingTxId === tx.id}
              onClick={async () => {
                const ok = await onDelete(tx);
                if (ok !== false) onClose?.();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B85C4F]/10 border border-[#B85C4F]/25 text-[#B85C4F] text-xs font-semibold active:scale-95 transition disabled:opacity-70"
            >
              {deletingTxId === tx.id ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menghapus...
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
