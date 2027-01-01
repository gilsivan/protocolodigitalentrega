# PDE Motorista Android (Capacitor remoto)

O app abre `https://pde.nuvilla.com.br/app` dentro do Capacitor. Deploy web na `main` atualiza telas e regras sem novo APK.

## Firebase gratuito (obrigatório só para push)
1. Crie um projeto no Firebase Console e adicione app Android com pacote `br.com.nuvilla.pde.motorista`.
2. Baixe `google-services.json` e coloque em `android/app/google-services.json`. Não invente nem reutilize arquivo de outro app. Esse arquivo identifica o app; pode ir no projeto, mas confira a política do repositório antes de commitar.
3. No Firebase, crie uma conta de serviço com permissão Firebase Cloud Messaging e baixe o JSON privado.
4. Guarde o JSON privado somente como secret da Edge Function:
   `supabase secrets set FIREBASE_SERVICE_ACCOUNT_JSON='<conteúdo do JSON>'`
5. Publique a função: `supabase functions deploy enviar-notificacao`
6. Aplique a migration `20270101150000_android_notificacoes_offline.sql` antes do front.
Sem `google-services.json`, o APK abre e trabalha, mas push não registra. Sem secret no servidor, o admin recebe erro honesto e nada é marcado como enviado.

## Gerar APK de teste pelo GitHub Actions

O workflow `.github/workflows/android-apk.yml` gera o APK debug sem chave de assinatura de produção. Ele roda manualmente ou em push na `main` que altere `android/**`, `capacitor-web/**`, `capacitor.config.ts`, `package.json`, `bun.lock` ou o próprio workflow.

### 1. Cadastrar o secret do Firebase

1. No Firebase Console, abra o projeto **PDE Nuvilla** e baixe o `google-services.json` do app Android `br.com.nuvilla.pde.motorista`.
2. No GitHub, abra o repositório `gilsivan/protocolodigitalentrega`.
3. Vá em **Settings > Secrets and variables > Actions**.
4. Clique em **New repository secret**.
5. Em **Name**, informe exatamente `GOOGLE_SERVICES_JSON`.
6. Em **Secret**, cole o conteúdo bruto completo do arquivo `google-services.json`, começando com `{` e terminando com `}`. Não use Base64, não coloque aspas em volta e não cole o caminho do arquivo.
7. Clique em **Add secret**.

Sem esse secret, o workflow para com erro explícito antes de compilar. O arquivo é injetado somente durante a execução em `android/app/google-services.json` e não é commitado.

### 2. Executar e baixar o APK

1. No GitHub, abra **Actions > PDE Android APK**.
2. Clique em **Run workflow**, selecione a branch `main` e confirme em **Run workflow**.
3. Aguarde o job **Gerar APK debug** ficar verde.
4. Abra a execução concluída e, em **Artifacts**, baixe `PDE-Motorista-debug-apk`.
5. Descompacte o ZIP baixado. Dentro dele estará `app-debug.apk`. O artefato fica disponível por 14 dias.

Quando a execução é da branch `main`, o workflow também atualiza a release `apk-latest` com o asset `PDE-Motorista.apk` e o checksum `PDE-Motorista.apk.sha256`. O link estável para enviar ao motorista é `https://nuvilla.com.br/baixar-apk`, que redireciona para esse asset. A primeira execução da `main` depois desta mudança cria a release; antes disso, o link ainda não tem APK para entregar.

### 3. Instalar no Android

1. Copie `app-debug.apk` para o celular Android.
2. Toque no arquivo e permita a instalação por essa fonte quando o Android pedir.
3. Abra **PDE Motorista**, entre com a conta do motorista e permita ou negue notificações. Negar não pode bloquear a rota.

APK debug é só para teste direto. Play Store exige AAB assinado com chave própria guardada fora do Git.

### Alternativa local

Pré-requisitos: JDK 21, Android Studio/SDK e variáveis `ANDROID_HOME`/`JAVA_HOME`. Coloque o `google-services.json` real em `android/app/google-services.json` e rode:

```bash
bun install
bun run build
./node_modules/.bin/cap sync android
cd android
./gradlew assembleDebug
```

APK local: `android/app/build/outputs/apk/debug/app-debug.apk`

Instalar com cabo/USB depuração: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`

## O que atualiza sem novo APK
Telas, textos, regras web, fila offline em JavaScript, painel admin e correções publicadas em `pde.nuvilla.com.br`.

## O que exige novo APK
Permissões, ícone, splash, nome/pacote, `google-services.json`, plugins nativos, versão do Capacitor/Android e qualquer código em `android/`.

## Checklist em Android real
1. Instalar, abrir, entrar como motorista e aceitar/negar notificações. Negar não pode bloquear rota.
2. Abrir Jornada de KM, preencher inicial e foto do painel. Fechar o app e reabrir: rascunho continua.
3. Modo avião: salvar assinatura, foto, ocorrência e fechar KM. Deve aparecer fila aguardando sincronização, sem dizer que enviou.
4. Desligar modo avião: fila sincroniza sozinha, some da tela e registros aparecem uma única vez.
5. Iniciar rota sem GPS ou com GPS negado: rota inicia sem travar. Com GPS, posição atualiza com tela aberta.
6. Bloquear a tela em rota e conferir depois: modo remoto/Capacitor padrão não garante GPS contínuo em segundo plano. A última posição fica com horário visível, sem zero falso.
7. Admin em Sistema > Notificações: enviar para um motorista e depois para todos. Conferir recebimento, histórico e falhas.
8. Testar câmera do painel/evidência e vibração de confirmação/erro.

## Limite honesto
Este pacote usa Capacitor remoto padrão, sem plugin de background geolocation/foreground service. Portanto não promete rastreio contínuo com tela fechada. Para isso, próximo passo é plugin nativo de localização em segundo plano com notificação persistente e revisão das políticas da Play Store.
