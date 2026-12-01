import { AxiosError } from 'axios'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import i18n from '../i18n'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data?.message
    if (typeof data === 'string') return data
    if (Array.isArray(data) && data[0]?.message) return data[0].message
  }
  return fallback
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  const diff = Date.now() - then
  const min = Math.floor(diff / 60000)
  if (min < 1) return i18n.t('time.justNow')
  if (min < 60) return i18n.t('time.minutesAgo', { count: min })
  const hours = Math.floor(min / 60)
  if (hours < 24) return i18n.t('time.hoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return i18n.t('time.daysAgo', { count: days })
  const weeks = Math.floor(days / 7)
  if (weeks < 5) return i18n.t('time.weeksAgo', { count: weeks })
  const isVi = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('vi')
  return new Date(iso).toLocaleDateString(isVi ? 'vi-VN' : 'en-US')
}

export function formatDateTime(iso: string): string {
  const isVi = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('vi')
  return new Date(iso).toLocaleString(isVi ? 'vi-VN' : 'en-US')
}

export function hueFromId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360
  return h
}

export function getInitials(name: string) {
  return name.slice(0, 2).toUpperCase()
}

// Initials from a name, falling back to email. Single word → first 2 chars; multiple → first + last initial.
export function userInitials(name: string, email: string): string {
  const source = name?.trim() || email
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const AVATAR_PALETTE = [
  '#7c3aed', // violet
  '#2563eb', // blue
  '#0891b2', // cyan
  '#059669', // emerald
  '#65a30d', // lime
  '#d97706', // amber
  '#ea580c', // orange
  '#dc2626', // red
  '#db2777', // pink
  '#4f46e5', // indigo
  '#0d9488', // teal
  '#9333ea', // purple
] as const

function hashString(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h
}

export function avatarColorFor(name?: string): string {
  const s = (name || '?').trim().toLowerCase()
  return AVATAR_PALETTE[hashString(s) % AVATAR_PALETTE.length]
}

export function projectGradient(hue: number) {
  return `linear-gradient(135deg, oklch(0.96 0.04 ${hue}), oklch(0.9 0.08 ${hue}))`
}

export function splitImages(url?: string | null): string[] {
  if (!url) return []
  return url
    .split('\n')
    .map((u) => u.trim())
    .filter(Boolean)
}
