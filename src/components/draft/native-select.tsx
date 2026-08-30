import { cn } from "@/lib/utils";

/** <select> nativo no visual do painel — mais rápido e previsível que o Select do shadcn em forms densos. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-8 w-full border border-line-strong bg-bg px-2 text-sm text-text outline-none focus-visible:border-brand disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
