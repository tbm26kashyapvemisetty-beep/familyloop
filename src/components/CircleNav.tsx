"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, CheckSquare, Calendar, Pill, MessageSquare, Users } from "lucide-react"

const tabs = [
  { href: "dashboard", label: "Home", icon: Home },
  { href: "tasks", label: "Tasks", icon: CheckSquare },
  { href: "calendar", label: "Calendar", icon: Calendar },
  { href: "medications", label: "Meds", icon: Pill },
  { href: "updates", label: "Updates", icon: MessageSquare },
  { href: "members", label: "Members", icon: Users },
]

export function CircleNav({ circleId }: { circleId: string }) {
  const pathname = usePathname()

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-stone-200 z-50 md:hidden">
      <div className="flex">
        {tabs.map(({ href, label, icon: Icon }) => {
          const fullPath = `/circle/${circleId}/${href}`
          const active = pathname === fullPath
          return (
            <Link
              key={href}
              href={fullPath}
              className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-xs transition-colors ${
                active ? "text-teal-600" : "text-stone-400"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

export function DesktopNav({ circleId, recipientName }: { circleId: string; recipientName: string }) {
  const pathname = usePathname()
  return (
    <aside className="hidden md:flex flex-col w-56 min-h-screen border-r border-stone-200 bg-white px-3 py-6 gap-1">
      <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider px-3 mb-3">{recipientName}&apos;s Circle</p>
      {tabs.map(({ href, label, icon: Icon }) => {
        const fullPath = `/circle/${circleId}/${href}`
        const active = pathname === fullPath
        return (
          <Link
            key={href}
            href={fullPath}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              active ? "bg-teal-50 text-teal-700" : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </Link>
        )
      })}
    </aside>
  )
}
