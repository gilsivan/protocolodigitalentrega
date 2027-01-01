# Enviar notificação

Push manual do admin e push automático de entrega:

- nova entrega ou troca de motorista: avisa o motorista
  ("Nova entrega. Loja {nome} · Pedido X para cliente");
- entrega concluída pelo motorista: avisa os usuários da loja dona
  e os administradores ("Entrega concluída. Loja {nome} · Pedido X
  entregue para cliente"), uma única vez por entrega.

## Deploy

1. Aplicar as migrations, nesta ordem:
   `20270101170000_push_automatico_entrega.sql` (outbox + trigger) e
   `20270101180000_push_conclusao_loja.sql` (conclusão para a loja,
   `device_tokens.loja_id`, público `loja` na auditoria).
2. Publicar a função: `supabase functions deploy enviar-notificacao`
   (o `verify_jwt = false` do `config.toml` é necessário para o pg_net;
   a função valida admin, loja dona, motorista da entrega ou segredo
   interno por conta própria).
3. Secrets já existentes: `FIREBASE_SERVICE_ACCOUNT_JSON`
   (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são automáticos).
4. Publicar a web.

Com só isso o automático já funciona: o frontend dispara o
processamento ao criar/atribuir, ao concluir e ao abrir o portal
(cada papel só processa os eventos das suas entregas).

## Quem recebe e onde o aparelho é registrado

- App Android: qualquer papel logado registra o token em
  `device_tokens` com o vínculo do papel (motorista, loja ou admin).
  Loja/admin no mesmo APK recebem a conclusão.
- Navegador: push web FCM opcional. Criar um app Web no mesmo
  projeto Firebase, gerar o par de chaves VAPID em Cloud Messaging >
  Web Push certificates e definir no build (Cloudflare) as variáveis
  `VITE_FIREBASE_*` do `.env.example`. A loja/admin ativa pelo botão
  "Ativar avisos" no menu; sem configuração nada é pedido.
- Sem aparelho cadastrado o evento termina `sem_tokens`, sem fingir
  envio. A auditoria fica em `notificacoes_enviadas`
  (`publico = 'loja'`, `origem = 'automatica'`).

## Imediato mesmo com navegador fechado (opcional, recomendado)

1. Criar um segredo longo aleatório e salvar como secret da função:
   `PDE_PUSH_INTERNAL_SECRET`.
2. No SQL Editor, guardar no Vault o mesmo valor e a URL do projeto:

```sql
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<mesmo valor>', 'pde_push_internal_secret');
```

A partir daí o trigger chama a função via pg_net na hora da
criação/troca de motorista/conclusão. O outbox impede push duplicado
se o frontend também disparar.

Nunca coloque a conta de serviço no APK, no Git ou no navegador.
