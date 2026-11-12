// "welding, Masonry ,, welding" -> ["welding", "Masonry", "welding"]. The API lowercases and de-duplicates.
export const splitSkills = (text) =>
  text
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);

// { min: 500, max: 800, period: 'day' } -> "500-800 per day". Returns '' for a job without pay.
export const formatPay = (pay) => {
  if (!pay) return '';
  const range = pay.min === pay.max ? `${pay.min}` : `${pay.min}-${pay.max}`;
  return `${range} per ${pay.period}`;
};
