import agentApi from "@/lib/axios/agent";

// =========================================================
// Amenity
// =========================================================
export const loadAmenityAll = async (dictionaryId) => {
  const response = await agentApi.get(`/core/amenity/all`);

  return response.data;
};
