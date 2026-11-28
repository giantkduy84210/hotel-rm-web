import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-pulse rounded-md bg-surface-alt ring-1 ring-inset ring-hairline/60",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
