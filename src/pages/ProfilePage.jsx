import { TrendingUp, Gem, Landmark, RefreshCw } from 'lucide-react';

const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');

export default function ProfilePage({ dashboard, onRefresh }) {
  const saham = dashboard?.saham || {};
  const perhiasan = dashboard?.perhiasan || {};
  const pl = Number(saham.totalPL) || 0;

  return (
    <div className="space-y-3">
      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold">Keuangan Keluarga</h2>
          <p className="text-[11px] text-[#8A7E75]">Suami & Istri</p>
        </div>
        <button
          onClick={onRefresh}
          className="p-2 rounded-xl bg-[#F3ECE5] text-[#8C6D56] active:scale-95 transition"
          title="Sinkronkan ulang"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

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

      <div className="bg-white border border-[#EDE6DF] rounded-2xl p-4 space-y-1">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8C6D56]">
          <Gem className="w-4 h-4" /> Aset Perhiasan
        </div>
        <div className="text-sm font-bold">{rp(perhiasan.totalNilai ?? 0)}</div>
        <div className="text-[11px] text-[#8A7E75]">
          {(perhiasan.list || []).length} item tercatat
        </div>
      </div>
    </div>
  );
}
