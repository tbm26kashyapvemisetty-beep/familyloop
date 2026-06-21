"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { InitialsAvatar } from "@/components/InitialsAvatar"
import { createClient } from "@/lib/supabase/client"
import type { Update, Profile } from "@/types/database"

export default function UpdatesPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()
  const [updates, setUpdates] = useState<(Update & { profiles?: Profile })[]>([])
  const [recipientName, setRecipientName] = useState("")
  const [currentUser, setCurrentUser] = useState("")
  const [content, setContent] = useState("")
  const [loading, setLoading] = useState(true)
  const [posting, setPosting] = useState(false)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)
    const [{ data: circle }, { data: updatesData }] = await Promise.all([
      supabase.from("circles").select("recipient_name").eq("id", circleId).single(),
      supabase.from("updates").select("*, profiles(*)").eq("circle_id", circleId).order("created_at", { ascending: false }),
    ])
    setRecipientName(circle?.recipient_name ?? "")
    setUpdates(updatesData ?? [])
    setLoading(false)
  }, [circleId, supabase])

  useEffect(() => { load() }, [load])

  async function handlePost(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim()) return
    const tempUpdate = {
      id: "temp-" + Date.now(),
      circle_id: circleId,
      author_id: currentUser,
      content: content.trim(),
      created_at: new Date().toISOString(),
      profiles: { id: currentUser, full_name: "You", phone: null, created_at: "" },
    }
    setUpdates(prev => [tempUpdate, ...prev])
    setContent("")
    const { error, data } = await supabase.from("updates").insert({ circle_id: circleId, author_id: currentUser, content: tempUpdate.content }).select("*, profiles(*)").single()
    if (error) {
      toast.error("Could not post update")
      setUpdates(prev => prev.filter(u => u.id !== tempUpdate.id))
      setContent(tempUpdate.content)
    } else {
      setUpdates(prev => prev.map(u => u.id === tempUpdate.id ? data : u))
    }
  }

  if (loading) return <div className="space-y-4">{[1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-stone-800">Updates</h1>

      <form onSubmit={handlePost} className="space-y-2">
        <Textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder={`What's happening with ${recipientName || "your loved one"}?`}
          rows={3}
          className="resize-none"
        />
        <div className="flex justify-end">
          <Button type="submit" disabled={posting || !content.trim()} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white">
            {posting ? "Posting…" : "Post update"}
          </Button>
        </div>
      </form>

      {updates.length === 0 && (
        <div className="text-center py-12 text-stone-400">
          <p>No updates yet. Share something with the family.</p>
        </div>
      )}

      <div className="space-y-4">
        {updates.map(u => (
          <div key={u.id} className="flex gap-3 bg-white border border-stone-200 rounded-xl p-4">
            <InitialsAvatar name={u.profiles?.full_name ?? "?"} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-medium text-stone-700">{u.profiles?.full_name}</span>
                <span className="text-xs text-stone-400">{formatDistanceToNow(new Date(u.created_at), { addSuffix: true })}</span>
              </div>
              <p className="text-sm text-stone-600 whitespace-pre-wrap">{u.content}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
