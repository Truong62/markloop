import {
  Eye,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react'

export type Mode = 'view' | 'comment' | 'edit'
export type Device = 'desktop' | 'tablet' | 'mobile'

export const MODES: {
  value: Mode
  label: string
  icon: React.ElementType
  hint: string
  key?: string
}[] = [
  {
    value: 'view',
    label: 'publicPreview.modeLabel.view',
    icon: Eye,
    hint: 'publicPreview.mode.view',
    key: 'V',
  },
  {
    value: 'edit',
    label: 'publicPreview.modeLabel.edit',
    icon: MessageSquarePlus,
    hint: 'publicPreview.mode.edit',
    key: 'H',
  },
  {
    value: 'comment',
    label: 'publicPreview.modeLabel.comment',
    icon: MessageSquare,
    hint: 'publicPreview.mode.comment',
  },
]

export const DEVICES: {
  value: Device
  icon: React.ElementType
  label: string
  width: number | null
}[] = [
  {
    value: 'desktop',
    icon: Monitor,
    label: 'publicPreview.deviceLabel.desktop',
    width: null,
  },
  {
    value: 'tablet',
    icon: Tablet,
    label: 'publicPreview.deviceLabel.tablet',
    width: 820,
  },
  {
    value: 'mobile',
    icon: Smartphone,
    label: 'publicPreview.deviceLabel.mobile',
    width: 390,
  },
]
