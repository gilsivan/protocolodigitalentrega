import { createFileRoute } from "@tanstack/react-router";
import { PaginaLegal, SecaoLegal } from "@/components/pagina-legal";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de uso · PDE" },
      { name: "description", content: "Regras de uso interno do Protocolo Digital de Entrega." },
    ],
  }),
  component: Termos,
});

function Termos() {
  return (
    <PaginaLegal
      titulo="Termos de uso"
      resumo="O PDE é um sistema interno de gestão e confirmação de entregas, operado pela empresa responsável pela operação. Não é um serviço aberto ao público e não há cobrança pelo uso nesta fase."
    >
      <SecaoLegal titulo="1. Para que serve">
        <p>O PDE organiza entregas da operação: cadastro de lojas e motoristas, criação de entregas, acompanhamento de rota, registro de assinatura, foto, ocorrência e confirmação de recebimento pelo cliente.</p>
        <p>Estes termos valem para administradores, lojas, motoristas e para quem recebe o link de acompanhamento de uma entrega.</p>
      </SecaoLegal>

      <SecaoLegal titulo="2. Acesso autorizado">
        <p>As contas são criadas pelo administrador do sistema. Cada pessoa usa a própria conta, com e-mail e senha pessoais. Não compartilhe sua senha, não use a conta de outra pessoa e avise o administrador se suspeitar que alguém entrou na sua conta.</p>
        <p>O acesso pode ser bloqueado ou encerrado quando a pessoa deixa a operação, muda de função ou usa o sistema fora destas regras.</p>
      </SecaoLegal>

      <SecaoLegal titulo="3. Responsabilidades de cada papel">
        <p><strong>Administrador:</strong> cria e mantém contas, confere cadastros, acompanha a operação e responde pelo uso interno do sistema.</p>
        <p><strong>Loja:</strong> cadastra entregas com dados corretos, confere endereço e telefone do cliente e é quem envia o link de acompanhamento ao cliente. O administrador também pode enviar esse link.</p>
        <p><strong>Motorista:</strong> confere as entregas da rota, inicia a rota ao sair, mantém a tela da entrega aberta durante o trajeto para o GPS funcionar, registra chegada, assinatura, foto e ocorrência com verdade. O motorista não recebe o telefone do cliente e não envia o link de acompanhamento.</p>
        <p><strong>Cliente:</strong> acompanha a própria entrega pelo link recebido, confirma o recebimento ou registra contestação com motivo verdadeiro.</p>
      </SecaoLegal>

      <SecaoLegal titulo="4. Uso proibido">
        <p>É proibido usar o PDE para fim diferente da operação de entregas, tentar acessar conta ou dado de outra pessoa, alterar registro para esconder erro, coletar dados de clientes para uso pessoal ou comercial, compartilhar link de entrega com quem não é o cliente e tentar derrubar ou burlar a segurança do sistema.</p>
      </SecaoLegal>

      <SecaoLegal titulo="5. Prova de entrega">
        <p>Assinatura, foto, GPS, horários e ocorrência formam o registro da entrega. O código de verificação do comprovante serve para conferir se os dados impressos combinam com o registro guardado no PDE.</p>
        <p>Esse código é uma conferência de integridade do registro. Ele não é assinatura digital certificada ICP-Brasil e não substitui documento fiscal nem prova exigida por lei em caso específico.</p>
      </SecaoLegal>

      <SecaoLegal titulo="6. Nota fiscal">
        <p>Quando a chave da NF-e é informada, o PDE guarda a chave e oferece caminho para consulta em serviço de terceiro ou no portal oficial. A consulta, o conteúdo da nota e a disponibilidade desses serviços são responsabilidade dos respectivos provedores e órgãos.</p>
        <p>Confira a chave antes de salvar. Chave errada leva à nota errada.</p>
      </SecaoLegal>

      <SecaoLegal titulo="7. Disponibilidade">
        <p>O sistema depende de internet, celular, GPS e provedores de nuvem e mapas. Pode haver pausa para manutenção, falha de rede ou posição imprecisa. Nesses casos, a operação deve seguir o procedimento interno da empresa e registrar a ocorrência assim que possível.</p>
        <p>GPS em navegador funciona com a tela da entrega aberta. Fechar a tela ou minimizar o aplicativo por muito tempo pode congelar a posição na última registrada.</p>
      </SecaoLegal>

      <SecaoLegal titulo="8. Dados pessoais">
        <p>O tratamento de dados pessoais segue a página de Privacidade e LGPD do PDE. Ao usar o sistema, você se compromete a tratar dados de clientes, lojas e motoristas só para a entrega e para a operação.</p>
      </SecaoLegal>

      <SecaoLegal titulo="9. Limites de responsabilidade">
        <p>O PDE é uma ferramenta de registro e acompanhamento. Ele não garante que endereço, telefone, produto ou chave fiscal cadastrados estejam corretos, nem substitui a conferência da loja e do motorista.</p>
        <p>Dentro do permitido pela lei brasileira, a empresa responsável pela operação não responde por dano causado por dado cadastrado errado, uso fora destes termos, falha de aparelho ou de rede de terceiros.</p>
      </SecaoLegal>

      <SecaoLegal titulo="10. Mudanças e contato">
        <p>Estes termos podem mudar para acompanhar a operação e a lei. A versão vigente fica nesta página, com a data de vigência no topo. Mudança relevante deve ser avisada pelos canais internos da empresa.</p>
        <p>Dúvida, erro ou pedido sobre acesso: procure o administrador do sistema pelo canal interno da empresa.</p>
        <p>Vale a lei brasileira.</p>
      </SecaoLegal>
    </PaginaLegal>
  );
}
