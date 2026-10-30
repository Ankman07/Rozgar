// Mock dashboard content, ported from the original static Dashboard page.
// Card types: form, list, table, notifications, text.

export const NAV_ITEMS = [
  { key: 'profile', icon: '👤', laborer: 'Profile', contractor: 'Profile' },
  { key: 'jobs', icon: '💼', laborer: 'Job Search', contractor: 'Job Posting' },
  { key: 'skills', icon: '🎓', laborer: 'Training', contractor: 'Laborer Search' },
  { key: 'applications', icon: '📄', laborer: 'Applications', contractor: 'Application Management' },
  { key: 'saved', icon: '🔖', laborer: 'Saved Jobs', contractor: 'Hiring History' },
  { key: 'notifications', icon: '🔔', laborer: 'Notifications', contractor: 'Notifications' },
];

const AVAILABILITY = [
  { value: 'fulltime', label: 'Full-time' },
  { value: 'parttime', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
];

const searchFilters = (skillId, locationId, availabilityId, submit) => ({
  title: 'Search Filters',
  type: 'form',
  submit,
  fields: [
    { id: skillId, label: 'Skill:', type: 'text' },
    { id: locationId, label: 'Location:', type: 'text' },
    { id: availabilityId, label: 'Availability:', options: AVAILABILITY, placeholder: 'Any' },
  ],
});

export const DASHBOARD_CONTENT = {
  laborer: {
    profile: {
      title: 'Laborer Profile',
      cards: [
        {
          title: 'Personal Information',
          type: 'form',
          submit: 'Update Profile',
          fields: [
            { id: 'name', label: 'Name:', type: 'text', defaultValue: 'John Doe', required: true },
            { id: 'email', label: 'Email:', type: 'email', defaultValue: 'john.doe@example.com', required: true },
            { id: 'phone', label: 'Phone:', type: 'tel', defaultValue: '(123) 456-7890', required: true },
          ],
        },
        {
          title: 'Skills',
          type: 'form',
          submit: 'Add Skill',
          fields: [{ id: 'skills', label: 'Add Skill:', type: 'text' }],
          list: ['Carpentry', 'Plumbing', 'Electrical'],
        },
        {
          title: 'Certifications',
          type: 'form',
          submit: 'Add Certification',
          fields: [
            { id: 'certification', label: 'Certification Name:', type: 'text' },
            { id: 'certDate', label: 'Date Completed:', type: 'date' },
          ],
          list: ['OSHA Safety Certification - 2023-01-15', 'First Aid and CPR - 2022-11-30'],
        },
      ],
    },
    jobs: {
      title: 'Job Search',
      cards: [
        searchFilters('jobSkill', 'jobLocation', 'jobAvailability', 'Search Jobs'),
        {
          title: 'Available Jobs',
          type: 'list',
          items: [
            { text: 'Construction Worker - New York City (Full-time)', actions: ['Apply'] },
            { text: 'Plumber - Los Angeles (Contract)', actions: ['Apply'] },
            { text: 'Electrician - Chicago (Part-time)', actions: ['Apply'] },
          ],
        },
      ],
    },
    skills: {
      title: 'Training and Skill Enhancement',
      cards: [
        {
          title: 'Available Courses',
          type: 'list',
          items: [
            { text: 'Advanced Carpentry Techniques', actions: ['Enroll'] },
            { text: 'Introduction to HVAC Systems', actions: ['Enroll'] },
            { text: 'Workplace Safety Certification', actions: ['Enroll'] },
          ],
        },
        {
          title: 'Government-Sponsored Programs',
          type: 'list',
          items: [
            { text: 'Green Energy Installation Training', actions: ['Apply'] },
            { text: 'Construction Management Fundamentals', actions: ['Apply'] },
          ],
        },
      ],
    },
    applications: {
      title: 'Job Application Tracking',
      cards: [
        {
          title: 'Your Applications',
          type: 'table',
          columns: ['Job Title', 'Company', 'Status', 'Applied Date'],
          rows: [
            { cells: ['Construction Worker', 'ABC Company', 'Pending', '2023-05-01'] },
            { cells: ['Plumber', 'XYZ Plumbing', 'Interviewed', '2023-04-15'] },
            { cells: ['Electrician', 'City Power Co.', 'Rejected', '2023-03-30'] },
          ],
        },
      ],
    },
    saved: {
      title: 'Saved Jobs',
      cards: [
        {
          title: 'Bookmarked Jobs',
          type: 'list',
          items: [
            { text: 'Senior Carpenter - Wood Works Inc.', actions: ['Apply', 'Remove'] },
            { text: 'Maintenance Technician - City Hospital', actions: ['Apply', 'Remove'] },
            { text: 'Construction Site Manager - Big Builder LLC', actions: ['Apply', 'Remove'] },
          ],
        },
      ],
    },
    notifications: {
      title: 'Notifications',
      cards: [
        {
          title: 'Recent Notifications',
          type: 'notifications',
          items: [
            'New job matching your skills: Experienced Carpenter needed in New York City',
            'Your application for Plumber position at XYZ Plumbing has been viewed',
            'Reminder: Complete your Workplace Safety Certification course',
          ],
        },
      ],
    },
  },
  contractor: {
    profile: {
      title: 'Contractor Profile',
      cards: [
        {
          title: 'Business Information',
          type: 'form',
          submit: 'Update Profile',
          fields: [
            { id: 'companyName', label: 'Company Name:', type: 'text', defaultValue: 'Acme Construction Co.', required: true },
            { id: 'businessEmail', label: 'Email:', type: 'email', defaultValue: 'info@acmeconstruction.com', required: true },
            { id: 'businessPhone', label: 'Phone:', type: 'tel', defaultValue: '(987) 654-3210', required: true },
          ],
        },
        {
          title: 'Verification Status',
          type: 'text',
          lines: ['Status: Verified', 'Last Updated: 2023-05-01'],
        },
      ],
    },
    jobs: {
      title: 'Job Posting',
      cards: [
        {
          title: 'Create New Job Listing',
          type: 'form',
          submit: 'Post Job',
          fields: [
            { id: 'jobTitle', label: 'Job Title:', type: 'text', required: true },
            { id: 'jobDescription', label: 'Job Description:', multiline: true, required: true },
            { id: 'jobSkills', label: 'Required Skills (comma-separated):', type: 'text', required: true },
            { id: 'jobPayScale', label: 'Pay Scale:', type: 'text', required: true },
          ],
        },
        {
          title: 'Your Active Job Listings',
          type: 'list',
          items: [
            { text: 'Experienced Carpenter Needed - New York City', actions: ['Edit', 'Close'] },
            { text: 'Plumbing Apprentice - Los Angeles', actions: ['Edit', 'Close'] },
            { text: 'Senior Electrician - Chicago', actions: ['Edit', 'Close'] },
          ],
        },
      ],
    },
    skills: {
      title: 'Laborer Search',
      cards: [
        searchFilters('laborerSkill', 'laborerLocation', 'laborerAvailability', 'Search Laborers'),
        {
          title: 'Search Results',
          type: 'list',
          items: [
            { text: 'John Smith - Carpenter (New York)', actions: ['View Profile', 'Contact'] },
            { text: 'Jane Doe - Plumber (Los Angeles)', actions: ['View Profile', 'Contact'] },
            { text: 'Mike Johnson - Electrician (Chicago)', actions: ['View Profile', 'Contact'] },
          ],
        },
      ],
    },
    applications: {
      title: 'Application Management',
      cards: [
        {
          title: 'Recent Applications',
          type: 'table',
          columns: ['Applicant Name', 'Job Title', 'Status', 'Actions'],
          rows: [
            { cells: ['John Smith', 'Carpenter', 'New'], actions: ['View', 'Shortlist', 'Reject'] },
            { cells: ['Jane Doe', 'Plumber', 'Shortlisted'], actions: ['View', 'Interview', 'Reject'] },
            { cells: ['Mike Johnson', 'Electrician', 'Interviewed'], actions: ['View', 'Hire', 'Reject'] },
          ],
        },
      ],
    },
    saved: {
      title: 'Hiring History',
      cards: [
        {
          title: 'Previously Hired Laborers',
          type: 'table',
          columns: ['Laborer Name', 'Job Title', 'Hire Date', 'Actions'],
          rows: [
            { cells: ['John Smith', 'Carpenter', '2023-01-15'], actions: ['View Profile', 'Rehire'] },
            { cells: ['Jane Doe', 'Plumber', '2023-02-28'], actions: ['View Profile', 'Rehire'] },
            { cells: ['Mike Johnson', 'Electrician', '2023-03-10'], actions: ['View Profile', 'Rehire'] },
          ],
        },
      ],
    },
    notifications: {
      title: 'Notifications',
      cards: [
        {
          title: 'Recent Notifications',
          type: 'notifications',
          items: [
            'New application received for Experienced Carpenter position',
            'Your job posting for Plumbing Apprentice is expiring in 3 days',
            '5 new laborers matching your recent search criteria have joined the platform',
          ],
        },
      ],
    },
  },
};
