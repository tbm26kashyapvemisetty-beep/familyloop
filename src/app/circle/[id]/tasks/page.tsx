"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { InitialsAvatar } from "@/components/InitialsAvatar"
import { createClient } from "@/lib/supabase/client"
import type { Task, Profile } from "@/types/database"

export default function TasksPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()
  const [tasks, setTasks] = useState<(Task & { assignee?: Profile })[]>([])
  const [members, setMembers] = useState<Profile[]>([])
  const [currentUser, setCurrentUser] = useState("")
  const [filter, setFilter] = useState<"all" | "open" | "done">("open")
  const [assigneeFilter, setAssigneeFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: "", description: "", assigned_to: "", due_date: "" })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)
    const [{ data: taskData }, { data: memberData }] = await Promise.all([
      supabase.from("tasks").select("*, assignee:profiles!assigned_to(*)").eq("circle_id", circleId).order("created_at", { ascending: false }),
      supabase.from("circle_members").select("profiles(*)").eq("circle_id", circleId),
    ])
    setTasks(taskData ?? [])
    setMembers((memberData ?? []).map(m => m.profiles as unknown as Profile).filter(Boolean))
    setLoading(false)
  }, [circleId, supabase])

  useEffect(() => { load() }, [load])

  async function toggleStatus(task: Task) {
    const newStatus = task.status === "open" ? "done" : "open"
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t))
    toast.success(newStatus === "done" ? "Task marked done ✓" : "Task reopened")
    const { error } = await supabase.from("tasks").update({ status: newStatus }).eq("id", task.id)
    if (error) {
      toast.error("Could not update task")
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: task.status } : t))
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const { error } = await supabase.from("tasks").insert({
      circle_id: circleId,
      title: form.title,
      description: form.description || null,
      assigned_to: form.assigned_to || null,
      due_date: form.due_date || null,
      created_by: currentUser,
    })
    setSaving(false)
    if (error) { toast.error("Could not create task"); return }
    toast.success("Task created")
    setForm({ title: "", description: "", assigned_to: "", due_date: "" })
    setOpen(false)
    load()
  }

  const filtered = tasks.filter(t => {
    if (filter !== "all" && t.status !== filter) return false
    if (assigneeFilter !== "all" && t.assigned_to !== assigneeFilter) return false
    return true
  })

  if (loading) return <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-stone-800">Tasks</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white gap-1"><Plus className="w-4 h-4" /> New task</Button>} />
          <DialogContent>
            <DialogHeader><DialogTitle>New task</DialogTitle></DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-2">
              <div className="space-y-1.5">
                <Label>Title *</Label>
                <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Assign to</Label>
                  <select value={form.assigned_to} onChange={e => setForm(f => ({ ...f, assigned_to: e.target.value }))} className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
                    <option value="">Anyone</option>
                    {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Due date</Label>
                  <Input type="date" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} />
                </div>
              </div>
              <Button type="submit" disabled={saving} className="w-full bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? "Creating…" : "Create task"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        {(["all", "open", "done"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${filter === f ? "bg-teal-600 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
        <select value={assigneeFilter} onChange={e => setAssigneeFilter(e.target.value)} className="ml-auto h-8 rounded-full border border-stone-200 px-3 text-sm bg-white text-stone-600">
          <option value="all">All members</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 text-stone-400">
          <p className="mb-2">No tasks here yet.</p>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add a task</Button>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map(task => (
          <div key={task.id} className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${task.status === "done" ? "bg-stone-50 border-stone-100" : "bg-white border-stone-200"}`}>
            <button onClick={() => toggleStatus(task)} className="mt-0.5 flex-shrink-0">
              <Badge variant={task.status === "done" ? "secondary" : "default"} className={`cursor-pointer ${task.status === "open" ? "bg-amber-100 text-amber-700 hover:bg-amber-200" : ""}`}>
                {task.status}
              </Badge>
            </button>
            <div className="flex-1 min-w-0">
              <p className={`font-medium text-sm ${task.status === "done" ? "line-through text-stone-400" : "text-stone-700"}`}>{task.title}</p>
              {task.description && <p className="text-xs text-stone-400 mt-0.5 line-clamp-2">{task.description}</p>}
              {task.due_date && <p className="text-xs text-stone-400 mt-0.5">Due {format(new Date(task.due_date), "MMM d")}</p>}
            </div>
            {task.assignee && (
              <div className="flex items-center gap-1.5 shrink-0">
                <InitialsAvatar name={task.assignee.full_name} size="sm" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
