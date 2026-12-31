import type { Database } from "@/integrations/supabase/types";

/**
 * Colunas da entrega que podem ir para o navegador de qualquer papel.
 *
 * LGPD: `cliente_telefone` NÃO entra aqui: o motorista não vê o número
 * do cliente. Loja/admin buscam o telefone pela RPC
 * `get_entrega_telefone` (SECURITY DEFINER, só loja dona/admin), e a
 * leitura direta da coluna é fechada no banco (grant coluna a coluna,
 * excluindo telefone e token_publico).
 *
 * As strings são literais completos porque o cliente tipado do Supabase
 * só infere o resultado de select literal.
 */
const COLUNAS_BASE =
  "id, protocolo, numero_pedido, cliente_nome, endereco, cidade, estado, cep, produtos, quantidade, observacoes, ordem_rota, status, loja_id, motorista_id, created_by, created_at, updated_at, data_prevista, data_inicio_rota, data_fim_rota, rota_inicio_at, rota_fim_at, entregue_at, confirmado_at, contestado_at, contestacao_motivo, recebedor_nome, recebedor_documento, entrega_observacoes, tempo_conclusao_segundos, km_total, lat_inicial, lng_inicial, lat_final, lng_final, lat_entrega, lng_entrega, gps_lat_atual, gps_lng_atual, gps_atualizado_em, assinatura_url, foto_recebedor_url, foto_fachada_url, chave_nfe" as const;

/** Motorista: sem telefone, e-mail nem documento do cliente. */
export const ENTREGAS_SELECT_MOTORISTA = COLUNAS_BASE;

/** Loja/admin: tudo menos o telefone (que vem pela RPC) e o token. */
export const ENTREGAS_SELECT_SEM_TELEFONE =
  `${COLUNAS_BASE}, cliente_documento, cliente_email` as const;

export const ENTREGAS_SELECT_DETALHE_MOTORISTA =
  `${COLUNAS_BASE}, lojas(nome_fantasia,razao_social), motoristas(nome,veiculo,placa)` as const;

export const ENTREGAS_SELECT_DETALHE =
  `${COLUNAS_BASE}, cliente_documento, cliente_email, lojas(nome_fantasia,razao_social), motoristas(nome,veiculo,placa)` as const;

export const ENTREGAS_SELECT_LISTA =
  `${COLUNAS_BASE}, lojas(nome_fantasia), motoristas(nome)` as const;

export type EntregaSemTelefone = Omit<
  Database["public"]["Tables"]["entregas"]["Row"],
  "cliente_telefone" | "token_publico"
>;
