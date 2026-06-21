import { redirect } from "next/navigation"
import Link from "next/link"
import { Heart, LogOut, RefreshCw } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { CircleNav, DesktopNav } from "@/components/CircleNav"

export default async function CircleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: circle } = await supabase
    .from("circles")
    .select("name, recipient_name")
    .eq("id", id)
    .single()

  const { data: membership } = await supabase
    .from("circle_members")
    .select("id")
    .eq("circle_id", id)
    .eq("user_id", user.id)
    .single()

  if (!membership) redirect("/circles")

  return (
    <div className="flex min-h-screen">
      <DesktopNav circleId={id} recipientName={circle?.recipient_name ?? ""} />
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="flex items-center justify-between px-4 md:px-6 py-3 border-b border-stone-200 bg-white sticky top-0 z-40">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-teal-600 fill-teal-600" />
            <span className="font-semibold text-stone-800">{circle?.name ?? "FamilyLoop"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/circles" className="text-stone-400 hover:text-stone-600 transition-colors p-1" title="Switch circle">
              <RefreshCw className="w-4 h-4" />
            </Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className="text-stone-400 hover:text-stone-600 transition-colors p-1" title="Sign out">
                <LogOut className="w-4 h-4" />
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 px-4 md:px-6 py-6 pb-24 md:pb-6">
          {children}
        </main>
      </div>
      <CircleNav circleId={id} />
    </div>
  )
}
