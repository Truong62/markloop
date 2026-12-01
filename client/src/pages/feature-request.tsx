import { PageTitle } from '@/components/page-title'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { UserAvatar } from '@/components/user-avatar'
import { useAuth } from '@/contexts/auth-context'
import { queryKeys } from '@/lib/query-keys'
import { apiErrorMessage, cn, timeAgo } from '@/lib/utils'
import {
  featureRequestService,
  type Comment,
  type FeatureRequestDetail,
  type FeatureRequestItem,
  type FeatureRequestStatus,
} from '@/services/featureRequestService'
import { uploadService, type UploadResult } from '@/services/uploadService'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronUp,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

// Split text on http(s) URLs and turn URLs into links — no dangerouslySetInnerHTML.
const URL_RE = /(https?:\/\/[^\s]+)/

function linkify(text: string) {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-primary font-medium break-all underline underline-offset-2">
        {part}
      </a>
    ) : (
      part
    ),
  )
}

const STATUS_STYLES: Record<FeatureRequestStatus, string> = {
  OPEN: 'bg-muted text-muted-foreground',
  PLANNED: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  IN_PROGRESS: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  DONE: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  DECLINED: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
}

function StatusPill({ status }: { status: FeatureRequestStatus }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
        STATUS_STYLES[status],
      )}>
      {t(`featureRequest.status.${status}`)}
    </span>
  )
}

// Optimistic vote toggle shared by the list card and the detail dialog.
function useVoteMutation() {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  const patch = (
    id: string,
    next: Pick<FeatureRequestItem, 'hasVoted' | 'voteCount'>,
  ) => {
    queryClient.setQueryData<FeatureRequestItem[]>(
      queryKeys.featureRequests(),
      (old) => old?.map((it) => (it.id === id ? { ...it, ...next } : it)),
    )
    queryClient.setQueryData<FeatureRequestDetail>(
      queryKeys.featureRequest(id),
      (old) => (old ? { ...old, ...next } : old),
    )
  }

  return useMutation({
    mutationFn: (item: FeatureRequestItem) =>
      featureRequestService.vote(item.id),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.featureRequests() })
      await queryClient.cancelQueries({
        queryKey: queryKeys.featureRequest(item.id),
      })
      const prevList = queryClient.getQueryData<FeatureRequestItem[]>(
        queryKeys.featureRequests(),
      )
      const prevDetail = queryClient.getQueryData<FeatureRequestDetail>(
        queryKeys.featureRequest(item.id),
      )
      patch(item.id, {
        hasVoted: !item.hasVoted,
        voteCount: item.voteCount + (item.hasVoted ? -1 : 1),
      })
      return { prevList, prevDetail }
    },
    onError: (err, item, ctx) => {
      if (ctx?.prevList)
        queryClient.setQueryData(queryKeys.featureRequests(), ctx.prevList)
      if (ctx?.prevDetail)
        queryClient.setQueryData(
          queryKeys.featureRequest(item.id),
          ctx.prevDetail,
        )
      toast.error(apiErrorMessage(err, t('featureRequest.toast.voteFail')))
    },
    onSuccess: (res, item) => {
      patch(item.id, { hasVoted: res.voted, voteCount: res.voteCount })
    },
  })
}

// Signature element: a tactile up-vote that fills with the brand indigo (and glows) once backed.
function VoteButton({
  item,
  size = 'md',
}: {
  item: FeatureRequestItem
  size?: 'md' | 'lg'
}) {
  const { t } = useTranslation()
  const vote = useVoteMutation()
  const lg = size === 'lg'
  return (
    <button
      type="button"
      aria-pressed={item.hasVoted}
      aria-label={t('featureRequest.vote')}
      disabled={vote.isPending}
      onClick={(e) => {
        e.stopPropagation()
        vote.mutate(item)
      }}
      className={cn(
        'group/vote flex shrink-0 select-none flex-col items-center justify-center rounded-2xl border font-bold tabular-nums transition',
        'focus-visible:ring-ring focus-visible:ring-[3px] focus-visible:outline-none',
        'active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100',
        lg ? 'w-16 gap-1 py-3' : 'w-14 gap-0.5 py-2.5',
        item.hasVoted
          ? 'border-primary bg-primary text-primary-foreground shadow-md shadow-primary/25'
          : 'border-border bg-card text-muted-foreground hover:border-primary/60 hover:text-primary hover:bg-accent',
        vote.isPending && 'opacity-60',
      )}>
      <ChevronUp
        className={cn(
          'transition-transform group-hover/vote:-translate-y-0.5 motion-reduce:transform-none',
          lg ? 'size-6' : 'size-5',
        )}
        strokeWidth={2.5}
      />
      <span className={lg ? 'text-lg' : 'text-sm'}>{item.voteCount}</span>
    </button>
  )
}

function RequestMeta({ item }: { item: FeatureRequestItem }) {
  return (
    <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
      <span className="flex items-center gap-1.5">
        <UserAvatar
          name={item.author.name}
          src={item.author.avatar}
          className="size-5"
        />
        <span className="text-foreground/70 truncate font-medium">
          {item.author.name}
        </span>
      </span>
      <span className="text-border">·</span>
      <span>{timeAgo(item.createdAt)}</span>
      <span className="text-border">·</span>
      <span className="flex items-center gap-1">
        <MessageSquare className="size-3.5" />
        {item.commentCount}
      </span>
    </div>
  )
}

function RequestCard({
  item,
  onOpen,
}: {
  item: FeatureRequestItem
  onOpen: () => void
}) {
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
      className="group hover:border-primary/30 hover:shadow-primary/5 focus-visible:ring-ring/40 bg-card flex cursor-pointer gap-4 rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-5">
      <VoteButton item={item} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-heading group-hover:text-primary truncate text-[15px] font-semibold tracking-tight transition-colors">
            {item.title}
          </h3>
          <StatusPill status={item.status} />
        </div>
        <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
          {item.description}
        </p>
        <RequestMeta item={item} />
      </div>
    </article>
  )
}

function CreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<UploadResult[]>([])
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const reset = () => {
    setTitle('')
    setDescription('')
    setImages([])
  }

  const pickImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    setUploading(true)
    try {
      const uploaded = await Promise.all(
        files.map((f) => uploadService.uploadFile(f, 'feedback')),
      )
      setImages((prev) => [...prev, ...uploaded])
    } catch (err) {
      toast.error(
        apiErrorMessage(
          err,
          err instanceof Error
            ? err.message
            : t('featureRequest.toast.imageFail'),
        ),
      )
    } finally {
      setUploading(false)
    }
  }

  const canSubmit =
    title.trim().length > 0 &&
    description.trim().length > 0 &&
    !submitting &&
    !uploading

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await featureRequestService.create({
        title: title.trim(),
        description: description.trim(),
        images: images.map((i) => i.key),
      })
      await queryClient.invalidateQueries({
        queryKey: queryKeys.featureRequests(),
      })
      toast.success(t('featureRequest.toast.created'))
      onOpenChange(false)
    } catch (err) {
      toast.error(apiErrorMessage(err, t('featureRequest.toast.createFail')))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('featureRequest.newRequest')}</DialogTitle>
          <DialogDescription>{t('featureRequest.subtitle')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('featureRequest.form.titlePlaceholder')}
            aria-label={t('featureRequest.form.title')}
            autoFocus
            className="font-heading h-11 !text-base font-semibold"
          />
          <div>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void submit()
                }
              }}
              placeholder={t('featureRequest.form.descriptionPlaceholder')}
              aria-label={t('featureRequest.form.description')}
              className="min-h-28 resize-none"
            />
            <p className="text-muted-foreground mt-1.5 text-xs">
              {t('featureRequest.form.descriptionHint')}
            </p>
          </div>

          {images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {images.map((img) => (
                <div key={img.key} className="group/thumb relative">
                  <img
                    src={img.url}
                    alt=""
                    className="border-border size-16 rounded-lg border object-cover"
                  />
                  <button
                    type="button"
                    aria-label={t('common.remove')}
                    onClick={() =>
                      setImages((prev) => prev.filter((i) => i.key !== img.key))
                    }
                    className="bg-foreground text-background absolute -top-1.5 -right-1.5 rounded-full p-0.5 opacity-0 shadow-sm transition group-hover/thumb:opacity-100">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={pickImages}
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}>
              {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              {t('featureRequest.form.addImage')}
            </Button>
            <div className="flex gap-2">
              <DialogClose asChild>
                <Button type="button" variant="ghost">
                  {t('common.cancel')}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={!canSubmit}>
                {submitting && <Loader2 className="animate-spin" />}
                {t('featureRequest.form.submit')}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CommentRow({ comment }: { comment: Comment }) {
  return (
    <div className="flex gap-2.5">
      <UserAvatar
        name={comment.author.name}
        src={comment.author.avatar}
        className="size-7 shrink-0"
      />
      <div className="bg-muted/50 min-w-0 flex-1 rounded-2xl rounded-tl-sm px-3.5 py-2.5">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold">
            {comment.author.name}
          </span>
          <span className="text-muted-foreground shrink-0 text-xs">
            {timeAgo(comment.createdAt)}
          </span>
        </div>
        <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">
          {linkify(comment.content)}
        </p>
      </div>
    </div>
  )
}

function DetailDialog({
  openId,
  onOpenChange,
}: {
  openId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)

  const { data } = useQuery({
    queryKey: queryKeys.featureRequest(openId ?? ''),
    queryFn: () => featureRequestService.get(openId!),
    enabled: !!openId,
  })

  const sendComment = async () => {
    if (!openId || comment.trim().length === 0 || sending) return
    setSending(true)
    try {
      await featureRequestService.addComment(openId, comment.trim())
      setComment('')
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.featureRequest(openId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.featureRequests(),
        }),
      ])
    } catch (err) {
      toast.error(apiErrorMessage(err, t('featureRequest.toast.commentFail')))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={!!openId} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] gap-0 overflow-y-auto sm:max-w-2xl">
        {!data ? (
          <div className="flex justify-center py-16">
            <Loader2 className="text-muted-foreground size-5 animate-spin" />
          </div>
        ) : (
          <>
            <DialogHeader className="flex-row items-start gap-4 space-y-0">
              <VoteButton item={data} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center gap-2">
                  <StatusPill status={data.status} />
                  <span className="text-muted-foreground text-xs">
                    {timeAgo(data.createdAt)}
                  </span>
                </div>
                <DialogTitle className="font-heading text-xl leading-snug tracking-tight">
                  {data.title}
                </DialogTitle>
                <div className="text-muted-foreground mt-2 flex items-center gap-2 text-xs">
                  <UserAvatar
                    name={data.author.name}
                    src={data.author.avatar}
                    className="size-5"
                  />
                  <span className="text-foreground/70 font-medium">
                    {data.author.name}
                  </span>
                </div>
              </div>
            </DialogHeader>

            <p className="mt-5 text-sm leading-relaxed break-words whitespace-pre-wrap">
              {linkify(data.description)}
            </p>

            {data.images.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {data.images.map((src, i) => (
                  <a
                    key={i}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="focus-visible:ring-ring overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:outline-none">
                    <img
                      src={src}
                      alt={t('common.imageNth', { n: i + 1 })}
                      className="aspect-square w-full object-cover transition hover:opacity-90"
                    />
                  </a>
                ))}
              </div>
            )}

            <div className="mt-6 mb-4 flex items-center gap-3">
              <h3 className="text-sm font-semibold">
                {t('featureRequest.commentCount', { count: data.commentCount })}
              </h3>
              <span className="bg-border h-px flex-1" />
            </div>

            <div className="flex flex-col gap-4">
              {data.comments.length === 0 ? (
                <p className="text-muted-foreground py-2 text-center text-sm">
                  {t('featureRequest.noComments')}
                </p>
              ) : (
                data.comments.map((c) => <CommentRow key={c.id} comment={c} />)
              )}
            </div>

            <div className="bg-background sticky bottom-0 mt-4 flex items-end gap-2.5 pt-3">
              <UserAvatar
                name={user?.name ?? '?'}
                src={user?.avatar}
                className="size-7 shrink-0"
              />
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void sendComment()
                  }
                }}
                placeholder={t('featureRequest.commentPlaceholder')}
                className="min-h-10 flex-1 resize-none"
              />
              <Button
                size="icon"
                aria-label={t('common.send')}
                disabled={comment.trim().length === 0 || sending}
                onClick={() => void sendComment()}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="bg-card flex items-start gap-4 rounded-2xl border p-4 sm:p-5">
          <Skeleton className="h-16 w-14 rounded-2xl" />
          <div className="flex-1 space-y-2 py-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function FeatureRequest() {
  const { t } = useTranslation()
  const [createOpen, setCreateOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const { data: items = [], isLoading } = useQuery({
    queryKey: queryKeys.featureRequests(),
    queryFn: featureRequestService.list,
  })

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 md:p-10">
      <PageTitle title={t('featureRequest.title')} />

      <header className="relative isolate overflow-hidden rounded-3xl border p-6 sm:p-8">
        <div className="from-accent via-card to-card absolute inset-0 -z-10 bg-gradient-to-br" />
        <div className="bg-primary/15 pointer-events-none absolute -top-16 -right-8 -z-10 size-56 rounded-full blur-3xl" />
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-primary mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
              <Lightbulb className="size-4" />
              {t('featureRequest.eyebrow')}
            </div>
            <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
              {t('featureRequest.title')}
            </h1>
            <p className="text-muted-foreground mt-1.5 max-w-md text-sm">
              {t('featureRequest.subtitle')}
            </p>
          </div>
          <Button
            size="lg"
            className="shrink-0 shadow-sm"
            onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('featureRequest.newRequest')}
          </Button>
        </div>
      </header>

      {isLoading ? (
        <ListSkeleton />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed py-20 text-center">
          <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
            <Lightbulb className="size-7" />
          </span>
          <div className="space-y-1">
            <p className="font-heading text-lg font-semibold">
              {t('featureRequest.empty')}
            </p>
            <p className="text-muted-foreground text-sm">
              {t('featureRequest.subtitle')}
            </p>
          </div>
          <Button size="lg" onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('featureRequest.newRequest')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <RequestCard
              key={item.id}
              item={item}
              onOpen={() => setOpenId(item.id)}
            />
          ))}
        </div>
      )}

      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} />
      <DetailDialog
        openId={openId}
        onOpenChange={(next) => {
          if (!next) setOpenId(null)
        }}
      />
    </div>
  )
}
