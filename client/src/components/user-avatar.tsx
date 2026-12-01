import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { avatarColorFor, getInitials } from '@/lib/utils'

interface UserAvatarProps {
  name: string
  src?: string | null
  className?: string
}

export function UserAvatar({ name, src, className }: UserAvatarProps) {
  const bg = avatarColorFor(name)
  return (
    <Avatar className={className}>
      {src && <AvatarImage src={src} alt={name} referrerPolicy="no-referrer" />}
      <AvatarFallback
        className="font-semibold text-white"
        style={{ backgroundColor: bg }}>
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  )
}
