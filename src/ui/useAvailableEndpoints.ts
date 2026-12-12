import { useQuery } from "@tanstack/react-query";
import { availableEndpoints } from "../api/endpoints";
import { useApiClient } from "./ApiClientContext";

export function useAvailableEndpoints() {
  const client = useApiClient();
  return useQuery({
    queryKey: ["endpoints"],
    queryFn: async () => {
      const result = await client.get<{ endpoints: Array<{ name: string }> }>("/v1/endpoints");
      if (!result.ok) throw new Error(result.error.message);
      return availableEndpoints(result.data.endpoints.map((e) => e.name));
    },
    staleTime: Infinity,
  });
}
