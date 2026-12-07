import { useMutation, useQuery } from "@tanstack/react-query";
import { fetchHealth, searchImages } from "./api";
import type { SearchRequest } from "./types";

export function useHealthQuery() {
  return useQuery({
    queryKey: ["astroseek-health"],
    queryFn: fetchHealth,
    retry: false,
    refetchInterval: 4000,
    refetchOnWindowFocus: true,
  });
}

export function useSearchMutation() {
  return useMutation({
    mutationFn: (payload: SearchRequest) => searchImages(payload),
  });
}
