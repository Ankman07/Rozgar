// Map form field names to the column names the Django views expect.
export const toLaborerPayload = (form) => ({
  name: form.name,
  age: form.age,
  gender: form.gender,
  contact: form.contact,
  aadhaar: form.aadhaar,
  education: form.education,
  skill: form.skills,
  current_location: form.currentLocation,
  language: form.language,
});

export const toContractorPayload = (form) => ({
  company_name: form.companyName,
  buisness_type: form.businessType, // spelling matches the Supabase column / Django view
  contact_details: form.contactDetails,
  pan: form.pan,
  job_posting: form.jobPosting,
  operational_location: form.operationalLocation,
});
