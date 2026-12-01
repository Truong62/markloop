export interface MessageResponse {
  message: string
}

export interface UserRef {
  id: string
  email?: string
  name: string
  avatar: string | null
}
