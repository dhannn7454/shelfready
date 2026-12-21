import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55 active:scale-[0.985] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-brand-red text-white shadow-sm shadow-brand-red/25 hover:bg-brand-deep",
        secondary: "bg-neutral-100 text-brand-ink hover:bg-neutral-200",
        outline: "border border-neutral-200 bg-white text-brand-ink shadow-sm hover:border-neutral-300 hover:bg-neutral-50",
        ghost: "text-neutral-600 hover:bg-neutral-100 hover:text-brand-ink",
        destructive: "bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700",
        success: "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700",
        warning: "bg-amber-500 text-white shadow-sm shadow-amber-500/20 hover:bg-amber-600",
        dark: "bg-brand-ink text-white hover:bg-neutral-800",
        white: "bg-white text-brand-red shadow-lg shadow-black/10 hover:bg-red-50",
        "white-outline": "border border-white/35 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20",
        link: "h-auto p-0 text-brand-red underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-xl px-6 text-[15px]",
        icon: "h-10 w-10",
        iconSm: "h-8 w-8 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
