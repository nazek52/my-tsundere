"use client";

import dynamic from "next/dynamic";

// Состояние живёт в localStorage, поэтому приложение рендерится только в браузере.
const Companion = dynamic(() => import("./Companion"), {
  ssr: false,
  loading: () => <div className="flex h-dvh items-center justify-center text-slate-400">…</div>,
});

export default function ClientRoot() {
  return <Companion />;
}
