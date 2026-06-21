import { redirect } from "next/navigation"
import Link from "next/link"
import { Heart } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default async function CirclesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: memberships } = await supabase
    .from("circle_members")
    .select("role, circles(id, name, recipient_name)")
    .eq("user_id", user.id)

  const circles = (memberships ?? []).map(m => ({
    role: m.role as string,
    ...(m.circles as unknown as { id: string; name: string; recipient_name: string }),
  }))

  if (circles.length === 0) redirect("/onboarding")
  if (circles.length === 1) redirect(`/circle/${circles[0].id}/dashboard`)

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-12">
      <div className="flex justify-center mb-10">
        <div className="flex items-center gap-2">
          <Heart className="w-6 h-6 text-teal-600 fill-teal-600" />
          <span className="font-bold text-xl text-stone-800">FamilyLoop</span>
        </div>
      </div>
      <div className="max-w-md mx-auto">
        <h1 className="text-2xl font-bold text-stone-800 mb-1">Your circles</h1>
        <p className="text-stone-500 mb-6">Choose which care circle to open.</p>
        <div className="space-y-3">
          {circles.map(c => (
            <Link key={c.id} href={`/circle/${c.id}/dashboard`}>
              <Card className="border-stone-200 shadow-sm hover:border-teal-300 transition-colors cursor-pointer">
                <CardContent className="flex items-center justify-between py-4">
                  <div>
                    <p className="font-semibold text-stone-800">{c.name}</p>
                    <p className="text-sm text-stone-500">{c.recipient_name}&apos;s care circle</p>
                  </div>
                  <Badge variant={c.role === "admin" ? "default" : "secondary"} className={c.role === "admin" ? "bg-teal-100 text-teal-700 hover:bg-teal-100" : ""}>
                    {c.role}
                  </Badge>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        <div className="mt-6 text-center">
          <Link href="/onboarding">
            <Button variant="outline" size="sm">+ Join or create another circle</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
