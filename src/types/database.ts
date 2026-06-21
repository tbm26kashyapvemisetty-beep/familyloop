export type MemberRole = 'admin' | 'member'
export type TaskStatus = 'open' | 'done'

export interface Profile {
  id: string
  full_name: string
  phone: string | null
  created_at: string
}

export interface Circle {
  id: string
  name: string
  recipient_name: string
  invite_code: string
  created_by: string
  created_at: string
}

export interface CircleMember {
  id: string
  circle_id: string
  user_id: string
  role: MemberRole
  joined_at: string
  profiles?: Profile
}

export interface Task {
  id: string
  circle_id: string
  title: string
  description: string | null
  assigned_to: string | null
  due_date: string | null
  status: TaskStatus
  created_by: string
  created_at: string
  assignee?: Profile
}

export interface Appointment {
  id: string
  circle_id: string
  title: string
  location: string | null
  appointment_at: string
  notes: string | null
  created_by: string
  created_at: string
}

export interface Medication {
  id: string
  circle_id: string
  name: string
  dosage: string | null
  schedule_text: string | null
  is_active: boolean
  created_at: string
}

export interface MedicationLog {
  id: string
  medication_id: string
  taken_by: string
  taken_at: string
  notes: string | null
  profiles?: Profile
}

export interface Update {
  id: string
  circle_id: string
  author_id: string
  content: string
  created_at: string
  profiles?: Profile
}
