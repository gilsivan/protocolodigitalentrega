import { createFileRoute } from "@tanstack/react-router";
import { PaginaLegal, SecaoLegal } from "@/components/pagina-legal";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Privacidade e LGPD · PDE" },
      { name: "description", content: "Como o Protocolo Digital de Entrega trata dados pessoais, conforme a LGPD." },
    ],
  }),
  component: Privacidade,
});

function Privacidade() {
  return (
    <PaginaLegal
      titulo="Privacidade e LGPD"
      resumo="Esta página explica, em linguagem simples, quais dados o PDE usa, para quê, quem pode ver e como pedir correção ou exclusão. O PDE é ferramenta interna da empresa responsável pela operação de entregas."
    >
      <SecaoLegal titulo="1. Quem decide sobre os dados">
        <p>A <strong>empresa responsável pela operação</strong> é a controladora dos dados de clientes, lojas e motoristas tratados no PDE. É ela quem decide por que os dados são coletados e como a entrega acontece.</p>
        <p>O PDE é a ferramenta usada para registrar e acompanhar as entregas. Provedores de nuvem, banco de dados, mapas e consulta de nota fiscal tratam dados apenas para o sistema funcionar, seguindo as instruções da operação.</p>
        <p>Pedido sobre dados pessoais deve ir ao administrador do sistema pelo canal interno da empresa. Cliente final pode falar também com a loja onde comprou.</p>
      </SecaoLegal>

      <SecaoLegal titulo="2. Quais dados são usados">
        <p><strong>Conta e cadastro:</strong> nome, e-mail, papel no sistema, nome da loja, nome do motorista e dados do veículo quando cadastrados.</p>
        <p><strong>Entrega:</strong> nome do cliente, endereço, cidade, estado, CEP, telefone cadastrado pela loja, produtos, quantidade, observações, número do pedido, protocolo, loja, motorista, horários e status.</p>
        <p><strong>Prova e rota:</strong> posição GPS durante a rota, pontos de início e de entrega, nome de quem recebeu, assinatura, foto de evidência, ocorrência e contestação.</p>
        <p><strong>Nota fiscal:</strong> chave da NF-e quando a loja informa.</p>
        <p><strong>Registro técnico:</strong> dados de sessão, acesso e funcionamento necessários para segurança, diagnóstico e prevenção de abuso.</p>
      </SecaoLegal>

      <SecaoLegal titulo="3. Para que os dados servem">
        <p>Os dados servem para criar e entregar o pedido, mostrar ao cliente onde o motorista está durante a rota, registrar quem recebeu, resolver contestação, gerar relatório da operação, manter a segurança das contas e cumprir obrigação fiscal quando a nota se aplica.</p>
        <p>Dado de cliente não deve ser usado para propaganda nem para contato fora da entrega sem base legal própria da empresa.</p>
      </SecaoLegal>

      <SecaoLegal titulo="4. Bases legais">
        <p>Conforme o caso, o tratamento se apoia na execução do contrato ou de procedimentos ligados à compra e à entrega, no legítimo interesse de segurança, prova de entrega e prevenção de fraude, no cumprimento de obrigação legal ou fiscal e no exercício regular de direitos em disputa sobre a entrega.</p>
        <p>Quando a lei exigir consentimento para algum uso específico, esse consentimento deve ser pedido de forma separada e clara.</p>
      </SecaoLegal>

      <SecaoLegal titulo="5. Quem pode ver o quê">
        <p>O acesso é por papel. Administrador vê a operação. Loja vê as próprias entregas. Motorista vê só as entregas dele, sem o telefone do cliente e sem o link de acompanhamento.</p>
        <p>O cliente vê só a própria entrega, pelo link com código próprio enviado pela loja ou pelo administrador. Quem tiver esse link consegue abrir a página daquela entrega, por isso ele não deve ser repassado.</p>
        <p>A página pública de verificação de prova mostra resumo limitado e só quando protocolo e código conferem. Ela não mostra telefone nem endereço completo.</p>
      </SecaoLegal>

      <SecaoLegal titulo="6. GPS do motorista">
        <p>A posição do motorista é compartilhada durante a rota, com a tela da entrega aberta, para loja, administrador e cliente daquela entrega acompanharem a chegada. Fora da rota, o PDE não deve acompanhar o motorista.</p>
        <p>Se a tela fechar ou o aplicativo ficar minimizado por muito tempo, a posição pode parar de atualizar. O sistema mostra há quanto tempo a última posição foi enviada.</p>
      </SecaoLegal>

      <SecaoLegal titulo="7. Compartilhamento">
        <p>Dados podem passar por provedores que sustentam o sistema, como hospedagem, banco de dados, autenticação, mapas e consulta de nota fiscal. Também podem ser mostrados a quem participa da entrega, conforme o papel de cada um.</p>
        <p>A empresa pode precisar entregar dados por ordem de autoridade competente ou para defender direito em processo, sempre dentro da lei.</p>
        <p>Dados pessoais não são vendidos.</p>
      </SecaoLegal>

      <SecaoLegal titulo="8. Por quanto tempo ficam guardados">
        <p>Os dados ficam guardados enquanto forem necessários para a operação, para a prova da entrega, para relatório, para obrigação legal ou fiscal e para resolver contestação ou disputa.</p>
        <p>Passado esse período, a empresa deve excluir ou anonimizar os dados que não precisarem mais ficar identificados, respeitando prazos legais aplicáveis.</p>
      </SecaoLegal>

      <SecaoLegal titulo="9. Direitos de quem é dono do dado">
        <p>Pela LGPD, a pessoa pode pedir confirmação de tratamento, acesso, correção de dado incompleto ou errado, anonimização, bloqueio ou exclusão quando cabível, informação sobre compartilhamento, portabilidade quando aplicável e revisão de decisão automatizada que afete seus interesses.</p>
        <p>Também pode se opor a tratamento feito sem base legal e reclamar à Autoridade Nacional de Proteção de Dados, a ANPD.</p>
        <p>Para exercer direito, procure o administrador do sistema pelo canal interno da empresa ou fale com a loja da compra. Pode ser pedido dado para confirmar identidade, para não entregar informação à pessoa errada.</p>
      </SecaoLegal>

      <SecaoLegal titulo="10. Segurança">
        <p>O PDE usa conta individual, acesso por papel, regras de banco de dados por usuário, link de cliente com código próprio e fechamento do telefone do cliente para o motorista.</p>
        <p>Nenhum sistema é perfeito. Senha forte, aparelho bloqueado e cuidado com link de entrega fazem parte da segurança. Suspeita de acesso indevido deve ser avisada ao administrador na hora.</p>
      </SecaoLegal>

      <SecaoLegal titulo="11. Cookies e sessão">
        <p>O PDE usa armazenamento e cookies essenciais para manter login, lembrar preferências da tela e fazer o aplicativo instalável funcionar. Não é página de propaganda e não usa cookie de anúncio nesta fase.</p>
        <p>Bloquear o essencial pode impedir o login e o uso do sistema.</p>
      </SecaoLegal>

      <SecaoLegal titulo="12. Crianças e adolescentes">
        <p>O PDE é sistema de trabalho para adultos da operação e página de acompanhamento para quem comprou. Não é feito para coletar dado de criança ou adolescente como usuário do sistema.</p>
      </SecaoLegal>

      <SecaoLegal titulo="13. Mudanças nesta página">
        <p>Esta página pode mudar quando a operação, o sistema ou a lei mudarem. A versão vigente fica aqui, com data de vigência no topo. Mudança relevante deve ser avisada pelos canais internos da empresa e, quando afetar cliente final, pela loja.</p>
      </SecaoLegal>
    </PaginaLegal>
  );
}
