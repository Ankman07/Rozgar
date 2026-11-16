import { makeAccount, makeApplication, makeJob } from './factories.js';

// A small cast of characters, created fresh for each test that asks for it (tests never share data):
//   laborerX      applied to the job
//   laborerY      has not applied
//   contractorA   owns the job
//   contractorB   owns nothing
//   admin         has no profile
// `job` belongs to contractor A, and `application` is laborer X's application to it.
export const buildWorld = async () => {
  const laborerX = await makeAccount('laborer');
  const laborerY = await makeAccount('laborer');
  const contractorA = await makeAccount('contractor');
  const contractorB = await makeAccount('contractor');
  const admin = await makeAccount('admin');
  const job = await makeJob(contractorA.profile);
  const application = await makeApplication(laborerX.profile, job);
  return { laborerX, laborerY, contractorA, contractorB, admin, job, application };
};

export const CALLERS = ['anonymous', 'laborerX', 'laborerY', 'contractorA', 'contractorB', 'admin'];

export const CALLER_LABELS = {
  anonymous: 'an anonymous caller',
  laborerX: 'laborer X',
  laborerY: 'laborer Y',
  contractorA: 'contractor A (owns the job)',
  contractorB: 'contractor B',
  admin: 'an admin',
};

export const tokenOf = (world, caller) => (caller === 'anonymous' ? null : world[caller].token);
