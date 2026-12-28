// Turns the district file into the two lookups the pages need: a district by its code, and the districts of a state.
export const indexDistricts = ({ states, districts }) => {
  const stateNames = new Map(states.map((state) => [state.code, state.name]));
  const byCode = new Map(districts.map((district) => [district.code, { ...district, stateName: stateNames.get(district.state) }]));
  const byState = new Map(states.map((state) => [state.code, []]));
  for (const { code, name, state } of [...districts].sort((a, b) => a.name.localeCompare(b.name))) {
    byState.get(state).push({ value: code, label: name });
  }
  return { byCode, byState, states: states.map(({ code, name }) => ({ value: code, label: name })) };
};

// "Hinjewadi, Pune, Maharashtra", or "Pune, Maharashtra" without an area. `index` is null until the list has loaded.
// Records from before districts existed have only the text, and that is shown as it was typed.
export const placeName = (index, districtCode, area) => {
  const typed = area?.trim() ?? '';
  const district = index?.byCode.get(districtCode);
  if (!district) return typed;
  const name = `${district.name}, ${district.stateName}`;
  // Someone who types the district again as the area should not produce "Pune, Pune, Maharashtra".
  return typed && typed.toLowerCase() !== district.name.toLowerCase() ? `${typed}, ${name}` : name;
};
