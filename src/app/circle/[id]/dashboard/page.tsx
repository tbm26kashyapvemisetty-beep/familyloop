"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { format, formatDistanceToNow, isToday, isTomorrow } from "date-fns"
import { toast } from "sonner"
import { CheckCircle2, Circle, ArrowRight, Wifi } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { InitialsAvatar } from "@/components/InitialsAvatar"
import { createClient } from "@/lib/supabase/client"
import type { Medication, MedicationLog, Appointment, Task, Update, Profile } from "@/types/database"

function relativeDate(dateStr: string) {
  const d = new Date(dateStr)
  if (isToday(d)) return `Today, ${format(d, "h:mm a")}`
  if (isTomorrow(d)) return `Tomorrow, ${format(d, "h:mm a")}`
  return format(d, "MMM d, h:mm a")
}

export default function DashboardPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()

  const [recipientName, setRecipientName] = useState("")
  const [meds, setMeds] = useState<Medication[]>([])
  const [todayLogs, setTodayLogs] = useState<MedicationLog[]>([])
  const [loggers, setLoggers] = useState<Record<string, Profile>>({})
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [updates, setUpdates] = useState<(Update & { profiles?: Profile })[]>([])
  const [currentUser, setCurrentUser] = useState<string>("")
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(false)
  const medsRef = useRef<Medication[]>([])

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)

    const [{ data: circle }, { data: medsData }, { data: apptData }, { data: taskData }, { data: updatesData }] = await Promise.all([
      supabase.from("circles").select("recipient_name").eq("id", circleId).single(),
      supabase.from("medications").select("*").eq("circle_id", circleId).eq("is_active", true),
      supabase.from("appointments").select("*").eq("circle_id", circleId).gte("appointment_at", new Date().toISOString()).order("appointment_at").limit(3),
      supabase.from("tasks").select("*, assignee:profiles!assigned_to(*)").eq("circle_id", circleId).eq("status", "open").order("created_at"),
      supabase.from("updates").select("*, profiles(*)").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(5),
    ])

    setRecipientName(circle?.recipient_name ?? "")
    setMeds(medsData ?? [])
    medsRef.current = medsData ?? []
    setAppointments(apptData ?? [])
    setTasks(taskData ?? [])
    setUpdates(updatesData ?? [])

    if (medsData && medsData.length > 0) {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const { data: logs } = await supabase
        .from("medication_logs").select("*, profiles(*)")
        .in("medication_id", medsData.map(m => m.id))
        .gte("taken_at", today.toISOString())
      if (logs) {
        setTodayLogs(logs)
        const loggerMap: Record<string, Profile> = {}
        logs.forEach((l: MedicationLog & { profiles?: Profile }) => { if (l.profiles) loggerMap[l.medication_id] = l.profiles })
        setLoggers(loggerMap)
      }
    }
    setLoading(false)
  }, [circleId, supabase])

  // ── Realtime subscriptions ──────────────────────────────────────────────
  useEffect(() => {
    load()

    const channel = supabase.channel(`circle-${circleId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "updates", filter: `circle_id=eq.${circleId}` }, async (payload) => {
        if (payload.eventType === "INSERT") {
          // Fetch with profile join
          const { data } = await supabase.from("updates").select("*, profiles(*)").eq("id", payload.new.id).single()
          if (data) {
            setUpdates(prev => [data, ...prev.slice(0, 4)])
            toast("New update posted", { description: (data.profiles as Profile)?.full_name })
          }
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `circle_id=eq.${circleId}` }, async (payload) => {
        if (payload.eventType === "INSERT") {
          const { data } = await supabase.from("tasks").select("*, assignee:profiles!assigned_to(*)").eq("id", payload.new.id).single()
          if (data) setTasks(prev => [...prev, data])
        } else if (payload.eventType === "UPDATE") {
          setTasks(prev => prev.map(t => t.id === payload.new.id ? { ...t, ...payload.new } : t).filter(t => t.status === "open"))
        } else if (payload.eventType === "DELETE") {
          setTasks(prev => prev.filter(t => t.id !== payload.old.id))
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "medication_logs" }, async (payload) => {
        const medIds = medsRef.current.map(m => m.id)
        if (!medIds.includes(payload.new.medication_id)) return
        const today = new Date(); today.setHours(0, 0, 0, 0)
        if (new Date(payload.new.taken_at) < today) return
        const { data } = await supabase.from("medication_logs").select("*, profiles(*)").eq("id", payload.new.id).single()
        if (data) {
          setTodayLogs(prev => [...prev.filter(l => l.medication_id !== data.medication_id), data])
          if (data.profiles) setLoggers(prev => ({ ...prev, [data.medication_id]: data.profiles as Profile }))
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "appointments", filter: `circle_id=eq.${circleId}` }, async (payload) => {
        if (new Date(payload.new.appointment_at) >= new Date()) {
          setAppointments(prev => [...prev, payload.new as Appointment].sort((a, b) => new Date(a.appointment_at).getTime() - new Date(b.appointment_at).getTime()).slice(0, 3))
        }
      })
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED")
      })

    return () => { supabase.removeChannel(channel) }
  }, [circleId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function logMed(medId: string) {
    setTodayLogs(prev => [...prev, { id: "temp", medication_id: medId, taken_by: currentUser, taken_at: new Date().toISOString(), notes: null }])
    setLoggers(prev => ({ ...prev, [medId]: { id: currentUser, full_name: "You", phone: null, created_at: "" } }))
    toast.success("Logged ✓")
    const { error } = await supabase.from("medication_logs").insert({ medication_id: medId, taken_by: currentUser })
    if (error) {
      toast.error("Could not log medication")
      setTodayLogs(prev => prev.filter(l => !(l.medication_id === medId && l.id === "temp")))
      setLoggers(prev => { const n = { ...prev }; delete n[medId]; return n })
    }
  }

  if (loading) return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1,2,3,4].map(i => <Skeleton key={i} className="h-48 rounded-xl" />)}
      </div>
    </div>
  )

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">{recipientName ? `${recipientName}'s Circle` : "Dashboard"}</h1>
          <p className="text-stone-500 text-sm">{format(new Date(), "EEEE, MMMM d")}</p>
        </div>
        <div className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-full ${live ? "bg-teal-50 text-teal-600" : "bg-stone-100 text-stone-400"}`}>
          <Wifi className="w-3 h-3" />
          {live ? "Live" : "Connecting…"}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Medications */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Today&apos;s Medications</CardTitle>
            <Link href={`/circle/${circleId}/medications`} className="text-xs text-teal-600 flex items-center gap-0.5">View all <ArrowRight className="w-3 h-3" /></Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {meds.length === 0 && (
              <p className="text-sm text-stone-400 py-4 text-center">No medications yet. <Link href={`/circle/${circleId}/medications`} className="text-teal-600">Add one →</Link></p>
            )}
            {meds.map(med => {
              const logged = todayLogs.some(l => l.medication_id === med.id)
              const logger = loggers[med.id]
              return (
                <div key={med.id} className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${logged ? "bg-teal-50" : "hover:bg-stone-50"}`}>
                  <button onClick={() => !logged && logMed(med.id)} className="flex-shrink-0">
                    {logged ? <CheckCircle2 className="w-5 h-5 text-teal-600" /> : <Circle className="w-5 h-5 text-stone-300" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${logged ? "text-teal-700" : "text-stone-700"}`}>
                      {med.name} {med.dosage && <span className="text-stone-400 font-normal">· {med.dosage}</span>}
                    </p>
                    {logged && logger && <p className="text-xs text-teal-600">Logged by {logger.full_name}</p>}
                  </div>
                  {!logged && (
                    <Button size="sm" variant="outline" className="text-xs h-7 shrink-0" onClick={() => logMed(med.id)}>
                      Mark taken
                    </Button>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Appointments */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Upcoming Appointments</CardTitle>
            <Link href={`/circle/${circleId}/calendar`} className="text-xs text-teal-600 flex items-center gap-0.5">View all <ArrowRight className="w-3 h-3" /></Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {appointments.length === 0 && (
              <p className="text-sm text-stone-400 py-4 text-center">No appointments yet. <Link href={`/circle/${circleId}/calendar`} className="text-teal-600">Add one →</Link></p>
            )}
            {appointments.map(appt => (
              <div key={appt.id} className="border-l-2 border-teal-200 pl-3">
                <p className="text-sm font-medium text-stone-700">{appt.title}</p>
                <p className="text-xs text-stone-400">{relativeDate(appt.appointment_at)}{appt.location && ` · ${appt.location}`}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Tasks */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Open Tasks</CardTitle>
            <Link href={`/circle/${circleId}/tasks`} className="text-xs text-teal-600 flex items-center gap-0.5">View all <ArrowRight className="w-3 h-3" /></Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {tasks.length === 0 && (
              <p className="text-sm text-stone-400 py-4 text-center">No open tasks. <Link href={`/circle/${circleId}/tasks`} className="text-teal-600">Add one →</Link></p>
            )}
            {[...tasks].sort((a, b) => (a.assigned_to === currentUser ? -1 : b.assigned_to === currentUser ? 1 : 0)).slice(0, 5).map(task => (
              <div key={task.id} className={`flex items-center gap-2 p-2 rounded-lg ${task.assigned_to === currentUser ? "bg-amber-50 border border-amber-100" : ""}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-700 truncate">{task.title}</p>
                  {task.due_date && <p className="text-xs text-stone-400">{format(new Date(task.due_date), "MMM d")}</p>}
                </div>
                {task.assignee && <InitialsAvatar name={(task.assignee as Profile).full_name} size="sm" />}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Updates */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Latest Updates</CardTitle>
            <Link href={`/circle/${circleId}/updates`} className="text-xs text-teal-600 flex items-center gap-0.5">View all <ArrowRight className="w-3 h-3" /></Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {updates.length === 0 && (
              <p className="text-sm text-stone-400 py-4 text-center">No updates yet. <Link href={`/circle/${circleId}/updates`} className="text-teal-600">Post one →</Link></p>
            )}
            {updates.map(u => (
              <div key={u.id} className="flex gap-2.5">
                <InitialsAvatar name={u.profiles?.full_name ?? "?"} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-stone-400">{u.profiles?.full_name} · {formatDistanceToNow(new Date(u.created_at), { addSuffix: true })}</p>
                  <p className="text-sm text-stone-700 line-clamp-2">{u.content}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
