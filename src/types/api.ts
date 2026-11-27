import type { Staff } from './staff'

type ApiResponse<T> = {
  data: T
}

export type PostLoginRequest = { email: string; password: string }

export type GetSessionResponse = ApiResponse<Staff>
