import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_PROFILE,
  brandingProblems,
  entitlementDeviations,
  entitlementProblems,
  planEntitlementValues,
  planProblems,
  problemKeyOf,
  profileProblems,
  provisionBody,
  stepOfField,
  type WizardPlanChoice,
  type WizardProfile,
} from '../onboarding.ts';

// Stand-in for isEgyptianPhone (src/lib/utils.ts is not loadable by node --test).
const isPhone = (raw: string) => /^01[0125]\d{8}$/.test(raw.trim());

const profile: WizardProfile = {
  company_name: 'شركة النيل للتوصيل',
  slug: 'nile-express',
  email: 'ops@nile.eg',
  phone: '01012345678',
  owner_name: 'كريم سامي',
  owner_email: 'karim@nile.eg',
  owner_phone: '',
};

const choice: WizardPlanChoice = { plan_id: 'pl-growth', interval: 'monthly', start: 'trial', trial_days: '14', coupon_input: '', coupon_applied: null };

describe('onboarding: company profile', () => {
  it('accepts a complete profile; the owner phone is optional', () => {
    assert.deepEqual(profileProblems(profile, isPhone), {});
    assert.deepEqual(profileProblems({ ...profile, owner_phone: '01122334455' }, isPhone), {});
  });

  it('names every missing or malformed field', () => {
    const problems = profileProblems({ ...EMPTY_PROFILE, slug: 'Admin', owner_phone: '123' }, isPhone);
    assert.deepEqual(Object.keys(problems).sort(), ['company_name', 'email', 'owner_email', 'owner_name', 'owner_phone', 'phone', 'slug']);
  });

  it('refuses reserved and malformed slugs, after trimming and lowercasing', () => {
    for (const slug of ['admin', 'a--b', 'توصيل', 'ab', '-nile']) assert.ok(profileProblems({ ...profile, slug }, isPhone).slug, slug);
    assert.equal(profileProblems({ ...profile, slug: ' Nile-Express ' }, isPhone).slug, undefined);
  });
});

describe('onboarding: plan step', () => {
  it('needs a plan, and 1 to 90 whole trial days on a trial start', () => {
    assert.deepEqual(planProblems(choice), {});
    assert.ok(planProblems({ ...choice, plan_id: null }).plan_id);
    for (const days of ['0', '91', '', '7.5', 'abc', '-3']) assert.ok(planProblems({ ...choice, trial_days: days }).trial_days, days);
    assert.deepEqual(planProblems({ ...choice, start: 'paid', trial_days: '' }), {});
  });

  it('requires a typed coupon to be accepted by the preview first', () => {
    assert.ok(planProblems({ ...choice, coupon_input: 'welcome20' }).coupon_code);
    assert.deepEqual(planProblems({ ...choice, coupon_input: ' welcome20 ', coupon_applied: 'WELCOME20' }), {});
    assert.ok(planProblems({ ...choice, coupon_input: 'ANNUAL500', coupon_applied: 'WELCOME20' }).coupon_code);
  });
});

describe('onboarding: entitlements', () => {
  const plan = { max_active_couriers: 50, payroll: true, payroll_export: false };

  it('fills keys the plan leaves unset with the permissive default', () => {
    const values = planEntitlementValues(plan);
    assert.equal(values.max_active_couriers, 50);
    assert.equal(values.payroll_export, false);
    assert.equal(values.max_staff_accounts, null);
    assert.equal(values.courier_portal, true);
  });

  it('keeps only real deviations from the plan, unlimited (null) included', () => {
    assert.deepEqual(entitlementDeviations(plan, { max_active_couriers: 50, payroll: true, courier_portal: true }), {});
    assert.deepEqual(entitlementDeviations(plan, { max_active_couriers: 150, payroll_export: true, max_staff_accounts: null }), { max_active_couriers: 150, payroll_export: true });
    assert.deepEqual(entitlementDeviations(plan, { max_active_couriers: null }), { max_active_couriers: null });
  });

  it('asks for a reason only when something deviates', () => {
    assert.deepEqual(entitlementProblems({}, ''), {});
    assert.ok(entitlementProblems({ payroll: false }, 'لا').overrides_reason);
    assert.deepEqual(entitlementProblems({ payroll: false }, 'اتفاق خاص مع الشركة'), {});
  });
});

describe('onboarding: branding and refused fields', () => {
  it('accepts #RRGGBB colors only', () => {
    assert.deepEqual(brandingProblems('#ff5a1f'), {});
    assert.ok(brandingProblems('orange').theme_color);
    assert.ok(brandingProblems('#FFF').theme_color);
  });

  it('maps a field the server refused to its step and row', () => {
    assert.equal(stepOfField('owner_email'), 0);
    assert.equal(stepOfField('coupon_code'), 1);
    assert.equal(stepOfField('theme_color'), 2);
    assert.equal(stepOfField('overrides.payroll'), 3);
    assert.equal(stepOfField('overrides_reason'), 3);
    assert.equal(stepOfField(undefined), null);
    assert.equal(stepOfField('unknown'), null);
    assert.equal(problemKeyOf('overrides.payroll'), 'payroll');
    assert.equal(problemKeyOf('slug'), 'slug');
  });
});

describe('onboarding: request body', () => {
  it('sends trimmed fields, only the deviations, and no trial days on a paid start', () => {
    const body = provisionBody({
      profile: { ...profile, slug: ' Nile-Express ', company_name: ' شركة النيل للتوصيل ' },
      choice: { ...choice, start: 'paid', coupon_applied: 'WELCOME20' },
      themeColor: '#ff5a1f',
      chosenEntitlements: { max_active_couriers: 50, payroll: false },
      planEntitlements: { max_active_couriers: 50 },
      overridesReason: '  اتفاق خاص  ',
    });
    assert.equal(body.slug, 'nile-express');
    assert.equal(body.company_name, 'شركة النيل للتوصيل');
    assert.equal(body.theme_color, '#FF5A1F');
    assert.equal(body.coupon_code, 'WELCOME20');
    assert.equal('trial_days' in body, false);
    assert.deepEqual(body.overrides, { payroll: false });
    assert.equal(body.overrides_reason, 'اتفاق خاص');
  });

  it('sends the trial days as a number, and no reason without overrides', () => {
    const body = provisionBody({ profile, choice, themeColor: '#2563EB', chosenEntitlements: {}, planEntitlements: {}, overridesReason: 'غير مستخدم' });
    assert.equal(body.trial_days, 14);
    assert.deepEqual(body.overrides, {});
    assert.equal(body.overrides_reason, null);
    assert.equal(body.coupon_code, null);
  });
});
