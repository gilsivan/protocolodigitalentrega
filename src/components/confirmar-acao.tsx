import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function ConfirmarAcao({
  titulo,
  descricao,
  rotuloConfirmar,
  rotuloCancelar = "Voltar sem alterar",
  pendente = false,
  onConfirmar,
  children,
  aberto,
  onAbertoChange,
}: {
  titulo: string;
  descricao: ReactNode;
  rotuloConfirmar: string;
  rotuloCancelar?: string;
  pendente?: boolean;
  onConfirmar: () => void;
  children?: ReactNode;
  aberto?: boolean;
  onAbertoChange?: (aberto: boolean) => void;
}) {
  return (
    <AlertDialog open={aberto} onOpenChange={onAbertoChange}>
      {children && <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>}
      <AlertDialogContent className="max-w-md rounded-[18px] border-border bg-card p-5 shadow-lg sm:p-6">
        <AlertDialogHeader>
          <p className="micro-label text-destructive">Confirme antes de continuar</p>
          <AlertDialogTitle className="font-serif text-2xl font-medium leading-tight">
            {titulo}
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">
            {descricao}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel
            disabled={pendente}
            className="min-h-11 rounded-[10px] border-input bg-card px-4 font-semibold hover:bg-muted/60"
          >
            {rotuloCancelar}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={pendente}
            onClick={onConfirmar}
            className="min-h-11 rounded-[10px] bg-destructive px-4 font-semibold text-destructive-foreground hover:bg-destructive/90"
          >
            {pendente ? "Aplicando..." : rotuloConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
