import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function MessageTextarea({ className, ...props }: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      className={cn("max-h-[min(10rem,50dvh-7rem)] min-h-[60px] resize-none", className)}
      {...props}
    />
  );
}
