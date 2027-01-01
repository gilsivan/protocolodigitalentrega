import { useInstalarApp, useOnline } from "@/lib/pwa";

export function InstalarApp() {
  const { instalado, ehIos, podeInstalar, instalar } = useInstalarApp();
  const online = useOnline();
  return (
    <section className="painel hidden p-3 sm:p-5 md:block" aria-label="App do motorista">
      <h2 className="font-serif text-lg font-medium leading-tight sm:text-2xl">App do motorista</h2>
      {!online && (
        <p className="mt-1.5 border-l-2 sm:mt-2 border-warning bg-warning/10 px-3 py-2 text-sm" role="status">
          Sem conexão agora. As entregas e o GPS voltam a atualizar quando a internet voltar.
        </p>
      )}
      {instalado ? (
        <p className="mt-1 text-sm text-muted-foreground">O PDE já está instalado neste aparelho. Durante a rota, mantenha o app aberto para o GPS continuar enviando.</p>
      ) : podeInstalar ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Instale o PDE na tela inicial para abrir como app, sem procurar o endereço no navegador.</p>
          <button type="button" onClick={() => void instalar()} className="mt-2 flex h-11 items-center rounded-md bg-primary px-4 sm:mt-3 sm:h-12 sm:px-5 font-semibold text-primary-foreground hover:bg-primary-hover">
            Instalar o app
          </button>
        </>
      ) : ehIos ? (
        <p className="mt-1 text-sm text-muted-foreground">No iPhone, toque em Compartilhar no Safari e depois em Adicionar à Tela de Início. O PDE passa a abrir como app.</p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">No menu do navegador, toque em Instalar aplicativo ou Adicionar à tela inicial. O PDE passa a abrir como app.</p>
      )}
      <p className="mt-2 hidden text-xs text-muted-foreground sm:block">Limite honesto: navegador e app instalável não garantem GPS com a tela fechada. Em rota, a tela fica acesa quando o aparelho permite.</p>
    </section>
  );
}
