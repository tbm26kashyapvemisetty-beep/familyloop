"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { Copy, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InitialsAvatar } from "@/components/InitialsAvatar"
import { createClient } from "@/lib/supabase/client"
import type { CircleMember, Profile } from "@/types/database"

export default function MembersPage() {
  const { id: circleId } = useParams<{ id: string }>()
  const supabase = createClient()
  const [members, setMembers] = useState<(CircleMember & { profiles?: Profile })[]>([])
  const [inviteCode, setInviteCode] = useState("")
  const [currentUser, setCurrentUser] = useState("")
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) setCurrentUser(user.id)

    const [{ data: memberData }, { data: circle }] = await Promise.all([
      supabase.from("circle_members").select("*, profiles(*)").eq("circle_id", circleId),
      supabase.from("circles").select("invite_code").eq("id", circleId).single(),
    ])

    const members = memberData ?? []
    setMembers(members)
    setInviteCode(circle?.invite_code ?? "")
    const me = members.find(m => m.user_id === user?.id)
    setIsAdmin(me?.role === "admin")
    setLoading(false)
  }, [circleId, supabase])

  useEffect(() => { load() }, [load])

  async function handleRemove() {
    if (!removeTarget) return
    setRemoving(true)
    const { error } = await supabase.from("circle_members").delete().eq("circle_id", circleId).eq("user_id", removeTarget)
    setRemoving(false)
    setRemoveTarget(null)
    if (error) { toast.error("Could not remove member"); return }
    toast.success("Member removed")
    load()
  }

  function copyCode() {
    navigator.clipboard.writeText(inviteCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success("Invite code copied!")
  }

  if (loading) return <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-stone-800">Members</h1>

      {isAdmin && (
        <div className="bg-teal-50 border border-teal-100 rounded-xl p-4">
          <p className="text-sm font-medium text-teal-700 mb-2">Invite code</p>
          <div className="flex items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-widest text-teal-800">{inviteCode}</span>
            <Button size="sm" variant="outline" onClick={copyCode} className="gap-1.5">
              {copied ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied!" : "Copy"}
            </Button>
          </div>
          <p className="text-xs text-teal-600 mt-2">Share this code with family members so they can join.</p>
        </div>
      )}

      <div className="space-y-2">
        {members.map(member => {
          const profile = member.profiles as Profile
          if (!profile) return null
          const isSelf = member.user_id === currentUser
          return (
            <div key={member.id} className="flex items-center gap-3 bg-white border border-stone-200 rounded-xl p-3">
              <InitialsAvatar name={profile.full_name} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-stone-800 text-sm">{profile.full_name}{isSelf && <span className="text-stone-400 font-normal"> (you)</span>}</p>
                  <Badge variant={member.role === "admin" ? "default" : "secondary"} className={member.role === "admin" ? "bg-teal-100 text-teal-700 hover:bg-teal-100 text-xs" : "text-xs"}>
                    {member.role}
                  </Badge>
                </div>
                <p className="text-xs text-stone-400">Joined {format(new Date(member.joined_at), "MMM d, yyyy")}</p>
              </div>
              {isAdmin && !isSelf && member.role !== "admin" && (
                <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-600 hover:bg-red-50 text-xs" onClick={() => setRemoveTarget(member.user_id)}>
                  Remove
                </Button>
              )}
            </div>
          )
        })}
      </div>

      <Dialog open={!!removeTarget} onOpenChange={v => !v && setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Remove member?</DialogTitle></DialogHeader>
          <p className="text-sm text-stone-500">They will lose access to this circle immediately. This cannot be undone.</p>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" className="flex-1" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button disabled={removing} onClick={handleRemove} className="flex-1 bg-red-500 hover:bg-red-600 text-white">
              {removing ? "Removing…" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
