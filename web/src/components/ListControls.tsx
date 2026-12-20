import { Icon } from './Icon';

const ORDERS = [
  { id: 'all', label: 'Todas', icon: null },
  { id: 'best', label: 'Mais pontuais', icon: 'trophy' },
  { id: 'worst', label: 'Menos pontuais', icon: 'alert' },
] as const;

export type Order = (typeof ORDERS)[number]['id'];

export const PER_PAGE = 10;

export function Orders({ value, onChange }: { value: Order; onChange: (order: Order) => void }) {
  return (
    <div className="orders" role="group" aria-label="Ordenar">
      {ORDERS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => {
            onChange(option.id);
          }}
        >
          {option.icon && <Icon name={option.icon} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** 1 2 3 4 5 … 10, keeping the current page in view. */
function pageNumbers(page: number, pages: number): (number | '…')[] {
  if (pages <= 7) {
    return Array.from({ length: pages }, (_, i) => i + 1);
  }
  const start = Math.min(Math.max(page - 2, 1), pages - 4);
  const near = Array.from({ length: 5 }, (_, i) => start + i);
  return [
    ...(start > 1 ? [1, '…' as const] : []),
    ...near,
    ...(start + 4 < pages ? ['…' as const, pages] : []),
  ];
}

interface PagerProps {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}

export function Pager({ page, pages, onPage }: PagerProps) {
  return (
    <nav className="pager" aria-label="Páginas">
      <button
        type="button"
        aria-label="Página anterior"
        disabled={page === 1}
        onClick={() => {
          onPage(page - 1);
        }}
      >
        ‹
      </button>
      {pageNumbers(page, pages).map((n, index) =>
        n === '…' ? (
          <span key={`gap-${String(index)}`}>…</span>
        ) : (
          <button
            key={n}
            type="button"
            aria-label={`Página ${String(n)}`}
            aria-current={n === page ? 'page' : undefined}
            onClick={() => {
              onPage(n);
            }}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        aria-label="Página seguinte"
        disabled={page === pages}
        onClick={() => {
          onPage(page + 1);
        }}
      >
        ›
      </button>
    </nav>
  );
}
