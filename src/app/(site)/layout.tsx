import { SmoothScroll } from '@/components/ui/smooth-scroll'
import { Navbar } from '@/components/layout/navbar'
import { ChatAssistant } from '@/components/ui/chat-assistant'

/** Chrome for the public portfolio. The admin panel (/admin) has its own layout. */
export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <SmoothScroll>
      <a
        href="#about"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-sm focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-background"
      >
        Skip to content
      </a>
      <Navbar />
      {children}
      <ChatAssistant />
    </SmoothScroll>
  )
}
