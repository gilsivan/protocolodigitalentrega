export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; classes: string }> = {
    pendente: { label: "Pendente", classes: "bg-muted text-muted-foreground" },
    motorista_atribuido: { label: "Atribuída", classes: "bg-accent text-accent-foreground" },
    em_preparacao: { label: "Preparação", classes: "bg-warning/25 text-foreground" },
    em_rota: { label: "Em Rota", classes: "bg-primary/15 text-primary" },
    entregue: { label: "Entregue", classes: "bg-success/20 text-foreground" },
    confirmada: { label: "Confirmada", classes: "bg-success text-success-foreground" },
    contestada: { label: "Contestada", classes: "bg-destructive/15 text-destructive" },
    cancelada: { label: "Cancelada", classes: "bg-muted text-muted-foreground" },
    ativa: { label: "Ativa", classes: "bg-success/20 text-foreground" },
    inativa: { label: "Inativa", classes: "bg-muted text-muted-foreground" },
    ativo: { label: "Ativo", classes: "bg-success/20 text-foreground" },
    inativo: { label: "Inativo", classes: "bg-muted text-muted-foreground" },
    ferias: { label: "Férias", classes: "bg-accent text-accent-foreground" },
    afastado: { label: "Afastado", classes: "bg-warning/25 text-foreground" },
  };
  const s = map[status] ?? { label: status, classes: "bg-muted text-muted-foreground" };
  return <span className={`status-badge ${s.classes}`}>{s.label}</span>;
}
