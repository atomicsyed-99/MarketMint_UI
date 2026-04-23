"use client";

import Link from "next/link";
import { v4 as uuidv4 } from "uuid";

export default function Header() {
  return (
    <header className="border-b border-gray-100 px-4 py-3 flex items-center justify-between">
      <Link href={`/chat/${uuidv4()}`} className="font-semibold text-gray-900 text-sm hover:text-gray-600 transition-colors">
        + New chat
      </Link>
    </header>
  );
}
