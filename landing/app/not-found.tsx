"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Any unknown URL goes straight back to the landing page:
// the meta refresh covers the no-JS case, the router covers the rest.
export default function NotFound() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/");
  }, [router]);

  return <meta httpEquiv="refresh" content="0;url=/" />;
}
