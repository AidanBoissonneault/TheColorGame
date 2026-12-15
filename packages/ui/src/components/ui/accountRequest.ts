import { termsVersion } from "@byaidan/sdk/contracts";

export async function request(path: string, data?: object, accepted = false) {
  const response = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accepted && { "x-accept-terms": termsVersion }),
          },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.message || result.error || "Please try again.");
  return result;
}

