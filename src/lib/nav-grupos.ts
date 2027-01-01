import type { AppRole } from "@/lib/auth";

export interface NavItemDef {
  to: string;
  label: string;
}

export interface NavGrupo {
  label: string;
  items: NavItemDef[];
}

// Menu lateral por categoria, sem sanfona. Grupo vazio nao aparece:
// cada papel so recebe os grupos que tem item para ele.
export const NAV_GRUPOS: Record<AppRole, NavGrupo[]> = {
  admin: [
    {
      label: "Operação",
      items: [
        { to: "/app", label: "Operação" },
        { to: "/app/entregas", label: "Entregas" },
      ],
    },
    {
      label: "Acompanhamento",
      items: [
        { to: "/app/relatorios", label: "Relatórios" },
        { to: "/app/fechamento-km", label: "Fechamento de KM" },
      ],
    },
    {
      label: "Cadastros",
      items: [
        { to: "/app/lojas", label: "Lojas" },
        { to: "/app/motoristas", label: "Motoristas" },
        { to: "/app/usuarios", label: "Usuários" },
      ],
    },
    {
      label: "Sistema",
      items: [
          { to: "/app/notificacoes", label: "Notificações" },
          { to: "/app/configuracoes", label: "Configurações" },
        ],
    },
  ],
  loja: [
    {
      label: "Operação",
      items: [
        { to: "/app", label: "Operação" },
        { to: "/app/entregas", label: "Entregas" },
        { to: "/app/entregas/nova", label: "Nova Entrega" },
      ],
    },
    {
      label: "Acompanhamento",
      items: [{ to: "/app/relatorios", label: "Relatórios" }],
    },
  ],
  motorista: [
    {
      label: "Operação",
      items: [{ to: "/app", label: "Pendentes" }],
    },
    {
      label: "Acompanhamento",
      items: [
        { to: "/app/mapa", label: "Rota Ativa" },
        { to: "/app/jornada-km", label: "Jornada de KM" },
        { to: "/app/historico", label: "Histórico" },
      ],
    },
  ],
};

export function gruposDoPapel(role: AppRole): NavGrupo[] {
  return NAV_GRUPOS[role].filter((grupo) => grupo.items.length > 0);
}

export function itensDoPapel(role: AppRole): NavItemDef[] {
  return gruposDoPapel(role).flatMap((grupo) => grupo.items);
}

// Navegação inferior do celular: destinos principais por papel e,
// para admin/loja, o restante dentro de "Mais". Motorista tem os
// quatro destinos direto na barra, sem Mais. Os rótulos curtos são
// só da barra; o menu completo continua com os nomes inteiros.
const NAV_MOBILE_PRINCIPAL: Record<AppRole, NavItemDef[]> = {
  admin: [
    { to: "/app", label: "Operação" },
    { to: "/app/entregas", label: "Entregas" },
    { to: "/app/notificacoes", label: "Avisos" },
  ],
  loja: [
    { to: "/app", label: "Operação" },
    { to: "/app/entregas", label: "Entregas" },
    { to: "/app/relatorios", label: "Relatórios" },
  ],
  motorista: [
    { to: "/app", label: "Entregas" },
    { to: "/app/mapa", label: "Rota" },
    { to: "/app/jornada-km", label: "Jornada KM" },
    { to: "/app/historico", label: "Histórico" },
  ],
};

export function itensMobilePrincipais(role: AppRole): NavItemDef[] {
  return NAV_MOBILE_PRINCIPAL[role];
}

/** Grupos que sobram para a folha "Mais", sem repetir a barra inferior. */
export function gruposMobileMais(role: AppRole): NavGrupo[] {
  const principais = new Set(itensMobilePrincipais(role).map((i) => i.to));
  return gruposDoPapel(role)
    .map((grupo) => ({ ...grupo, items: grupo.items.filter((i) => !principais.has(i.to)) }))
    .filter((grupo) => grupo.items.length > 0);
}
