"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ConfirmVariant = "default" | "destructive" | "success" | "warning";

const VARIANT_STYLE: Record<ConfirmVariant, { icon: typeof AlertTriangle; box: string; button: "default" | "destructive" | "success" | "warning" }> = {
  default: { icon: CheckCircle2, box: "bg-brand-red/10 text-brand-red", button: "default" },
  success: { icon: CheckCircle2, box: "bg-emerald-50 text-emerald-600", button: "success" },
  warning: { icon: AlertTriangle, box: "bg-amber-50 text-amber-600", button: "warning" },
  destructive: { icon: ShieldAlert, box: "bg-rose-50 text-rose-600", button: "destructive" },
};

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  /** Boleh mengembalikan promise; dialog menutup otomatis bila sukses. */
  onConfirm: () => void | Promise<void>;
}

/** Modal konfirmasi seragam untuk aksi perubahan status / data penting. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  variant = "default",
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const style = VARIANT_STYLE[variant];
  const Icon = style.icon;

  async function handleConfirm() {
    if (pending) return;
    setPending(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Aksi gagal dijalankan.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <div className="flex items-start gap-3.5">
            <span className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", style.box)}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle>{title}</DialogTitle>
              {description ? <DialogDescription className="mt-1.5">{description}</DialogDescription> : null}
            </div>
          </div>
        </DialogHeader>
        {children ? <div className="mt-1">{children}</div> : null}
        <DialogFooter className="mt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={style.button} onClick={() => void handleConfirm()} disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {pending ? "Memproses…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
