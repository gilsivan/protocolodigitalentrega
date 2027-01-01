import type { ReactNode, SVGProps } from "react";

/**
 * Ícones próprios do PDE: desenhados para o domínio (protocolo, rota,
 * assinatura, selo), no lugar dos pictogramas genéricos de biblioteca
 * (caixa, caminhão, loja de toldo) que davam cara de template.
 *
 * Linguagem: traço 1.7 com pontas redondas, formas do instrumento
 * operacional: folha de protocolo com carimbo, trajeto com origem e
 * destino, volante, assinatura. Um ponto cheio marca origem/registro.
 */
function base(children: ReactNode) {
  return function Icone({ className, ...props }: SVGProps<SVGSVGElement>) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
        {...props}
      >
        {children}
      </svg>
    );
  };
}

/** Folha de protocolo com linhas e carimbo: Entregas. */
export const IconProtocolo = base(
  <>
    <path d="M6.5 3.5h7L18 8v12.5h-11.5z" />
    <path d="M13.5 3.5V8H18" />
    <path d="M9.2 11h5.6M9.2 14h3.4" />
    <circle cx="15.6" cy="17.4" r="2.3" />
    <path d="m14.7 17.4.7.7 1.2-1.3" />
  </>,
);

/** Protocolos aguardando despacho: folhas empilhadas com ponto de registro: Pendentes. */
export const IconPendentes = base(
  <>
    <path d="M8.5 5.5h9v13h-9z" />
    <path d="M5.5 8.5v10h9" />
    <path d="M11.5 10h3.5M11.5 13h3.5" />
    <circle cx="11.6" cy="16.2" r="1.15" fill="currentColor" stroke="none" />
  </>,
);

/** Novo protocolo: folha com sinal de abertura: Nova Entrega. */
export const IconNovaEntrega = base(
  <>
    <path d="M6.5 3.5h7L18 8v12.5h-11.5z" />
    <path d="M13.5 3.5V8H18" />
    <path d="M12.2 11.2v5.6M9.4 14h5.6" />
  </>,
);

/** Trajeto: origem cheia, caminho curvo, destino em anel: Rota Ativa / em rota. */
export const IconRota = base(
  <>
    <circle cx="5.5" cy="18.5" r="1.6" fill="currentColor" stroke="none" />
    <path d="M5.5 16.4c0-4.4 4.2-4.6 7-6.2 2-1.2 3.4-2.6 4-4.7" strokeDasharray="0.1 3.1" strokeWidth="2.1" />
    <circle cx="17.2" cy="5.2" r="2.7" />
    <circle cx="17.2" cy="5.2" r="0.9" fill="currentColor" stroke="none" />
  </>,
);

/** Mostrador de operação: arco de instrumento com ponteiro: Operação. */
export const IconOperacao = base(
  <>
    <path d="M4 16.5a8.5 8.5 0 1 1 16 0" />
    <path d="M12 16.5 15.8 9.6" />
    <circle cx="12" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
    <path d="M4.8 19.5h14.4" />
  </>,
);

/** Etiqueta de balcão com furo: Lojas (sem toldo de pictograma). */
export const IconLoja = base(
  <>
    <path d="M4 4.5h7.2L20 13.3a2 2 0 0 1 0 2.8l-3.9 3.9a2 2 0 0 1-2.8 0L4.5 11.2z" />
    <circle cx="8.2" cy="8.7" r="1.4" />
  </>,
);

/** Volante: Motoristas. */
export const IconMotorista = base(
  <>
    <circle cx="12" cy="12" r="8.3" />
    <circle cx="12" cy="12" r="2.4" />
    <path d="M4.2 10.6h5.4M14.4 10.6h5.4M12 14.4v5.7" />
  </>,
);

/** Duas presenças, uma atrás da outra: Usuários. */
export const IconUsuarios = base(
  <>
    <circle cx="9.2" cy="8.6" r="3.1" />
    <path d="M3.8 19.6c.7-3 2.8-4.5 5.4-4.5s4.7 1.5 5.4 4.5" />
    <path d="M15.6 5.9a3.1 3.1 0 0 1 0 5.6M17.9 15.4c1.4.7 2.3 2 2.7 4" />
  </>,
);

/** Destinatário: presença com linha de assinatura embaixo: Cliente. */
export const IconCliente = base(
  <>
    <circle cx="12" cy="7.8" r="3.3" />
    <path d="M5.6 18.2c1-2.9 3.4-4.4 6.4-4.4s5.4 1.5 6.4 4.4" />
    <path d="M4.5 21h15" strokeDasharray="0.1 2.6" strokeWidth="2" />
  </>,
);

/** Colunas sobre linha de base com ponto de leitura: Relatórios. */
export const IconRelatorio = base(
  <>
    <path d="M4.5 4v15.5h15" />
    <path d="M8.5 15.5v-4M12.5 15.5V8.5M16.5 15.5v-6.2" strokeWidth="2.2" />
    <circle cx="16.5" cy="6" r="1.15" fill="currentColor" stroke="none" />
  </>,
);

/** Documento fiscal com dobra e linhas: Nota fiscal / documento. */
export const IconDocumento = base(
  <>
    <path d="M6.5 3.5h7L18 8v12.5h-11.5z" />
    <path d="M13.5 3.5V8H18" />
    <path d="M9.2 11.5h5.6M9.2 14.5h5.6M9.2 17.5h3.2" />
  </>,
);

/** Arco de retorno com ponteiro: Histórico. */
export const IconHistorico = base(
  <>
    <path d="M4.6 9.2A8 8 0 1 1 4 14.5" />
    <path d="M4.2 4.8v4.6h4.6" />
    <path d="M12 8.2V12l2.7 1.8" />
  </>,
);

/** Hodômetro: arco de velocímetro com ponteiro e janela de KM: Jornada de KM. */
export const IconHodometro = base(
  <>
    <path d="M4.5 16.5a8.5 8.5 0 1 1 15 0" />
    <path d="m12 13.5 3.6-4.2" />
    <circle cx="12" cy="13.5" r="1.15" fill="currentColor" stroke="none" />
    <path d="M8.5 19.5h7" />
    <path d="M10.2 19.5v-1.6M13.8 19.5v-1.6" />
  </>,
);

/** Saída: porta entreaberta com seta: Sair. */
export const IconSair = base(
  <>
    <path d="M13.5 4.5H6.8v15h6.7" />
    <path d="M10.5 12h9M16.8 8.8 20 12l-3.2 3.2" />
  </>,
);

/** Ponto de endereço: gota desenhada com centro cheio: Local/GPS. */
export const IconLocal = base(
  <>
    <path d="M12 21s-6.4-5.3-6.4-10.2a6.4 6.4 0 1 1 12.8 0C18.4 15.7 12 21 12 21Z" />
    <circle cx="12" cy="10.7" r="2" fill="currentColor" stroke="none" />
  </>,
);

/** Relógio de operação com marca de registro: Tempo/duração. */
export const IconTempo = base(
  <>
    <circle cx="12" cy="12.6" r="7.6" />
    <path d="M12 8.6v4.2l3 1.9" />
    <path d="M9.4 3.2h5.2" />
  </>,
);

/** Selo de confirmação: anel serrilhado simplificado com visto: Confirmado. */
export const IconConfirmado = base(
  <>
    <circle cx="12" cy="12" r="8.2" />
    <circle cx="12" cy="12" r="5.6" strokeDasharray="0.1 2.9" strokeWidth="2" />
    <path d="m8.9 12.3 2.1 2.1 4-4.4" />
  </>,
);

/** Alerta: triângulo de cantos suaves com ponto: Contestação/atenção. */
export const IconAlerta = base(
  <>
    <path d="M12 4.2 20.6 19a1.6 1.6 0 0 1-1.4 2.4H4.8A1.6 1.6 0 0 1 3.4 19Z" />
    <path d="M12 10v4.2" />
    <circle cx="12" cy="17.2" r="1.05" fill="currentColor" stroke="none" />
  </>,
);

/** Folha de data com anéis: Data prevista. */
export const IconData = base(
  <>
    <rect x="4.5" y="5.5" width="15" height="14.5" rx="2" />
    <path d="M4.5 10h15M8.5 3.5v4M15.5 3.5v4" />
    <circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none" />
  </>,
);

/** Enviar: seta de despacho sobre linha de base: enviar/criar. */
export const IconEnviar = base(
  <>
    <path d="M4.5 12h13M13.5 6.5 19 12l-5.5 5.5" />
    <path d="M4.5 19.5h9" strokeDasharray="0.1 2.6" strokeWidth="2" />
  </>,
);

/** Assinatura: traço cursivo sobre linha: evidência/assinatura. */
export const IconAssinatura = base(
  <>
    <path d="M4 16.5c2.6.4 3-6.8 4.6-6.8 1.4 0 .8 5.4 2.4 5.4 1.8 0 2.4-4.6 4-4.6 1.2 0 1.4 2.4 3 2.4" />
    <path d="M3.5 20h17" />
  </>,
);

/** Marca do PDE: selo de protocolo compacto para sidebar/login. */
export const IconSeloPde = base(
  <>
    <rect x="4" y="4" width="16" height="16" rx="4.5" />
    <path d="M8 15.8c1.8.3 2-4.6 3.1-4.6 1 0 .6 3.6 1.7 3.6 1.2 0 1.6-3 2.7-3" />
    <circle cx="16.4" cy="7.8" r="1.15" fill="currentColor" stroke="none" />
  </>,
);

/** Imprimir: folha saindo do aparelho: comprovante. */
export const IconImprimir = base(
  <>
    <path d="M7 8V3.8h10V8" />
    <path d="M5 8.5h14a1.8 1.8 0 0 1 1.8 1.8v5.2h-3.3M3.2 15.5v-5.2A1.8 1.8 0 0 1 5 8.5" />
    <rect x="7" y="13.5" width="10" height="7" rx="1.2" />
    <path d="M9.5 17h5" />
  </>,
);

/** Sino de aviso com ponto de registro: notificações do motorista. */
export const IconNotificacao = base(
  <>
    <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15L6 16Z" />
    <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    <circle cx="18" cy="5" r="2" fill="currentColor" stroke="none" />
  </>,
);

/** Grade de quatro blocos: folha "Mais" da navegação inferior. */
export const IconMais = base(
  <>
    <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.8" />
    <rect x="13" y="4.5" width="6.5" height="6.5" rx="1.8" />
    <rect x="4.5" y="13" width="6.5" height="6.5" rx="1.8" />
    <rect x="13" y="13" width="6.5" height="6.5" rx="3.2" />
  </>,
);

/**
 * Logo Nuvilla/PDE: N de verdade, com a diagonal virando rota em curva
 * que desce do topo esquerdo até a base direita. Origem no topo,
 * anel de destino na base. Mesma marca do ícone/splash Android.
 */
export function LogoNuvilla({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#2b2721" />
      <path d="M10.5 9v14" stroke="#f3eee3" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M21.5 9v14" stroke="#f3eee3" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M10.5 9c4.8.6 6.2 12.4 11 14" stroke="#c08a3e" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="10.5" cy="9" r="2" fill="#c08a3e" />
      <circle cx="21.5" cy="23" r="2.4" fill="#2b2721" stroke="#c08a3e" strokeWidth="1.7" />
      <circle cx="21.5" cy="23" r="0.75" fill="#c08a3e" />
    </svg>
  );
}
