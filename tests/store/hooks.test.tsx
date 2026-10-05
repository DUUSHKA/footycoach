import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { useProfile } from "@/lib/store/hooks";
import { createStore, openDb } from "@/lib/store/store";

it("useProfile loads and saves", async () => {
  const storeP = openDb("hooks-test").then(createStore);
  const { result } = renderHook(() => useProfile(storeP));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.profile).toBeUndefined();
  await act(async () => {
    await result.current.save({ name: "K", foot: "left", level: "elite", units: "imperial", proGender: "female" });
  });
  expect(result.current.profile?.name).toBe("K");
  expect(result.current.profile?.id).toBe("profile");
});
