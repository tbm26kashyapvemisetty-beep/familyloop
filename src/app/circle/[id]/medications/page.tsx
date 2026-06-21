"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import { format, subDays, startOfDay, isSameDay } from "date-fns"
import { toast } from "sonner"
import { Plus, ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { InitialsAvatar } from "@/components/InitialsAvatar"
import { createClient } from "@/lib/supabase/client"
import type { Medication, MedicationLog, Profile } from "@/types/database"

// 30-day adherence heatmap for a single medication
function AdherenceHeatmap({ logs }: { logs: (MedicationLog & { profiles?: Profile })[] }) {
  const days = Array.from({ length: 30 }, (_, i) => subDays(new Date(), 29 - i))

  const takenDays = new Set(
    logs.map(l => startOfDay(new Date(l.taken_at)).toDateString())
  )

  const streak = (() => {
    let s = 0
    for (let i = 0; i < 30; i++) {
      const d = subDays(new Date(), i)
      if (takenDays.has(startOfDay(d).toDateString())) s++
      else break
    }
    return s
  })()

  const adherencePct = Math.round((takenDays.size / 30) * 100)

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center gap-4">
        <div className="text-center">
          <p className="text-2xl font-bold text-teal-700">{adherencePct}%</p>
          <p className="text-xs text-stone-400">30-day adherence</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-bold text-amber-600">{streak}</p>
          <p className="text-xs text-stone-400">day streak 🔥</p>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1 text-xs text-stone-400">
          <span>missed</span>
          <div className="w-3 h-3 rounded-sm bg-stone-100 border border-stone-200" />
          <div className="w-3 h-3 rounded-sm bg-teal-200" />
          <div className="w-3 h-3 rounded-sm bg-teal-500" />
          <span>taken</span>
        </div>
      </div>

      {/* Calendar grid — 5 rows × 6 cols ≈ 30 days */}
      <div className="grid grid-cols-[repeat(30,1fr)] gap-0.5">
        {days.map((day, i) => {
          const taken = takenDays.has(startOfDay(day).toDateString())
          const isToday = isSameDay(day, new Date())
          return (
            <div
              key={i}
              title={`${format(day, "MMM d")} — ${taken ? "taken" : "missed"}`}
              className={`h-4 rounded-[2px] transition-colors ${
                taken
                  ? isToday ? "bg-teal-600" : "bg-teal-400"
                  : isToday ? "bg-amber-200 border border-amber-300" : "bg-stone-100 border border-stone-200"
              }`}
            />
          )
        })}
      </div>

      {/* Week day labels */}
      <div className="flex justify-between px-0.5">
        {["30d ago", "", "", "", "", "", "", "", "", "", "", "", "", "", "15d ago", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Today"].map((l, i) => (
          <span key={i} className="text-[9px] text-stone-300 leading-none">{l}</span>
        ))}
      </div>
    </div>
  )
}

export default function MedicationsPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()
  const [meds, setMeds] = useState<Medication[]>([])
  const [logs, setLogs] = useState<Record<string, (MedicationLog & { profiles?: Profile })[]>>({})
  const [expanded, setExpanded] = useState<string | null>(null)
  const [currentUser, setCurrentUser] = useState("")
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: "", dosage: "", schedule_text: "" })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)
    const { data } = await supabase.from("medications").select("*").eq("circle_id", circleId).order("created_at")
    setMeds(data ?? [])
    setLoading(false)
  }, [circleId, supabase])

  useEffect(() => { load() }, [load])

  async function loadLogs(medId: string) {
    const since = subDays(new Date(), 30).toISOString()
    const { data } = await supabase
      .from("medication_logs")
      .select("*, profiles(*)")
      .eq("medication_id", medId)
      .gte("taken_at", since)
      .order("taken_at", { ascending: false })
    setLogs(l => ({ ...l, [medId]: data ?? [] }))
  }

  async function toggleExpand(medId: string) {
    if (expanded === medId) { setExpanded(null); return }
    setExpanded(medId)
    if (!logs[medId]) await loadLogs(medId)
  }

  async function logNow(medId: string) {
    const tempLog = {
      id: "temp-" + Date.now(),
      medication_id: medId,
      taken_by: currentUser,
      taken_at: new Date().toISOString(),
      notes: null,
      profiles: { id: currentUser, full_name: "You", phone: null, created_at: "" },
    }
    setLogs(prev => ({ ...prev, [medId]: [tempLog, ...(prev[medId] ?? [])] }))
    toast.success("Logged ✓")
    const { error } = await supabase.from("medication_logs").insert({ medication_id: medId, taken_by: currentUser })
    if (error) {
      toast.error("Could not log medication")
      setLogs(prev => ({ ...prev, [medId]: (prev[medId] ?? []).filter(l => l.id !== tempLog.id) }))
    } else {
      loadLogs(medId)
    }
  }

  async function toggleActive(med: Medication) {
    await supabase.from("medications").update({ is_active: !med.is_active }).eq("id", med.id)
    toast.success(med.is_active ? "Medication archived" : "Medication restored")
    load()
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const { error } = await supabase.from("medications").insert({
      circle_id: circleId,
      name: form.name,
      dosage: form.dosage || null,
      schedule_text: form.schedule_text || null,
    })
    setSaving(false)
    if (error) { toast.error("Could not add medication"); return }
    toast.success("Medication added")
    setForm({ name: "", dosage: "", schedule_text: "" })
    setOpen(false)
    load()
  }

  const active = meds.filter(m => m.is_active)
  const archived = meds.filter(m => !m.is_active)

  if (loading) return <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-stone-800">Medications</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> Add</Button>} />
          <DialogContent>
            <DialogHeader><DialogTitle>Add medication</DialogTitle></DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-2">
              <div className="space-y-1.5">
                <Label>Name *</Label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Metformin" />
              </div>
              <div className="space-y-1.5">
                <Label>Dosage</Label>
                <Input value={form.dosage} onChange={e => setForm(f => ({ ...f, dosage: e.target.value }))} placeholder="e.g. 500mg" />
              </div>
              <div className="space-y-1.5">
                <Label>Schedule</Label>
                <Input value={form.schedule_text} onChange={e => setForm(f => ({ ...f, schedule_text: e.target.value }))} placeholder="e.g. Twice daily, after meals" />
              </div>
              <Button type="submit" disabled={saving} className="w-full bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? "Adding…" : "Add medication"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {active.length === 0 && (
        <div className="text-center py-12 text-stone-400">
          <p className="mb-2">No medications yet.</p>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add one</Button>
        </div>
      )}

      <div className="space-y-3">
        {active.map(med => (
          <div key={med.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="flex items-center gap-3 p-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-stone-800">{med.name}</p>
                  {med.dosage && <Badge variant="secondary" className="text-xs">{med.dosage}</Badge>}
                </div>
                {med.schedule_text && <p className="text-sm text-stone-500 mt-0.5">{med.schedule_text}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white text-xs h-8" onClick={() => logNow(med.id)}>
                  Log taken
                </Button>
                <button onClick={() => toggleExpand(med.id)} className="text-stone-400 hover:text-stone-600 p-1">
                  {expanded === med.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {expanded === med.id && (
              <div className="border-t border-stone-100 bg-stone-50 p-4 space-y-4">
                {/* Heatmap */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider">30-Day Adherence</p>
                    <button onClick={() => toggleActive(med)} className="text-xs text-stone-400 hover:text-stone-600">Archive</button>
                  </div>
                  {logs[med.id] !== undefined
                    ? <AdherenceHeatmap logs={logs[med.id]} />
                    : <Skeleton className="h-16 w-full rounded-lg" />
                  }
                </div>

                {/* Recent logs */}
                <div>
                  <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-2">Recent logs</p>
                  {(logs[med.id] ?? []).length === 0 && <p className="text-xs text-stone-400">No logs yet.</p>}
                  <div className="space-y-1.5">
                    {(logs[med.id] ?? []).slice(0, 5).map(log => (
                      <div key={log.id} className="flex items-center gap-2">
                        <InitialsAvatar name={log.profiles?.full_name ?? "?"} size="sm" />
                        <p className="text-sm text-stone-600">
                          {log.profiles?.full_name}
                          <span className="text-stone-400"> · {format(new Date(log.taken_at), "MMM d, h:mm a")}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {archived.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-2">Archived</p>
          <div className="space-y-2">
            {archived.map(med => (
              <div key={med.id} className="flex items-center justify-between p-3 bg-stone-50 border border-stone-100 rounded-lg opacity-60">
                <p className="text-sm text-stone-600">{med.name} {med.dosage && `· ${med.dosage}`}</p>
                <button onClick={() => toggleActive(med)} className="text-xs text-teal-600 hover:underline">Restore</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
