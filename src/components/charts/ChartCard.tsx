import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function ChartCard({
  title,
  description,
  action,
  loading,
  empty,
  emptyMessage = 'No data recorded for this period yet.',
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  loading?: boolean
  empty?: boolean
  emptyMessage?: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-60 w-full rounded-xl" />
        ) : empty ? (
          <div className="h-60 flex items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground px-4 text-center">
            {emptyMessage}
          </div>
        ) : (
          <div className="h-64 w-full">{children}</div>
        )}
      </CardContent>
    </Card>
  )
}
