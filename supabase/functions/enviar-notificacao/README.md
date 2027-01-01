# Enviar notificação

Push manual do admin e push automático de nova entrega.

## Deploy

1. Aplicar a migration `20270101170000_push_automatico_entrega.sql`
   (outbox + trigger em `entregas`).
2. Publicar a função: `supabase functions deploy enviar-notificacao`
   (o `verify_jwt = false` do `config.toml` é necessário para o pg_net;
   a função valida admin, loja dona ou segredo interno por conta própria).
3. Secrets já existentes: `FIREBASE_SERVICE_ACCOUNT_JSON`
   (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são automáticos).

Com só isso o automático já funciona: o frontend da loja/admin dispara
o processamento ao criar/atribuir e ao abrir o portal.

## Imediato mesmo com navegador fechado (opcional, recomendado)

1. Criar um segredo longo aleatório e salvar como secret da função:
   `PDE_PUSH_INTERNAL_SECRET`.
2. No SQL Editor, guardar no Vault o mesmo valor e a URL do projeto:

```sql
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<mesmo valor>', 'pde_push_internal_secret');
```

A partir daí o trigger chama a função via pg_net na hora da
criação/troca de motorista. O outbox impede push duplicado se o
frontend também disparar.

Nunca coloque a conta de serviço no APK, no Git ou no navegador.
