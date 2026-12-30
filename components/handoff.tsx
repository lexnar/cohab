"use client";

import { useEffect } from "react";
import { handToApp } from "@/lib/in-app";

// Any form marked data-handoff="<chore id>" (Done on the washer, Switch to dryer, …) hands the
// countdown to the Android app as it's submitted, so the live countdown shows in the shade.
export function Handoff() {
  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => {
      const id = (e.target as HTMLElement | null)?.closest?.("form")?.getAttribute("data-handoff");
      if (id) handToApp(id);
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);
  return null;
}
