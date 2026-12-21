import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          "flex h-11 w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm text-brand-ink shadow-sm transition-all duration-200 placeholder:text-neutral-400 focus-visible:border-brand-red focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-red/10 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:opacity-60 aria-[invalid=true]:border-rose-400 aria-[invalid=true]:ring-rose-100",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
