"use client";

import dynamic from "next/dynamic";

const LiveBusMapInner = dynamic(() => import("./LiveBusMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-72 rounded-2xl bg-slate-200/70 animate-pulse flex items-center justify-center text-sm font-semibold text-slate-500">
      Loading OpenStreetMap Live Tracker...
    </div>
  ),
});

export default LiveBusMapInner;
