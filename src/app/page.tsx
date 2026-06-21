import Link from "next/link"
import { Heart, CheckSquare, Pill, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white">
        <div className="flex items-center gap-2">
          <Heart className="w-5 h-5 text-teal-600 fill-teal-600" />
          <span className="font-semibold text-lg text-stone-800">FamilyLoop</span>
        </div>
        <div className="flex gap-3">
          <Link href="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
          <Link href="/signup"><Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white">Get started</Button></Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="max-w-xl">
          <span className="inline-block bg-teal-50 text-teal-700 text-sm font-medium px-3 py-1 rounded-full mb-6">
            Private. Simple. For family.
          </span>
          <h1 className="text-4xl md:text-5xl font-bold text-stone-900 leading-tight mb-5">
            Stop losing track of who&apos;s doing what for&nbsp;Mom.
          </h1>
          <p className="text-lg text-stone-500 mb-8 leading-relaxed">
            FamilyLoop keeps your whole family on the same page — appointments, medications, tasks, and updates, all in one private place.
          </p>
          <Link href="/signup">
            <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white px-8">
              Get started free
            </Button>
          </Link>
          <p className="text-sm text-stone-400 mt-3">No credit card required.</p>
        </div>
      </main>

      <section className="bg-white border-t border-stone-200 py-16 px-6">
        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
          {[
            { icon: CheckSquare, title: "Shared Tasks", body: "Assign who picks up the prescription, who calls the insurance, who handles the appointment." },
            { icon: Pill, title: "Medication Tracking", body: "Log medications with one tap. Everyone can see what's been taken and when." },
            { icon: MessageSquare, title: "Family Updates", body: "Post updates from the hospital room. No more 10-person group texts getting buried." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center">
                <Icon className="w-5 h-5 text-teal-600" />
              </div>
              <h3 className="font-semibold text-stone-800">{title}</h3>
              <p className="text-sm text-stone-500 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="py-6 text-center text-xs text-stone-400 border-t border-stone-100">
        Made with care for families everywhere.
      </footer>
    </div>
  )
}
