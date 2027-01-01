export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      auditoria: {
        Row: {
          acao: string
          created_at: string
          detalhes: Json | null
          entidade: string | null
          entidade_id: string | null
          id: string
          ip: string | null
          perfil: string | null
          user_id: string | null
        }
        Insert: {
          acao: string
          created_at?: string
          detalhes?: Json | null
          entidade?: string | null
          entidade_id?: string | null
          id?: string
          ip?: string | null
          perfil?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          detalhes?: Json | null
          entidade?: string | null
          entidade_id?: string | null
          id?: string
          ip?: string | null
          perfil?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      clientes: {
        Row: {
          cep: string | null
          cidade: string | null
          created_at: string
          documento: string | null
          email: string | null
          endereco: string | null
          estado: string | null
          id: string
          loja_id: string | null
          nome: string
          telefone: string | null
          updated_at: string
        }
        Insert: {
          cep?: string | null
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          loja_id?: string | null
          nome: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cep?: string | null
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          loja_id?: string | null
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa_config: {
        Row: {
          id: boolean
          razao_social: string | null
          nome_fantasia: string | null
          cnpj: string | null
          endereco: string | null
          email_contato: string | null
          telefone: string | null
          encarregado_nome: string | null
          encarregado_email: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          razao_social?: string | null
          nome_fantasia?: string | null
          cnpj?: string | null
          endereco?: string | null
          email_contato?: string | null
          telefone?: string | null
          encarregado_nome?: string | null
          encarregado_email?: string | null
          updated_at?: string
        }
        Update: {
          id?: boolean
          razao_social?: string | null
          nome_fantasia?: string | null
          cnpj?: string | null
          endereco?: string | null
          email_contato?: string | null
          telefone?: string | null
          encarregado_nome?: string | null
          encarregado_email?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      entregas: {
        Row: {
          assinatura_url: string | null
          cep: string | null
          chave_nfe: string | null
          cidade: string | null
          cliente_documento: string | null
          cliente_email: string | null
          cliente_nome: string
          cliente_telefone: string | null
          confirmado_at: string | null
          contestacao_motivo: string | null
          contestado_at: string | null
          created_at: string
          created_by: string | null
          data_fim_rota: string | null
          data_inicio_rota: string | null
          data_prevista: string | null
          endereco: string
          entrega_observacoes: string | null
          entregue_at: string | null
          gps_atualizado_em: string | null
          gps_lat_atual: number | null
          gps_lng_atual: number | null
          estado: string | null
          foto_fachada_url: string | null
          foto_recebedor_url: string | null
          id: string
          km_total: number | null
          lat_entrega: number | null
          lat_final: number | null
          lat_inicial: number | null
          lng_entrega: number | null
          lng_final: number | null
          lng_inicial: number | null
          loja_id: string
          motorista_id: string | null
          numero_pedido: string | number
          observacoes: string | null
          ordem_rota: number | null
          produtos: string | null
          protocolo: string
          quantidade: number | null
          recebedor_documento: string | null
          recebedor_nome: string | null
          rota_fim_at: string | null
          rota_inicio_at: string | null
          status: Database["public"]["Enums"]["entrega_status"]
          tempo_conclusao_segundos: number | null
          token_publico: string
          updated_at: string
        }
        Insert: {
          assinatura_url?: string | null
          cep?: string | null
          chave_nfe?: string | null
          cidade?: string | null
          cliente_documento?: string | null
          cliente_email?: string | null
          cliente_nome: string
          cliente_telefone?: string | null
          confirmado_at?: string | null
          contestacao_motivo?: string | null
          contestado_at?: string | null
          created_at?: string
          created_by?: string | null
          data_fim_rota?: string | null
          data_inicio_rota?: string | null
          data_prevista?: string | null
          endereco: string
          entrega_observacoes?: string | null
          entregue_at?: string | null
          gps_atualizado_em?: string | null
          gps_lat_atual?: number | null
          gps_lng_atual?: number | null
          estado?: string | null
          foto_fachada_url?: string | null
          foto_recebedor_url?: string | null
          id?: string
          km_total?: number | null
          lat_entrega?: number | null
          lat_final?: number | null
          lat_inicial?: number | null
          lng_entrega?: number | null
          lng_final?: number | null
          lng_inicial?: number | null
          loja_id: string
          motorista_id?: string | null
          numero_pedido?: string | number | null
          observacoes?: string | null
          ordem_rota?: number | null
          produtos?: string | null
          protocolo?: string
          quantidade?: number | null
          recebedor_documento?: string | null
          recebedor_nome?: string | null
          rota_fim_at?: string | null
          rota_inicio_at?: string | null
          status?: Database["public"]["Enums"]["entrega_status"]
          tempo_conclusao_segundos?: number | null
          token_publico?: string
          updated_at?: string
        }
        Update: {
          assinatura_url?: string | null
          cep?: string | null
          chave_nfe?: string | null
          cidade?: string | null
          cliente_documento?: string | null
          cliente_email?: string | null
          cliente_nome?: string
          cliente_telefone?: string | null
          confirmado_at?: string | null
          contestacao_motivo?: string | null
          contestado_at?: string | null
          created_at?: string
          created_by?: string | null
          data_fim_rota?: string | null
          data_inicio_rota?: string | null
          data_prevista?: string | null
          endereco?: string
          entrega_observacoes?: string | null
          entregue_at?: string | null
          gps_atualizado_em?: string | null
          gps_lat_atual?: number | null
          gps_lng_atual?: number | null
          estado?: string | null
          foto_fachada_url?: string | null
          foto_recebedor_url?: string | null
          id?: string
          km_total?: number | null
          lat_entrega?: number | null
          lat_final?: number | null
          lat_inicial?: number | null
          lng_entrega?: number | null
          lng_final?: number | null
          lng_inicial?: number | null
          loja_id?: string
          motorista_id?: string | null
          numero_pedido?: string | number
          observacoes?: string | null
          ordem_rota?: number | null
          produtos?: string | null
          protocolo?: string
          quantidade?: number | null
          recebedor_documento?: string | null
          recebedor_nome?: string | null
          rota_fim_at?: string | null
          rota_inicio_at?: string | null
          status?: Database["public"]["Enums"]["entrega_status"]
          tempo_conclusao_segundos?: number | null
          token_publico?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entregas_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["id"]
          },
        ]
      }
      evidencias: {
        Row: {
          created_at: string
          entrega_id: string
          id: string
          tipo: string
          url: string
        }
        Insert: {
          created_at?: string
          entrega_id: string
          id?: string
          tipo: string
          url: string
        }
        Update: {
          created_at?: string
          entrega_id?: string
          id?: string
          tipo?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidencias_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: { id: string; user_id: string; motorista_id: string | null; loja_id: string | null; token: string; plataforma: string; ativo: boolean; criado_em: string; atualizado_em: string }
        Insert: { id?: string; user_id: string; motorista_id?: string | null; loja_id?: string | null; token: string; plataforma?: string; ativo?: boolean; criado_em?: string; atualizado_em?: string }
        Update: { id?: string; user_id?: string; motorista_id?: string | null; loja_id?: string | null; token?: string; plataforma?: string; ativo?: boolean; criado_em?: string; atualizado_em?: string }
        Relationships: []
      }
      notificacoes_enviadas: {
        Row: { id: string; enviado_por: string | null; publico: string; motorista_id: string | null; loja_id: string | null; titulo: string; mensagem: string; tokens_alvo: number; enviados: number; falhas: number; status: string; erro: string | null; criado_em: string; entrega_id: string | null; origem: string }
        Insert: { id?: string; enviado_por?: string | null; publico: string; motorista_id?: string | null; loja_id?: string | null; titulo: string; mensagem: string; tokens_alvo?: number; enviados?: number; falhas?: number; status?: string; erro?: string | null; criado_em?: string; entrega_id?: string | null; origem?: string }
        Update: { id?: string; enviado_por?: string | null; publico?: string; motorista_id?: string | null; loja_id?: string | null; titulo?: string; mensagem?: string; tokens_alvo?: number; enviados?: number; falhas?: number; status?: string; erro?: string | null; criado_em?: string; entrega_id?: string | null; origem?: string }
        Relationships: []
      }
      notificacoes_entrega_eventos: {
        Row: { id: string; entrega_id: string; motorista_id: string | null; loja_id: string | null; tipo: string; status: string; tentativas: number; erro: string | null; notificacao_id: string | null; criado_em: string; processando_desde: string | null; processado_em: string | null }
        Insert: { id?: string; entrega_id: string; motorista_id?: string | null; loja_id?: string | null; tipo: string; status?: string; tentativas?: number; erro?: string | null; notificacao_id?: string | null; criado_em?: string; processando_desde?: string | null; processado_em?: string | null }
        Update: { id?: string; entrega_id?: string; motorista_id?: string | null; loja_id?: string | null; tipo?: string; status?: string; tentativas?: number; erro?: string | null; notificacao_id?: string | null; criado_em?: string; processando_desde?: string | null; processado_em?: string | null }
        Relationships: []
      }
      km_jornadas: {
        Row: {
          abertura_at: string
          created_at: string
          data: string
          divergencia_km: number | null
          divergencia_pct: number | null
          fechamento_at: string | null
          foto_final_url: string | null
          foto_inicial_url: string | null
          id: string
          km_declarado: number | null
          km_final: number | null
          km_gps_estimado: number | null
          km_inicial: number
          motorista_id: string
          observacao: string | null
          status: string
          updated_at: string
          valor_por_km_aplicado: number | null
          valor_total: number | null
        }
        Insert: {
          abertura_at?: string
          created_at?: string
          data?: string
          divergencia_km?: number | null
          divergencia_pct?: number | null
          fechamento_at?: string | null
          foto_final_url?: string | null
          foto_inicial_url?: string | null
          id?: string
          km_final?: number | null
          km_gps_estimado?: number | null
          km_inicial: number
          motorista_id: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor_por_km_aplicado?: number | null
          valor_total?: number | null
        }
        Update: {
          abertura_at?: string
          created_at?: string
          data?: string
          divergencia_km?: number | null
          divergencia_pct?: number | null
          fechamento_at?: string | null
          foto_final_url?: string | null
          foto_inicial_url?: string | null
          id?: string
          km_final?: number | null
          km_gps_estimado?: number | null
          km_inicial?: number
          motorista_id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor_por_km_aplicado?: number | null
          valor_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "km_jornadas_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["id"]
          },
        ]
      }
      localizacoes: {
        Row: {
          entrega_id: string
          id: string
          lat: number
          lng: number
          registrado_at: string
        }
        Insert: {
          entrega_id: string
          id?: string
          lat: number
          lng: number
          registrado_at?: string
        }
        Update: {
          entrega_id?: string
          id?: string
          lat?: number
          lng?: number
          registrado_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "localizacoes_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas"
            referencedColumns: ["id"]
          },
        ]
      }
      lojas: {
        Row: {
          cidade: string | null
          cnpj: string | null
          created_at: string
          email: string | null
          endereco: string | null
          estado: string | null
          id: string
          nome_fantasia: string
          razao_social: string
          responsavel: string | null
          status: Database["public"]["Enums"]["loja_status"]
          telefone: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          cidade?: string | null
          cnpj?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          nome_fantasia: string
          razao_social: string
          responsavel?: string | null
          status?: Database["public"]["Enums"]["loja_status"]
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          cidade?: string | null
          cnpj?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          nome_fantasia?: string
          razao_social?: string
          responsavel?: string | null
          status?: Database["public"]["Enums"]["loja_status"]
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      motoristas: {
        Row: {
          capacidade_carga: string | null
          cnh: string | null
          cnh_categoria: string | null
          cnh_validade: string | null
          cpf: string | null
          created_at: string
          data_nascimento: string | null
          email: string | null
          id: string
          nome: string
          placa: string | null
          rg: string | null
          status: Database["public"]["Enums"]["motorista_status"]
          telefone: string | null
          tipo_veiculo: string | null
          updated_at: string
          user_id: string | null
          veiculo: string | null
        }
        Insert: {
          capacidade_carga?: string | null
          cnh?: string | null
          cnh_categoria?: string | null
          cnh_validade?: string | null
          cpf?: string | null
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          nome: string
          placa?: string | null
          rg?: string | null
          status?: Database["public"]["Enums"]["motorista_status"]
          telefone?: string | null
          tipo_veiculo?: string | null
          updated_at?: string
          user_id?: string | null
          veiculo?: string | null
        }
        Update: {
          capacidade_carga?: string | null
          cnh?: string | null
          cnh_categoria?: string | null
          cnh_validade?: string | null
          cpf?: string | null
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          nome?: string
          placa?: string | null
          rg?: string | null
          status?: Database["public"]["Enums"]["motorista_status"]
          telefone?: string | null
          tipo_veiculo?: string | null
          updated_at?: string
          user_id?: string | null
          veiculo?: string | null
        }
        Relationships: []
      }
      ocorrencias: {
        Row: {
          created_at: string
          entrega_id: string
          id: string
          motivo: string
          numero: string
          observacoes: string | null
          status: Database["public"]["Enums"]["ocorrencia_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          entrega_id: string
          id?: string
          motivo: string
          numero?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["ocorrencia_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          entrega_id?: string
          id?: string
          motivo?: string
          numero?: string
          observacoes?: string | null
          status?: Database["public"]["Enums"]["ocorrencia_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencias_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ativo: boolean
          created_at: string
          email: string | null
          id: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          loja_id: string | null
          motorista_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          loja_id?: string | null
          motorista_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          loja_id?: string | null
          motorista_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calcular_km_gps_jornada: { Args: { _jornada_id: string }; Returns: number }
      get_valores_km_motoristas: {
        Args: Record<PropertyKey, never>
        Returns: { motorista_id: string; valor_por_km: number | null }[]
      }
      set_valor_km_motorista: {
        Args: { _motorista_id: string; _valor_por_km: number | null }
        Returns: number
      }
      confirmar_protocolo_publico: { Args: { _token: string }; Returns: boolean }
      contestar_protocolo_publico: {
        Args: { _motivo: string; _token: string }
        Returns: boolean
      }
      current_loja_id: { Args: never; Returns: string }
      current_motorista_id: { Args: never; Returns: string }
      gen_protocolo: { Args: never; Returns: string }
      get_entrega_link: { Args: { _entrega_id: string }; Returns: string }
      get_entrega_telefone: { Args: { _entrega_id: string }; Returns: string }
      get_protocolo_publico: { Args: { _token: string }; Returns: Json }
      get_empresa_publica: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      verificar_prova: {
        Args: { _codigo: string; _protocolo: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "loja" | "motorista"
      entrega_status:
        | "pendente"
        | "motorista_atribuido"
        | "em_preparacao"
        | "em_rota"
        | "entregue"
        | "confirmada"
        | "contestada"
        | "cancelada"
      loja_status: "ativa" | "inativa"
      motorista_status: "ativo" | "inativo" | "ferias" | "afastado"
      ocorrencia_status: "aberta" | "em_analise" | "resolvida" | "encerrada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "loja", "motorista"],
      entrega_status: [
        "pendente",
        "motorista_atribuido",
        "em_preparacao",
        "em_rota",
        "entregue",
        "confirmada",
        "contestada",
        "cancelada",
      ],
      loja_status: ["ativa", "inativa"],
      motorista_status: ["ativo", "inativo", "ferias", "afastado"],
      ocorrencia_status: ["aberta", "em_analise", "resolvida", "encerrada"],
    },
  },
} as const
