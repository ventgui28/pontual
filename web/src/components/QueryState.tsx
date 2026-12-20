interface Props {
  pending: boolean;
  error: Error | null;
}

export function QueryState({ pending, error }: Props) {
  if (error) {
    return <p role="alert">{error.message}</p>;
  }
  return pending ? (
    <div className="skeleton" aria-busy="true">
      <p className="visually-hidden">A carregar…</p>
      <span />
      <span />
      <span />
    </div>
  ) : null;
}
