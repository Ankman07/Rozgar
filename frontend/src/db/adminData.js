// Mock admin panel content, ported from the original static Admin Panel page.

export const ADMIN_NAV = [
  { key: 'users', label: 'User Management' },
  { key: 'approvals', label: 'Post Approvals' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'complaints', label: 'Complaints' },
];

export const USERS = {
  columns: ['Username', 'Email', 'User Type', 'Status', 'Actions'],
  rows: [
    {
      cells: ['john_doe', 'john@example.com', 'Laborer', 'Active'],
      actions: [{ label: 'Ban', variant: 'danger' }, { label: 'Edit' }],
    },
    {
      cells: ['jane_smith', 'jane@example.com', 'Contractor', 'Pending'],
      actions: [
        { label: 'Approve', variant: 'success' },
        { label: 'Reject', variant: 'danger' },
      ],
    },
  ],
};

export const APPROVALS = {
  columns: ['Title', 'Type', 'Posted By', 'Date', 'Actions'],
  rows: [
    {
      cells: ['Construction Worker Needed', 'Job', 'ABC Construction', '2023-05-15'],
      actions: [
        { label: 'Approve', variant: 'success' },
        { label: 'Reject', variant: 'danger' },
      ],
    },
    {
      cells: ['Advanced Welding Course', 'Training', 'SkillUp Institute', '2023-05-14'],
      actions: [
        { label: 'Approve', variant: 'success' },
        { label: 'Reject', variant: 'danger' },
      ],
    },
  ],
};

export const COMPLAINTS = {
  columns: ['Complaint ID', 'User', 'Subject', 'Date', 'Status', 'Actions'],
  rows: [
    {
      cells: ['C001', 'john_doe', 'Payment Issue', '2023-05-10', 'Open'],
      actions: [{ label: 'View' }, { label: 'Resolve', variant: 'success' }],
    },
    {
      cells: ['C002', 'jane_smith', 'Account Access', '2023-05-12', 'In Progress'],
      actions: [{ label: 'View' }, { label: 'Resolve', variant: 'success' }],
    },
  ],
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

export const CHARTS = [
  {
    title: 'Site Usage Over Time',
    label: 'Site Visits',
    color: 'rgb(75, 192, 192)',
    labels: MONTHS,
    data: [1000, 1500, 2000, 2500, 3000, 3500],
  },
  {
    title: 'Job Applications Over Time',
    label: 'Job Applications',
    color: 'rgb(255, 99, 132)',
    labels: MONTHS,
    data: [50, 75, 100, 125, 150, 175],
  },
];
