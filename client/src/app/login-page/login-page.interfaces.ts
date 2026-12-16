export interface LoginCredentials {
  email: string
  password: string
}

export interface LoginResponse {
  accessToken: string | null
  mustChangePassword: boolean
  expiresIn?: number
}

export interface Registration extends LoginCredentials {
  firstName: string
  lastName: string
  birthDate: string
  invitationToken: string
  privacyAccepted: boolean
  privacyVersion: string
}

export interface UserProfile {
  firstName: string
  lastName: string
  email: string
  role: string
}
