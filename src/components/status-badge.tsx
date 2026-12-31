export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; dot: string }> = {
    pendente: { label: "Pendente", dot: "bg-muted-foreground/60" },
    motorista_atribuido: { label: "Atribuída", dot: "bg-bronze" },
    em_preparacao: { label: "Preparação", dot: "bg-warning" },
    em_rota: { label: "Em rota", dot: "bg-primary" },
    entregue: { label: "Entregue", dot: "bg-success" },
    confirmada: { label: "Confirmada", dot: "bg-success" },
    contestada: { label: "Contestada", dot: "bg-destructive" },
    cancelada: { label: "Cancelada", dot: "bg-muted-foreground/40" },
    ativa: { label: "Ativa", dot: "bg-success" },
    inativa: { label: "Inativa", dot: "bg-muted-foreground/40" },
    ativo: { label: "Ativo", dot: "bg-success" },
    inativo: { label: "Inativo", dot: "bg-muted-foreground/40" },
    ferias: { label: "Férias", dot: "bg-bronze" },
    afastado: { label: "Afastado", dot: "bg-warning" },
  };
  const s = map[status] ?? { label: status, dot: "bg-muted-foreground/60" };
  return (
    <span className="status-badge">
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
