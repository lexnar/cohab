"use client";

import { useEffect } from "react";
import { noteIfInApp } from "@/lib/in-app";

// Remembers (per device) that CoHab is running inside its Android app.
export function InAppNote() {
  useEffect(() => noteIfInApp(), []);
  return null;
}
