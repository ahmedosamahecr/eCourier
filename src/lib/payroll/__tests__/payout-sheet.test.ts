import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { groupByMethod, payoutSheetCsv, totalsByMethod, type PayoutRow } from '../payout-sheet.ts';

const rows: PayoutRow[] = [
  { courier_name: 'يوسف', application_code: '#AMZ-1014', phone: '01011111111', branch: 'Amazon Now · مدينة نصر', method: 'instapay', account: 'y@instapay', net_piasters: 464_800, status: 'منشورة' },
  { courier_name: 'أحمد', application_code: '#AMZ-1015', phone: '01022222222', branch: 'Amazon Now · التجمع', method: 'vodafone_cash', account: '01022222222', net_piasters: 300_050, status: 'منشورة' },
  { courier_name: 'كريم, "ك"', application_code: '#AMZ-1016', phone: '01033333333', branch: 'Amazon Now · التجمع', method: null, account: null, net_piasters: 100_000, status: 'مسودة' },
  { courier_name: 'باسم', application_code: '#AMZ-1017', phone: '01044444444', branch: 'Amazon Now · مدينة نصر', method: 'vodafone_cash', account: '01044444444', net_piasters: 200_000, status: 'منشورة' },
];

describe('payout sheet', () => {
  it('groups wallets first, cash and unknown last, names sorted within a method', () => {
    const grouped = groupByMethod(rows);
    assert.deepEqual(
      grouped.map((r) => r.courier_name),
      ['أحمد', 'باسم', 'يوسف', 'كريم, "ك"']
    );
  });

  it('totals per method', () => {
    const totals = totalsByMethod(rows);
    assert.deepEqual(
      totals.map((t) => [t.label, t.count, t.net_piasters]),
      [
        ['فودافون كاش', 2, 500_050],
        ['إنستاباي', 1, 464_800],
        ['بدون طريقة قبض', 1, 100_000],
      ]
    );
  });

  it('writes CSV with a BOM, a header, quoted cells and plain amounts', () => {
    const csv = payoutSheetCsv(rows);
    assert.ok(csv.startsWith('\uFEFF'));
    const lines = csv.slice(1).trimEnd().split('\r\n');
    assert.equal(lines.length, 5);
    assert.equal(lines[0], 'طريقة القبض,المندوب,كود التقديم,الموبايل,الفرع,الحساب,الصافي (ج.م),الحالة');
    assert.equal(lines[1], 'فودافون كاش,أحمد,#AMZ-1015,01022222222,Amazon Now · التجمع,01022222222,3000.50,منشورة');
    assert.equal(lines[4], 'بدون طريقة قبض,"كريم, ""ك""",#AMZ-1016,01033333333,Amazon Now · التجمع,,1000,مسودة');
  });
});
