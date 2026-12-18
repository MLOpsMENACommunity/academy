import { describe, expect, it } from 'vitest';
import { hasAdminPermission } from './admin-permissions';
import { parseTeamPaymentSheet, teamPaymentsImportSchema } from './team-payments';

describe('parseTeamPaymentSheet', () => {
  // The team directory's layout: title rows, then the header on row 4, then people and labels.
  const sheet = [
    ['MLOps MENA Team Directory'],
    [''],
    [''],
    ['Name', 'Personal Email', 'MLOps MENA Email', 'LinkedIn Profile', 'WhatsApp Number', 'Country / Location', 'InstaPay Account', 'Bank Name', 'Vodafone Cash', 'Team 1'],
    ['Person One', 'one@gmail.com', 'One@MLOpsMENA.com', '', '', 'Egypt', 'one@instapay', '', '01000000001', 'LCE'],
    ['Person Two', 'two@gmail.com', 'two@mlopsmena.com', '', '', 'Egypt', '', '', '', 'Content'],
    ['Person Three', 'three@gmail.com', '', '', '', 'Egypt', 'three@instapay', '', '', 'Growth'],
    ['Person Four', '', 'not-an-email', '', '', '', '', 'CIB', '', ''],
    ['Person Five', '', 'one@mlopsmena.com', '', '', '', '', 'NBE', '', ''],
    ['• Legend', '', '', '', '', '', 'x', '', '', ''],
  ];

  it('reads the directory: work email, the three details, skipping people with none', () => {
    const r = parseTeamPaymentSheet(sheet);
    expect(r.headerFound).toBe(true);
    expect(r.rows).toEqual([{ name: 'Person One', email: 'one@mlopsmena.com', instapay: 'one@instapay', bank: null, vodafoneCash: '01000000001' }]);
    expect(r.errors).toEqual([
      { row: 7, reason: 'NO_EMAIL' },
      { row: 8, reason: 'BAD_EMAIL' },
      { row: 9, reason: 'DUPLICATE' },
    ]);
  });

  it('says when there is no header', () => {
    expect(parseTeamPaymentSheet([['a', 'b'], ['c', 'd']])).toEqual({ rows: [], errors: [], headerFound: false });
  });

  it('refuses an import with the same email twice', () => {
    const row = { name: 'X', email: 'x@mlopsmena.com', instapay: 'x' };
    expect(teamPaymentsImportSchema.safeParse({ rows: [row, row] }).success).toBe(false);
  });
});

describe('TEAM_PAYMENTS', () => {
  it('is not part of SUPER', () => {
    expect(hasAdminPermission({ role: 'ADMIN', adminPermissions: ['SUPER'] }, ['TEAM_PAYMENTS'])).toBe(false);
    expect(hasAdminPermission({ role: 'ADMIN', adminPermissions: ['TEAM_PAYMENTS'] }, ['TEAM_PAYMENTS'])).toBe(true);
    expect(hasAdminPermission({ role: 'ADMIN', adminPermissions: ['TEAM_PAYMENTS'] }, ['FINANCE'])).toBe(false);
  });
});
