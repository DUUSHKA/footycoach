"use client";

import { useEffect, useState } from "react";
import { getStore, type Store } from "@/lib/store/store";

/** Resolves the store promise after mount, so getStore() never runs during server rendering. */
export function useStoreP(injected?: Promise<Store>): Promise<Store> | undefined {
  const [storeP, setStoreP] = useState(injected);
  useEffect(() => {
    if (!injected) setStoreP(getStore());
  }, [injected]);
  return storeP;
}
