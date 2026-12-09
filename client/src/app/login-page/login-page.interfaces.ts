export interface LoginCredentials {
  email: string
  password: string
}

export interface LoginResponse {
  accessToken: string
  mustChangePassword: boolean
}
