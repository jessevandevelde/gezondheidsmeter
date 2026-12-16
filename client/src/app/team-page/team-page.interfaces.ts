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

export interface TeamScore {
  score: number
  label: 'onvoldoende' | 'voldoende' | 'goed'
  previous: number | null
}

export interface TeamParticipation {
  participants: number
  members: number
}

export interface TeamStats {
  minimum: number
  weekStart: string
  weekEnd: string
  figures: {
    total: TeamScore
    participation: TeamParticipation & { previous: TeamParticipation | null }
    pillars: ({ id: number, name: string } & (TeamScore | { score: null }))[]
  } | null
}
