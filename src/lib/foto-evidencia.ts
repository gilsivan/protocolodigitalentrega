export function dimensoesComprimidas(
  largura: number,
  altura: number,
  maximo = 1600,
): { largura: number; altura: number } {
  if (largura <= 0 || altura <= 0) return { largura: 0, altura: 0 };
  const escala = Math.min(1, maximo / Math.max(largura, altura));
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

export function dimensoesCanvasAssinatura(
  larguraCss: number,
  alturaCss: number,
  devicePixelRatio: number,
): { largura: number; altura: number; escala: number } {
  const escala = Math.min(3, Math.max(1, devicePixelRatio || 1));
  return {
    largura: Math.max(1, Math.round(larguraCss * escala)),
    altura: Math.max(1, Math.round(alturaCss * escala)),
    escala,
  };
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export interface FotoPreparada {
  dataUrl: string;
  bytes: number;
  largura: number;
  altura: number;
}

export async function prepararFotoEvidencia(arquivo: File): Promise<FotoPreparada> {
  if (!arquivo.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem.");
  }

  const bitmap = await createImageBitmap(arquivo);
  try {
    const dimensoes = dimensoesComprimidas(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = dimensoes.largura;
    canvas.height = dimensoes.altura;
    const contexto = canvas.getContext("2d");
    if (!contexto) throw new Error("Não foi possível preparar a foto neste aparelho.");
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob) throw new Error("Não foi possível comprimir a foto neste aparelho.");

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(String(leitor.result));
      leitor.onerror = () => reject(new Error("Não foi possível ler a foto preparada."));
      leitor.readAsDataURL(blob);
    });

    return {
      dataUrl,
      bytes: blob.size,
      largura: dimensoes.largura,
      altura: dimensoes.altura,
    };
  } finally {
    bitmap.close();
  }
}
