"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { v4 as uuidv4 } from "uuid";
import { fetchChats, type ChatSummary } from "@/lib/api";
import { cn } from "@/lib/cn";

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  const activeId = pathname?.startsWith("/chat/") ? pathname.slice("/chat/".length) : "";

  const refresh = useCallback(() => {
    fetchChats().then(setChats);
  }, []);

  // Sync theme state with the class the inline script already applied.
  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  // Refetch on navigation and whenever a chat changes (e.g. title generated).
  useEffect(() => {
    refresh();
    const handler = () => refresh();
    window.addEventListener("chats-updated", handler);
    return () => window.removeEventListener("chats-updated", handler);
  }, [pathname, refresh]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  const newChat = () => router.push(`/chat/${uuidv4()}`);

  return (
    <aside className="w-64 flex-shrink-0 flex flex-col h-screen border-r border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-950">
      <div className="p-3">
        <button
          type="button"
          onClick={newChat}
          className="w-full flex items-center gap-2 rounded-lg border border-gray-200 dark:border-neutral-700 px-3 py-2 text-sm font-medium text-gray-800 dark:text-neutral-100 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
        >
          <span className="text-base leading-none">+</span> New chat
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
        {chats.length === 0 && (
          <p className="px-3 py-2 text-xs text-gray-400 dark:text-neutral-500">
            No chats yet
          </p>
        )}
        {chats.map((c) => (
          <Link
            key={c.id}
            href={`/chat/${c.id}`}
            className={cn(
              "block truncate rounded-lg px-3 py-2 text-sm transition-colors",
              c.id === activeId
                ? "bg-gray-200 dark:bg-neutral-800 text-gray-900 dark:text-neutral-100 font-medium"
                : "text-gray-600 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-neutral-800"
            )}
            title={c.title ?? "Untitled chat"}
          >
            {c.title?.trim() || "Untitled chat"}
          </Link>
        ))}
      </nav>

      <div className="border-t border-gray-200 dark:border-neutral-800 p-3">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 dark:text-neutral-400 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors"
        >
          {/* Render a stable label until mounted to avoid hydration mismatch */}
          {!mounted ? (
            <span>Theme</span>
          ) : isDark ? (
            <>
              <SunIcon /> Light mode
            </>
          ) : (
            <>
              <MoonIcon /> Dark mode
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}
