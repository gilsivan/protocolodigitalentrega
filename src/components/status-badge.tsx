interface StatusVisual {
  label: string;
  marcador: string;
  cor: string;
  borda?: string;
  texto?: string;
}

export function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const map: Record<string, StatusVisual> = {
    pendente: {
      label: "Pendente",
      marcador: "rounded-full border-2 border-muted-foreground/70 bg-transparent",
      cor: "text-muted-foreground",
    },
    motorista_atribuido: {
      label: "Atribuída",
      marcador: "rotate-45 rounded-[2px] bg-bronze",
      cor: "text-bronze",
    },
    em_preparacao: {
      label: "Preparação",
      marcador: "rounded-[2px] bg-warning",
      cor: "text-warning",
    },
    em_rota: {
      label: "Em rota",
      marcador: "animate-pulse rounded-full bg-primary ring-2 ring-primary/20",
      cor: "text-primary",
      borda: "border-primary/35",
    },
    entregue: {
      label: "Entregue",
      marcador: "rounded-full bg-success",
      cor: "text-success",
    },
    confirmada: {
      label: "Confirmada",
      marcador: "rounded-full bg-success ring-2 ring-success/25",
      cor: "text-success",
      borda: "border-success/40",
      texto: "font-bold",
    },
    contestada: {
      label: "Contestada",
      marcador: "rounded-[2px] bg-destructive",
      cor: "text-destructive",
      borda: "border-destructive/45",
      texto: "font-bold",
    },
    cancelada: {
      label: "Cancelada",
      marcador: "rounded-full border border-muted-foreground/60 bg-transparent",
      cor: "text-muted-foreground",
      borda: "border-dashed",
      texto: "line-through decoration-muted-foreground/60",
    },
    ativa: { label: "Ativa", marcador: "rounded-full bg-success", cor: "text-success" },
    inativa: {
      label: "Inativa",
      marcador: "rounded-full border border-muted-foreground/60 bg-transparent",
      cor: "text-muted-foreground",
      borda: "border-dashed",
    },
    ativo: { label: "Ativo", marcador: "rounded-full bg-success", cor: "text-success" },
    inativo: {
      label: "Inativo",
      marcador: "rounded-full border border-muted-foreground/60 bg-transparent",
      cor: "text-muted-foreground",
      borda: "border-dashed",
    },
    ferias: {
      label: "Férias",
      marcador: "rotate-45 rounded-[2px] bg-bronze",
      cor: "text-bronze",
    },
    afastado: {
      label: "Afastado",
      marcador: "rounded-[2px] bg-warning",
      cor: "text-warning",
      borda: "border-warning/45",
    },
  };
  const s = map[status] ?? {
    label: status,
    marcador: "rounded-full border-2 border-muted-foreground/70 bg-transparent",
    cor: "text-muted-foreground",
  };

  return (
    <span className={`status-badge ${s.cor} ${s.borda ?? ""} ${className}`} aria-label={`Status: ${s.label}`}>
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 ${s.marcador}`} />
      <span className={`text-foreground ${s.texto ?? ""}`}>{s.label}</span>
    </span>
  );
}
