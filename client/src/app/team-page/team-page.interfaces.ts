export interface TeamLicenses {
  total: number
  inUse: number
  outstanding: number
  available: number
}

export interface TeamInvitation {
  id: number
  label: string
  code: string
  token: string
  createdAt: string
}

export interface TeamMember {
  id: number
  firstName: string
  lastName: string
  email: string
  joinedAt: string
  revokedAt: string | null
}

export interface TeamOverview {
  team: string
  licenses: TeamLicenses
  invitations: TeamInvitation[]
  members: TeamMember[]
}
