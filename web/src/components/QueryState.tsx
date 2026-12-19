interface Props {
  pending: boolean;
  error: Error | null;
}

export function QueryState({ pending, error }: Props) {
  if (error) {
    return <p role="alert">{error.message}</p>;
  }
  return pending ? <p>A carregar…</p> : null;
}
