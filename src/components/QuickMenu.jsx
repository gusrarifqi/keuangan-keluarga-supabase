const MENUS = [
  { id: 'saham', label: 'Saham', icon: '/icons/saham.png' },
  { id: 'perhiasan', label: 'Emas', icon: '/icons/emas.png' },
  { id: 'cicilan', label: 'Cicilan', icon: '/icons/cicilan.png' },
  { id: 'budget', label: 'Budget', icon: '/icons/budget.png' },
  { id: 'tabungan', label: 'Tabungan', icon: '/icons/tabungan.png' },
  { id: 'tagihan', label: 'Tagihan', icon: '/icons/tagihan.png' },
  { id: 'kurs', label: 'Kurs', icon: '/icons/kurs.png' },
];

/**
 * Grid menu pintasan utama di beranda untuk membuka sub-halaman fitur.
 */
export default function QuickMenu({ onSelect }) {
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-3 py-1">
      {MENUS.map((m, idx) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onSelect(m.id)}
          style={{ animationDelay: `${60 + idx * 35}ms` }}
          className="icon-pop group flex flex-col items-center justify-center gap-1.5 text-[#3D3129] text-[11px] font-semibold active:scale-90 transition-transform duration-150"
        >
          <img
            src={m.icon}
            alt={m.label}
            className="w-14 h-14 object-contain transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
            loading="lazy"
          />
          <span className="leading-tight truncate max-w-full">{m.label}</span>
        </button>
      ))}
    </div>
  );
}
