import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          "flex min-h-[96px] w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-brand-ink shadow-sm transition-all duration-200 placeholder:text-neutral-400 focus-visible:border-brand-red focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-red/10 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-rose-400",
          className
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
