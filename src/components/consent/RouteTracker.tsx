"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { pushVirtualPageView } from "@/lib/consent";

/**
 * Pushes `virtual_page_view` on client-side navigations only. The first load is skipped on purpose: the container
 * already fires PageView there (Initialization trigger), so pushing here too would count it twice.
 * Must be rendered inside <Suspense> (usePathname with cacheComponents).
 */
export function RouteTracker({ language }: { language: string }) {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (previous.current === null) {
      previous.current = pathname;
      return;
    }
    if (previous.current === pathname) return;
    previous.current = pathname;
    // wait a tick so Next has updated document.title for the new route
    const id = window.setTimeout(() => pushVirtualPageView(language), 60);
    return () => window.clearTimeout(id);
  }, [pathname, language]);

  return null;
}
