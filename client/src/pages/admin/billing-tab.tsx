import { ConfirmDialog } from '@/components/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorMessage } from '@/lib/utils'
import {
  adminService,
  type AdminDiscount,
  type AdminPlan,
  type AdminSubscription,
} from '@/services/adminService'
import { uploadService } from '@/services/uploadService'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import {
  CreditCard,
  Loader2,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { DataTable, type FetchPageParams } from './data-table'

// Numeric plan limits exposed for editing (priceMonthly handled separately as cents).
const LIMIT_FIELDS = [
  'maxProjects',
  'maxSeats',
  'maxApiKeys',
  'maxAiFixesMonthly',
  'maxConcurrentWatch',
  'versionRetention',
] as const

// Empty string = "no limit" (null on the BE); otherwise a non-negative integer.
const limitField = z
  .union([z.literal(''), z.coerce.number().int().min(0)])
  .transform((v) => (v === '' ? null : v))

const planFormSchema = z.object({
  name: z.string().min(1, 'Required'),
  priceMonthly: z.coerce.number().int().min(0),
  maxStorageBytes: z
    .union([z.literal(''), z.string().regex(/^\d+$/, 'Digits only')])
    .transform((v) => (v === '' ? null : v)),
  maxProjects: limitField,
  maxAiFixesMonthly: limitField,
  maxApiKeys: limitField,
  maxSeats: limitField,
  maxConcurrentWatch: limitField,
  versionRetention: limitField,
})
type PlanFormValues = z.input<typeof planFormSchema>

// null → '' so the number/text inputs show a blank instead of "null".
function toFormValues(p: AdminPlan): PlanFormValues {
  const values: PlanFormValues = {
    name: p.name,
    priceMonthly: String(p.priceMonthly),
    maxStorageBytes: p.maxStorageBytes ?? '',
    maxProjects: '',
    maxSeats: '',
    maxApiKeys: '',
    maxAiFixesMonthly: '',
    maxConcurrentWatch: '',
    versionRetention: '',
  }
  for (const f of LIMIT_FIELDS) values[f] = p[f] == null ? '' : String(p[f])
  return values
}

const discountFormSchema = z
  .object({
    name: z.string().min(1, 'Required'),
    code: z
      .string()
      .min(3, 'Min 3 chars')
      .regex(/^[A-Za-z0-9_-]+$/, 'Alphanumeric only'),
    amountType: z.enum(['percent', 'fixed']),
    amount: z.coerce.number().int().positive(),
    duration: z.enum(['once', 'repeating', 'forever']),
    durationInMonths: z
      .union([z.literal(''), z.coerce.number().int().positive()])
      .transform((v) => (v === '' ? undefined : v)),
    maxRedemptions: z
      .union([z.literal(''), z.coerce.number().int().positive()])
      .transform((v) => (v === '' ? undefined : v)),
    tierPro: z.boolean(),
    tierMax: z.boolean(),
    // Optional: feature this discount as the homepage banner right after creating it.
    bannerTitle: z.string().optional(),
    bannerMessage: z.string().optional(),
    bannerImage: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Mirror the server DTO: percent caps at 100, and a repeating discount needs a month count.
    if (data.amountType === 'percent' && data.amount > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Max 100 for percent',
      })
    }
    if (data.duration === 'repeating' && data.durationInMonths === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['durationInMonths'],
        message: 'Required when repeating',
      })
    }
  })
type DiscountFormValues = z.input<typeof discountFormSchema>

const featureFormSchema = z.object({
  title: z.string().min(1, 'Required'),
  message: z.string().min(1, 'Required'),
  // S3 key (uploaded) or a full external URL — used as the banner background.
  backgroundImage: z.string().optional(),
})
type FeatureFormValues = z.infer<typeof featureFormSchema>

export function BillingTab() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<AdminPlan | null>(null)
  const [toCancel, setToCancel] = useState<AdminSubscription | null>(null)
  // 3rd generic = the schema's transformed output, so handleSubmit hands us the
  // parsed payload (strings coerced, '' → null) ready for the API.
  const form = useForm<
    PlanFormValues,
    unknown,
    z.output<typeof planFormSchema>
  >({ resolver: zodResolver(planFormSchema) })
  // The ui/form <FormField> wrapper is typed for schemas where output === input;
  // ours transforms ('' → null), so hand it the input-only control view.
  const control = form.control as unknown as Control<PlanFormValues>

  const plansQuery = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: () => adminService.listPlans(),
  })
  const plans = plansQuery.data ?? []

  const savePlan = useMutation({
    mutationFn: (vars: { id: string; body: z.output<typeof planFormSchema> }) =>
      adminService.updatePlan(vars.id, vars.body),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      setEditing(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const cancelSub = useMutation({
    mutationFn: (id: string) => adminService.cancelSubscription(id),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'subscriptions'],
      })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const fetchSubs = (p: FetchPageParams) =>
    adminService.listSubscriptions({
      page: p.page,
      pageSize: p.pageSize,
      sortBy: p.sortBy,
      sortDir: p.sortDir,
    })

  const [creatingDiscount, setCreatingDiscount] = useState(false)
  const [toDelete, setToDelete] = useState<AdminDiscount | null>(null)
  const [toFeature, setToFeature] = useState<AdminDiscount | null>(null)

  const discountForm = useForm<
    DiscountFormValues,
    unknown,
    z.output<typeof discountFormSchema>
  >({
    resolver: zodResolver(discountFormSchema),
    defaultValues: {
      name: '',
      code: '',
      amountType: 'percent',
      amount: 10,
      duration: 'once',
      durationInMonths: '',
      maxRedemptions: '',
      tierPro: true,
      tierMax: true,
      bannerTitle: '',
      bannerMessage: '',
      bannerImage: '',
    },
  })
  const discountControl =
    discountForm.control as unknown as Control<DiscountFormValues>

  const featureForm = useForm<FeatureFormValues>({
    resolver: zodResolver(featureFormSchema),
    defaultValues: { title: '', message: '', backgroundImage: '' },
  })
  const [bgUploading, setBgUploading] = useState(false)
  const bgFileRef = useRef<HTMLInputElement>(null)
  const bgImage = featureForm.watch('backgroundImage')

  const uploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBgUploading(true)
    try {
      const { url } = await uploadService.uploadFile(file, 'profile')
      featureForm.setValue('backgroundImage', url, { shouldValidate: true })
    } catch (err) {
      toast.error(apiErrorMessage(err, t('admin.discounts.uploadFail')))
    } finally {
      setBgUploading(false)
    }
  }

  const discountBgRef = useRef<HTMLInputElement>(null)
  const [discountBgUploading, setDiscountBgUploading] = useState(false)
  const discountBgImage = discountForm.watch('bannerImage')

  const uploadDiscountBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setDiscountBgUploading(true)
    try {
      const { url } = await uploadService.uploadFile(file, 'profile')
      discountForm.setValue('bannerImage', url, { shouldValidate: true })
    } catch (err) {
      toast.error(apiErrorMessage(err, t('admin.discounts.uploadFail')))
    } finally {
      setDiscountBgUploading(false)
    }
  }

  const discountsQuery = useQuery({
    queryKey: ['admin', 'discounts'],
    queryFn: () => adminService.listDiscounts(),
  })
  const discounts = discountsQuery.data ?? []

  const featuredQuery = useQuery({
    queryKey: ['admin', 'promo', 'featured'],
    queryFn: () => adminService.getFeaturedPromo(),
  })
  const featured = featuredQuery.data ?? null

  const createDiscount = useMutation({
    mutationFn: async (body: z.output<typeof discountFormSchema>) => {
      const created = await adminService.createDiscount({
        name: body.name,
        code: body.code,
        amountType: body.amountType,
        amount: body.amount,
        duration: body.duration,
        durationInMonths: body.durationInMonths,
        maxRedemptions: body.maxRedemptions,
        tiers: [
          ...(body.tierPro ? (['PRO'] as const) : []),
          ...(body.tierMax ? (['MAX'] as const) : []),
        ],
      })
      // Feature it as the banner in the same step when a title + message are provided.
      const bannerTitle = body.bannerTitle?.trim()
      const bannerMessage = body.bannerMessage?.trim()
      if (bannerTitle && bannerMessage) {
        await adminService.featurePromo({
          lemonDiscountId: created.id,
          code: created.code,
          title: bannerTitle,
          message: bannerMessage,
          backgroundImage: body.bannerImage?.trim() || undefined,
        })
      }
      return created
    },
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      setCreatingDiscount(false)
      discountForm.reset()
      void queryClient.invalidateQueries({ queryKey: ['admin', 'discounts'] })
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'promo', 'featured'],
      })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const deleteDiscount = useMutation({
    mutationFn: (id: string) => adminService.deleteDiscount(id),
    onSuccess: () => {
      toast.success(t('admin.toast.deleted'))
      setToDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'discounts'] })
      // Deleting a featured discount also clears the banner server-side — refetch so the card disappears.
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'promo', 'featured'],
      })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.deleteFail'))),
  })

  const featurePromo = useMutation({
    mutationFn: (body: FeatureFormValues) =>
      adminService.featurePromo({
        lemonDiscountId: toFeature!.id,
        code: toFeature!.code,
        title: body.title,
        message: body.message,
        backgroundImage: body.backgroundImage || undefined,
      }),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      setToFeature(null)
      featureForm.reset()
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'promo', 'featured'],
      })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  const unfeaturePromo = useMutation({
    mutationFn: () => adminService.unfeaturePromo(),
    onSuccess: () => {
      toast.success(t('admin.toast.updated'))
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'promo', 'featured'],
      })
    },
    onError: (e) =>
      toast.error(apiErrorMessage(e, t('admin.toast.updateFail'))),
  })

  // NOTE: sortable column ids must match the BE whitelist: createdAt|status.
  // createdAt has no field in the subscription DTO to render, so only `status`
  // is surfaced as a sortable column (createdAt stays the server default sort).
  const subColumns: ColumnDef<AdminSubscription, unknown>[] = [
    {
      id: 'entity',
      header: t('admin.cols.entity'),
      enableSorting: false,
      cell: ({ row }) => (
        <>
          <p className="font-medium">{row.original.entityName}</p>
          <p className="text-muted-foreground text-xs">
            {row.original.entityType}
          </p>
        </>
      ),
    },
    {
      id: 'tier',
      header: t('admin.cols.tier'),
      enableSorting: false,
      cell: ({ row }) => <Badge variant="outline">{row.original.tier}</Badge>,
    },
    {
      id: 'status',
      header: t('admin.cols.status'),
      enableSorting: true,
      cell: ({ row }) => (
        <Badge variant="secondary">{row.original.status}</Badge>
      ),
    },
    {
      id: 'seats',
      header: t('admin.cols.seats'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.seats}</span>
      ),
    },
    {
      id: 'periodEnd',
      header: t('admin.cols.periodEnd'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.currentPeriodEnd
            ? new Date(row.original.currentPeriodEnd).toLocaleDateString()
            : '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('admin.cols.actions'),
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => setToCancel(row.original)}>
          <XCircle className="size-4" />
          {t('admin.cancelSub')}
        </Button>
      ),
    },
  ]

  const openEdit = (p: AdminPlan) => {
    setEditing(p)
    form.reset(toFormValues(p))
  }

  const onSubmit = (body: z.output<typeof planFormSchema>) => {
    if (!editing) return
    savePlan.mutate({ id: editing.id, body })
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.id}>
            <CardContent className="flex flex-col gap-3">
              <div className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
                <CreditCard className="size-5" />
              </div>
              <div>
                <p className="font-medium">
                  {p.name}{' '}
                  <span className="text-muted-foreground text-xs">
                    ({p.tier})
                  </span>
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  ${(p.priceMonthly / 100).toFixed(0)}
                  <span className="text-muted-foreground text-sm font-normal">
                    /mo
                  </span>
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t('admin.editPlan.projects')}: {p.maxProjects ?? '∞'} ·{' '}
                  {t('admin.cols.seats')}: {p.maxSeats ?? '∞'}
                </p>
              </div>
            </CardContent>
            <CardFooter>
              <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                {t('common.edit')}
              </Button>
            </CardFooter>
          </Card>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">{t('admin.tabs.subscriptions')}</h3>
        <DataTable<AdminSubscription>
          queryKey={['admin', 'subscriptions']}
          searchable={false}
          columns={subColumns}
          fetchPage={fetchSubs}
          getRowId={(s) => s.id}
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">{t('admin.discounts.title')}</h3>
          <Button size="sm" onClick={() => setCreatingDiscount(true)}>
            <Tag className="size-4" />
            {t('admin.discounts.create')}
          </Button>
        </div>

        {featured && (
          <Card className="flex-row items-center justify-between p-4">
            <div>
              <Badge>{t('admin.discounts.featured')}</Badge>
              <p className="mt-1 font-medium">{featured.title}</p>
              <p className="text-muted-foreground text-xs">
                {featured.code} — {featured.message}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={unfeaturePromo.isPending}
              onClick={() => unfeaturePromo.mutate()}>
              {t('admin.discounts.unfeature')}
            </Button>
          </Card>
        )}

        {discounts.length === 0 && (
          <p className="text-muted-foreground py-6 text-center text-sm">
            {t('admin.empty')}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {discounts.map((d) => (
            <Card key={d.id}>
              <CardContent className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{d.name}</p>
                  {featured?.lemonDiscountId === d.id && (
                    <Badge variant="secondary">
                      {t('admin.discounts.featured')}
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground text-sm">
                  {d.code} —{' '}
                  {d.amountType === 'percent'
                    ? `${d.amount}%`
                    : `$${(d.amount / 100).toFixed(2)}`}
                </p>
                <p className="text-muted-foreground text-xs">
                  {t('admin.discounts.timesUsed')}: {d.timesUsed}
                </p>
              </CardContent>
              <CardFooter className="gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setToFeature(d)}>
                  <Sparkles className="size-4" />
                  {t('admin.discounts.feature')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setToDelete(d)}>
                  <Trash2 className="size-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </section>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t('admin.editPlan.title', { name: editing?.name ?? '' })}
            </DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="grid grid-cols-2 gap-3">
              <FormField
                control={control}
                name="name"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>{t('admin.cols.name')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={control}
                name="priceMonthly"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.editPlan.priceCents')}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field}
                        value={String(field.value ?? '')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={control}
                name="maxStorageBytes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.editPlan.storageBytes')}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="∞"
                        {...field}
                        value={String(field.value ?? '')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {LIMIT_FIELDS.map((f) => (
                <FormField
                  key={f}
                  control={control}
                  name={f}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t(`admin.editPlan.${f}`)}</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="∞"
                          {...field}
                          value={String(field.value ?? '')}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
              <DialogFooter className="col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={savePlan.isPending}>
                  {t('common.save')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toCancel}
        onOpenChange={(o) => !o && setToCancel(null)}
        title={t('admin.cancelSubConfirm.title')}
        description={t('admin.cancelSubConfirm.desc', {
          entity: toCancel?.entityName ?? '',
        })}
        confirmLabel={t('admin.cancelSub')}
        onConfirm={() => {
          if (toCancel) cancelSub.mutate(toCancel.id)
        }}
      />

      <Dialog
        open={creatingDiscount}
        onOpenChange={(o) => {
          setCreatingDiscount(o)
          if (!o) discountForm.reset()
        }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.discounts.create')}</DialogTitle>
          </DialogHeader>
          <Form {...discountForm}>
            <form
              onSubmit={discountForm.handleSubmit((body) =>
                createDiscount.mutate(body),
              )}
              className="grid grid-cols-2 gap-3">
              <FormField
                control={discountControl}
                name="name"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>{t('admin.discounts.name')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={discountControl}
                name="code"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>{t('admin.discounts.code')}</FormLabel>
                    <FormControl>
                      <Input {...field} className="uppercase" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={discountControl}
                name="amountType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.amountType')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="percent">
                          {t('admin.discounts.percent')}
                        </SelectItem>
                        <SelectItem value="fixed">
                          {t('admin.discounts.fixed')}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={discountControl}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.amount')}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field}
                        value={String(field.value ?? '')}
                      />
                    </FormControl>
                    {discountForm.watch('amountType') === 'fixed' && (
                      <FormDescription>
                        {t('admin.discounts.fixedHint', {
                          amount: (Number(field.value || 0) / 100).toFixed(2),
                        })}
                      </FormDescription>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={discountControl}
                name="duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.duration')}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="once">
                          {t('admin.discounts.once')}
                        </SelectItem>
                        <SelectItem value="repeating">
                          {t('admin.discounts.repeating')}
                        </SelectItem>
                        <SelectItem value="forever">
                          {t('admin.discounts.forever')}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {discountForm.watch('duration') === 'repeating' && (
                <FormField
                  control={discountControl}
                  name="durationInMonths"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t('admin.discounts.durationInMonths')}
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          value={String(field.value ?? '')}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <FormField
                control={discountControl}
                name="maxRedemptions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.maxRedemptions')}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="∞"
                        {...field}
                        value={String(field.value ?? '')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="col-span-2 flex flex-col gap-2">
                <FormLabel>{t('admin.discounts.tiers')}</FormLabel>
                <div className="flex gap-4">
                  <FormField
                    control={discountControl}
                    name="tierPro"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <FormLabel className="font-normal">Pro</FormLabel>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={discountControl}
                    name="tierMax"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <FormLabel className="font-normal">Max</FormLabel>
                      </FormItem>
                    )}
                  />
                </div>
              </div>
              <div className="col-span-2 flex flex-col gap-2 border-t pt-3">
                <div>
                  <FormLabel>{t('admin.discounts.featureNow')}</FormLabel>
                  <p className="text-muted-foreground text-xs">
                    {t('admin.discounts.featureNowHint')}
                  </p>
                </div>
                <FormField
                  control={discountControl}
                  name="bannerTitle"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Input
                          placeholder={t('admin.discounts.bannerTitle')}
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={discountControl}
                  name="bannerMessage"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Input
                          placeholder={t('admin.discounts.bannerMessage')}
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={discountControl}
                  name="bannerImage"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex gap-2">
                        <FormControl>
                          <Input
                            placeholder={t('admin.discounts.bannerImageUrl')}
                            {...field}
                            value={field.value ?? ''}
                          />
                        </FormControl>
                        <input
                          ref={discountBgRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void uploadDiscountBanner(e)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={discountBgUploading}
                          onClick={() => discountBgRef.current?.click()}>
                          {discountBgUploading ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Upload />
                          )}
                          {t('admin.discounts.uploadImage')}
                        </Button>
                      </div>
                    </FormItem>
                  )}
                />
                {discountBgImage && (
                  <div
                    className="bg-muted aspect-[4/1] w-full overflow-hidden rounded-md border bg-cover bg-center"
                    style={{ backgroundImage: `url(${discountBgImage})` }}
                  />
                )}
              </div>
              <DialogFooter className="col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreatingDiscount(false)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={createDiscount.isPending}>
                  {t('common.save')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!toFeature}
        onOpenChange={(o) => {
          if (!o) {
            setToFeature(null)
            featureForm.reset()
          }
        }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.discounts.feature')}</DialogTitle>
          </DialogHeader>
          <Form {...featureForm}>
            <form
              onSubmit={featureForm.handleSubmit((body) =>
                featurePromo.mutate(body),
              )}
              className="flex flex-col gap-3">
              <FormField
                control={featureForm.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.bannerTitle')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={featureForm.control}
                name="message"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.bannerMessage')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={featureForm.control}
                name="backgroundImage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('admin.discounts.bannerImage')}</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          placeholder={t('admin.discounts.bannerImageUrl')}
                          {...field}
                        />
                      </FormControl>
                      <input
                        ref={bgFileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void uploadBanner(e)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={bgUploading}
                        onClick={() => bgFileRef.current?.click()}>
                        {bgUploading ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Upload />
                        )}
                        {t('admin.discounts.uploadImage')}
                      </Button>
                    </div>
                    <FormDescription>
                      {t('admin.discounts.bannerImageHint')}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {bgImage && (
                <div
                  className="bg-muted aspect-[4/1] w-full overflow-hidden rounded-md border bg-cover bg-center"
                  style={{ backgroundImage: `url(${bgImage})` }}
                />
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setToFeature(null)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={featurePromo.isPending}>
                  {t('common.save')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t('admin.discounts.deleteConfirm.title')}
        description={t('admin.discounts.deleteConfirm.desc', {
          name: toDelete?.name ?? '',
          code: toDelete?.code ?? '',
        })}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (toDelete) deleteDiscount.mutate(toDelete.id)
        }}
      />
    </div>
  )
}
