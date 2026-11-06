// Pick only the signup form fields that belong to each API resource.
// The names match the Mongoose schemas in backend/src/models.
const pick = (form, keys) => Object.fromEntries(keys.map((key) => [key, form[key]]));

export const toLaborerPayload = (form) =>
  pick(form, ['name', 'age', 'gender', 'contact', 'aadhaar', 'education', 'skills', 'currentLocation', 'language']);

export const toContractorPayload = (form) =>
  pick(form, ['companyName', 'businessType', 'contactDetails', 'pan', 'jobPosting', 'operationalLocation']);
