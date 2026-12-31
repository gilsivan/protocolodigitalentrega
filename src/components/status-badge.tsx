export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; dot: string; cor: string }> = {
    pendente: { label: "Pendente", dot: "bg-muted-foreground/60", cor: "text-muted-foreground" },
    motorista_atribuido: { label: "Atribuída", dot: "bg-bronze", cor: "text-bronze" },
    em_preparacao: { label: "Preparação", dot: "bg-warning", cor: "text-warning" },
    em_rota: { label: "Em rota", dot: "bg-primary", cor: "text-primary" },
    entregue: { label: "Entregue", dot: "bg-success", cor: "text-success" },
    confirmada: { label: "Confirmada", dot: "bg-success", cor: "text-success" },
    contestada: { label: "Contestada", dot: "bg-destructive", cor: "text-destructive" },
    cancelada: { label: "Cancelada", dot: "bg-muted-foreground/40", cor: "text-muted-foreground" },
    ativa: { label: "Ativa", dot: "bg-success", cor: "text-success" },
    inativa: { label: "Inativa", dot: "bg-muted-foreground/40", cor: "text-success" },
    ativo: { label: "Ativo", dot: "bg-success", cor: "text-success" },
    inativo: { label: "Inativo", dot: "bg-muted-foreground/40", cor: "text-success" },
    ferias: { label: "Férias", dot: "bg-bronze", cor: "text-bronze" },
    afastado: { label: "Afastado", dot: "bg-warning", cor: "text-warning" },
  };
  const s = map[status] ?? { label: status, dot: "bg-muted-foreground/60", cor: "text-muted-foreground" };
  return (
    <span className={`status-badge ${s.cor}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot} ${status === "em_rota" ? "animate-pulse" : ""}`} />
      <span className="text-foreground">{s.label}</span>
    </span>
  );
}
