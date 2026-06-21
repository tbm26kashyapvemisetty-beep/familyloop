"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Heart, Copy, Check } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { createClient } from "@/lib/supabase/client"

export default function OnboardingPage() {
  const router = useRouter()
  const supabase = createClient()

  const [circleName, setCircleName] = useState("")
  const [recipientName, setRecipientName] = useState("")
  const [inviteCode, setInviteCode] = useState("")
  const [preview, setPreview] = useState<{ id: string; name: string; recipient_name: string } | null>(null)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [copied, setCopied] = useState(false)

  // Created circle — show invite code screen
  const [createdCircle, setCreatedCircle] = useState<{ id: string; name: string; invite_code: string } | null>(null)

  // Ensure profile exists for this user
  async function ensureProfile(userId: string) {
    const { data: existing } = await supabase.from("profiles").select("id").eq("id", userId).single()
    if (existing) return true
    // Profile missing — create a minimal one from auth metadata
    const { data: { user } } = await supabase.auth.getUser()
    const name = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "User"
    const { error } = await supabase.from("profiles").upsert({ id: userId, full_name: name })
    return !error
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push("/login"); return }

    await ensureProfile(user.id)

    const { data: circle, error } = await supabase
      .from("circles")
      .insert({ name: circleName, recipient_name: recipientName, created_by: user.id })
      .select()
      .single()

    if (error || !circle) {
      toast.error(`Could not create circle: ${error?.message ?? "unknown error"}`)
      setCreating(false)
      return
    }

    await supabase.from("circle_members").insert({ circle_id: circle.id, user_id: user.id, role: "admin" })
    setCreatedCircle({ id: circle.id, name: circle.name, invite_code: circle.invite_code })
    setCreating(false)
  }

  function copyCode() {
    if (!createdCircle) return
    navigator.clipboard.writeText(createdCircle.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success("Invite code copied!")
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault()
    setLookingUp(true)
    const { data } = await supabase
      .from("circles")
      .select("id, name, recipient_name")
      .eq("invite_code", inviteCode.trim().toUpperCase())
      .single()
    setLookingUp(false)
    if (!data) {
      toast.error("That invite code doesn't match any circle. Double-check and try again.")
      return
    }
    setPreview(data)
  }

  async function handleJoin() {
    if (!preview) return
    setJoining(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push("/login"); return }

    await ensureProfile(user.id)

    const { error } = await supabase.from("circle_members").insert({ circle_id: preview.id, user_id: user.id, role: "member" })
    if (error) {
      toast.error("Could not join circle. You may already be a member.")
      setJoining(false)
      return
    }
    toast.success(`Joined ${preview.name}!`)
    router.push(`/circle/${preview.id}/dashboard`)
  }

  // Show invite code screen after circle creation
  if (createdCircle) {
    return (
      <div className="min-h-screen bg-stone-50 px-4 py-12 flex flex-col items-center">
        <div className="flex items-center gap-2 mb-10">
          <Heart className="w-6 h-6 text-teal-600 fill-teal-600" />
          <span className="font-bold text-xl text-stone-800">FamilyLoop</span>
        </div>
        <div className="w-full max-w-md">
          <Card className="border-stone-200 shadow-sm text-center">
            <CardHeader>
              <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center mx-auto mb-2">
                <Heart className="w-6 h-6 text-teal-600 fill-teal-600" />
              </div>
              <CardTitle className="text-xl">"{createdCircle.name}" is ready!</CardTitle>
              <CardDescription>Share this invite code with family members so they can join.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="bg-teal-50 border border-teal-100 rounded-xl p-5">
                <p className="text-xs text-teal-600 font-medium mb-2 uppercase tracking-wider">Invite Code</p>
                <p className="font-mono text-4xl font-bold tracking-widest text-teal-800 mb-3">{createdCircle.invite_code}</p>
                <Button variant="outline" size="sm" onClick={copyCode} className="gap-2">
                  {copied ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied!" : "Copy code"}
                </Button>
              </div>
              <p className="text-xs text-stone-400">Family members go to FamilyLoop → Join a circle → enter this code.</p>
              <Button
                className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                onClick={() => router.push(`/circle/${createdCircle.id}/dashboard`)}
              >
                Go to your circle →
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-12">
      <div className="flex justify-center mb-10">
        <div className="flex items-center gap-2">
          <Heart className="w-6 h-6 text-teal-600 fill-teal-600" />
          <span className="font-bold text-xl text-stone-800">FamilyLoop</span>
        </div>
      </div>
      <h1 className="text-2xl font-bold text-center text-stone-800 mb-2">Get started</h1>
      <p className="text-center text-stone-500 mb-8">Create a new circle or join an existing one.</p>

      <div className="max-w-2xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Create */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Create a circle</CardTitle>
            <CardDescription>Start a new care circle. You'll get an invite code to share with family.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="circleName">Circle name</Label>
                <Input id="circleName" value={circleName} onChange={e => setCircleName(e.target.value)} required placeholder="e.g. Mom's Care" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="recipient">Loved one's name</Label>
                <Input id="recipient" value={recipientName} onChange={e => setRecipientName(e.target.value)} required placeholder="e.g. Shalini" />
              </div>
              <Button type="submit" disabled={creating} className="w-full bg-teal-600 hover:bg-teal-700 text-white">
                {creating ? "Creating…" : "Create circle"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Join */}
        <Card className="border-stone-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Join a circle</CardTitle>
            <CardDescription>Enter the invite code a family member shared with you.</CardDescription>
          </CardHeader>
          <CardContent>
            {!preview ? (
              <form onSubmit={handleLookup} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="inviteCode">Invite code</Label>
                  <Input id="inviteCode" value={inviteCode} onChange={e => setInviteCode(e.target.value)} required placeholder="e.g. A3XK9F" className="uppercase tracking-widest font-mono" maxLength={6} />
                </div>
                <Button type="submit" disabled={lookingUp} variant="outline" className="w-full">
                  {lookingUp ? "Looking up…" : "Find circle"}
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="bg-teal-50 rounded-lg p-4 text-center">
                  <p className="text-xs text-teal-600 font-medium mb-1">You're about to join</p>
                  <p className="font-bold text-stone-800 text-lg">{preview.name}</p>
                  <p className="text-sm text-stone-500">{preview.recipient_name}'s care circle</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setPreview(null)}>Back</Button>
                  <Button disabled={joining} onClick={handleJoin} className="flex-1 bg-teal-600 hover:bg-teal-700 text-white">
                    {joining ? "Joining…" : "Join circle"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
