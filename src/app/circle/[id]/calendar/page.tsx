"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { Plus, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { createClient } from "@/lib/supabase/client"
import type { Appointment } from "@/types/database"

export default function CalendarPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [currentUser, setCurrentUser] = useState("")
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: "", location: "", appointment_at: "", notes: "" })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)
    const { data } = await supabase.from("appointments").select("*").eq("circle_id", circleId).order("appointment_at")
    setAppointments(data ?? [])
    setLoading(false)
  }, [circleId, supabase])

  useEffect(() => { load() }, [load])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const { error } = await supabase.from("appointments").insert({
      circle_id: circleId,
      title: form.title,
      location: form.location || null,
      appointment_at: new Date(form.appointment_at).toISOString(),
      notes: form.notes || null,
      created_by: currentUser,
    })
    setSaving(false)
    if (error) { toast.error("Could not save appointment"); return }
    toast.success("Appointment added")
    setForm({ title: "", location: "", appointment_at: "", notes: "" })
    setOpen(false)
    load()
  }

  const now = new Date()
  const upcoming = appointments.filter(a => new Date(a.appointment_at) >= now)
  const past = appointments.filter(a => new Date(a.appointment_at) < now).reverse()

  if (loading) return <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>

  function ApptCard({ appt }: { appt: Appointment }) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium text-stone-800">{appt.title}</p>
          <span className="text-xs text-stone-400 shrink-0">{format(new Date(appt.appointment_at), "MMM d, h:mm a")}</span>
        </div>
        {appt.location && (
          <div className="flex items-center gap-1 text-xs text-stone-500">
            <MapPin className="w-3 h-3" />{appt.location}
          </div>
        )}
        {appt.notes && <p className="text-sm text-stone-500">{appt.notes}</p>}
      </div>
    )
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-stone-800">Appointments</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> Add</Button>} />
          <DialogContent>
            <DialogHeader><DialogTitle>New appointment</DialogTitle></DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-2">
              <div className="space-y-1.5">
                <Label>Title *</Label>
                <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required placeholder="e.g. Cardiologist follow-up" />
              </div>
              <div className="space-y-1.5">
                <Label>Date & time *</Label>
                <Input type="datetime-local" value={form.appointment_at} onChange={e => setForm(f => ({ ...f, appointment_at: e.target.value }))} required />
              </div>
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="e.g. Apollo Hospital, Room 3B" />
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
              </div>
              <Button type="submit" disabled={saving} className="w-full bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? "Saving…" : "Save appointment"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-3">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="text-center py-10 text-stone-400">
            <p className="mb-2">No upcoming appointments.</p>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add one</Button>
          </div>
        ) : (
          <div className="space-y-3">{upcoming.map(a => <ApptCard key={a.id} appt={a} />)}</div>
        )}
      </div>

      {past.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-3">Past</h2>
          <div className="space-y-3 opacity-60">{past.map(a => <ApptCard key={a.id} appt={a} />)}</div>
        </div>
      )}
    </div>
  )
}
