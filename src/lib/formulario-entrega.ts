export function apenasDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function mascaraTelefone(valor: string): string {
  const d = apenasDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function mascaraDocumento(valor: string): string {
  const d = apenasDigitos(valor).slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function mascaraCep(valor: string): string {
  const d = apenasDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function mascaraMoeda(valor: string): string {
  const d = apenasDigitos(valor).slice(0, 12);
  if (!d) return "";
  const numero = Number(d) / 100;
  return numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export interface FormularioEntregaValidavel {
  numero_pedido: string;
  cliente_nome: string;
  cliente_documento: string;
  cliente_telefone: string;
  cliente_email: string;
  endereco: string;
  cep: string;
  estado: string;
  quantidade: string;
  valor: string;
  data_prevista: string;
}

export type ErrosFormularioEntrega = Partial<Record<keyof FormularioEntregaValidavel, string>>;

export function validarFormularioEntrega(
  form: FormularioEntregaValidavel,
  hoje = new Date(),
): ErrosFormularioEntrega {
  const erros: ErrosFormularioEntrega = {};
  if (form.cliente_nome.trim().length < 2) erros.cliente_nome = "Informe o nome do cliente.";
  if (!form.endereco.trim()) erros.endereco = "Informe o logradouro de entrega.";

  const telefone = apenasDigitos(form.cliente_telefone);
  if (telefone && ![10, 11].includes(telefone.length)) {
    erros.cliente_telefone = "Telefone deve ter DDD e 8 ou 9 dígitos.";
  }

  const documento = apenasDigitos(form.cliente_documento);
  if (documento && ![11, 14].includes(documento.length)) {
    erros.cliente_documento = "Documento deve ser CPF com 11 dígitos ou CNPJ com 14.";
  }

  if (form.cliente_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.cliente_email.trim())) {
    erros.cliente_email = "Confira o e-mail informado.";
  }

  const cep = apenasDigitos(form.cep);
  if (cep && cep.length !== 8) erros.cep = "CEP deve ter 8 dígitos.";
  if (form.estado.trim() && !/^[A-Za-z]{2}$/.test(form.estado.trim())) {
    erros.estado = "UF deve ter duas letras.";
  }

  if (form.numero_pedido.trim() && !/^\d+$/.test(apenasDigitos(form.numero_pedido))) {
    erros.numero_pedido = "Pedido deve conter só números ou ficar vazio.";
  } else if (form.numero_pedido.trim() && apenasDigitos(form.numero_pedido).length !== form.numero_pedido.trim().length) {
    erros.numero_pedido = "Pedido deve conter só números ou ficar vazio.";
  }

  if (form.quantidade.trim()) {
    const quantidade = Number(form.quantidade);
    if (!Number.isInteger(quantidade) || quantidade <= 0) {
      erros.quantidade = "Quantidade deve ser um número inteiro maior que zero.";
    }
  }

  if (form.data_prevista) {
    const [ano, mes, dia] = form.data_prevista.split("-").map(Number);
    const prevista = new Date(ano, mes - 1, dia);
    const inicioHoje = new Date(hoje);
    inicioHoje.setHours(0, 0, 0, 0);
    if (!Number.isFinite(prevista.getTime()) || prevista < inicioHoje) {
      erros.data_prevista = "Data prevista não pode estar no passado.";
    }
  }

  return erros;
}
