// https://vike.dev/onPageTransitionStart

import { BProgress } from "@bprogress/core";
import type { PageContextClient } from "vike/types";

BProgress.configure({ showSpinner: false });

export async function onPageTransitionStart(_pageContext: Partial<PageContextClient>) {
  BProgress.start();
}
