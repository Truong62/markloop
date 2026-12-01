import api from '@/axios'
import i18n from '@/i18n'

export type UploadContext = 'profile' | 'feedback'

interface PresignResult {
  uploadUrl: string
  fields: Record<string, string>
  fileKey: string
  fileUrl: string
  maxSize: number
}

export interface UploadResult {
  key: string
  url: string
}

export const uploadService = {
  // Upload directly to S3 via presigned POST; the file never passes through our server.
  async uploadFile(file: File, context: UploadContext): Promise<UploadResult> {
    const { data } = await api.post<PresignResult>('/upload/presign', {
      context,
      contentType: file.type,
      fileName: file.name,
    })

    if (file.size > data.maxSize) {
      // Services can't use the useTranslation hook — translate via the i18n instance
      // directly (same pattern as lib/utils).
      throw new Error(
        i18n.t('upload.tooLarge', {
          max: Math.round(data.maxSize / 1024 / 1024),
        }),
      )
    }

    const form = new FormData()
    Object.entries(data.fields).forEach(([key, value]) =>
      form.append(key, value),
    )
    // S3 policy requires the "file" field to be last.
    form.append('file', file)

    // Plain fetch: no Authorization/cookie attached, otherwise S3 rejects the request.
    const res = await fetch(data.uploadUrl, { method: 'POST', body: form })
    if (!res.ok) throw new Error(i18n.t('upload.storageFail'))

    return { key: data.fileKey, url: data.fileUrl }
  },
}
