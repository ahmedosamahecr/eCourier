import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const OLD_ORANGE = '#FF' + '5A1F';
const fromRoot = (...parts: string[]) => join(ROOT, ...parts);

const MASTER_HASHES: Record<string, string> = {
  'public/brand/icon/ecourier-icon-1024.png': 'd25828288fba3a46ded0afb7699667c21330fa57d9d8bd3d326034f2585bae38',
  'public/brand/icon/ecourier-icon-512.png': 'c59d5ae43ea21974a624d7e5977677495010e30fa80682f0fea2bd94b3a4b609',
  'public/brand/icon/ecourier-icon-black.svg': '65b7da0cf69a2939dd9efafa41661cb3c1862055687a51fdd014c7923b5dc23b',
  'public/brand/icon/ecourier-icon-reversed.svg': '5de1dcb0482e0f523c666b4a8f271daec583477da3a2c753517826cb7af4f439',
  'public/brand/icon/ecourier-icon-white.svg': '984e55508e159cb624ca2f5b2fca28e866ba302c5d2a33cf88c16ab836d161aa',
  'public/brand/icon/ecourier-icon.svg': '9f8b81418144ec8e0aff7cc7ee4ea51e4043824c59a745be98500ebe9201c5a8',
  'public/brand/logo/ecourier-logo-horizontal-black.svg': '4bab4881d46cb5d839b565a3eb5fc971ca2e42b7f086e59606215ef1c470f323',
  'public/brand/logo/ecourier-logo-horizontal-reversed.svg': '2a60325bd6ccf46c42b2e21e0d80c22bcb0f89592a515983845b61a161c0bb06',
  'public/brand/logo/ecourier-logo-horizontal-white.svg': '2e9f792d7a6521ab4d2183aaa591fd8f6c8e9658b1b63105a01c13d15edf7c45',
  'public/brand/logo/ecourier-logo-horizontal.png': '2a3e4aefa80f52880f587bfac7c035630a1e5b98fc851300212a222c19aa16c1',
  'public/brand/logo/ecourier-logo-horizontal.svg': '25116be117322b212f99dff95706350003ee1e3247db80d0f2746222197ddc7c',
  'public/brand/logo/ecourier-logo-stacked-black.svg': '473b1652aa29629a4d88631e75eb8869019f33e1589fd7963a8072fdf4190a05',
  'public/brand/logo/ecourier-logo-stacked-reversed.svg': '06220d4902e59b953e9fb3b1536d4b3e2c44d535fa6035cc7431f4082b7fa36a',
  'public/brand/logo/ecourier-logo-stacked-white.svg': '3b9a61fa1784de829698839d5fb9501cbb8afdfde7adbf0a5b03766c09be7ade',
  'public/brand/logo/ecourier-logo-stacked.png': 'c90e11c06fcd8b4660b5fd372fd3a5edb6bfe7bf3104f19e880edf16c04fc5bf',
  'public/brand/logo/ecourier-logo-stacked.svg': '6e5a120efe8f4c32e3cac0d1145695dbd63f7a622e0e2192868da0a808415fd0',
  'public/brand/logo/ecourier-wordmark-black.svg': '4c2d38b81e80f2dc5b2afa49a72611eb692261b23fe2f57e38f899481b187c4b',
  'public/brand/logo/ecourier-wordmark-white.svg': 'eb877a377c43bfd8b18b91d1cb548bf128acaab0eb6fdccc15fe27ad5378131e',
  'public/brand/logo/ecourier-wordmark.png': '395508b6cf69919cad4c49c4aba376ab785eef6821d183391416c3ddfaf89786',
  'public/brand/logo/ecourier-wordmark.svg': '6b70f015416c31b8e60308b4c49c336368b61aa0c369f008217c72009517f399',
};

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

describe('brand asset and source boundaries', () => {
  it('keeps all 20 supplied masters byte-identical at their approved public paths', () => {
    assert.equal(Object.keys(MASTER_HASHES).length, 20);
    for (const [path, hash] of Object.entries(MASTER_HASHES)) assert.equal(sha256(fromRoot(path)), hash, path);
    const publicBrandFiles = filesUnder(fromRoot('public', 'brand')).map((path) => relative(ROOT, path).replaceAll('\\', '/')).sort();
    assert.deepEqual(publicBrandFiles, Object.keys(MASTER_HASHES).sort());
    assert.equal(publicBrandFiles.some((path) => path.endsWith('.html')), false);
  });

  it('keeps bundled social-card assets pinned to the reviewed bytes', () => {
    assert.equal(
      sha256(fromRoot('src', 'app', 'opengraph-assets', 'ecourier-logo-horizontal-reversed.svg')),
      MASTER_HASHES['public/brand/logo/ecourier-logo-horizontal-reversed.svg']
    );
    assert.equal(sha256(fromRoot('src', 'app', 'opengraph-assets', 'Lexend-Variable.ttf')), '3add53e641fbc81da64da4bb254285e2831b52b029527bc0714e2b9610832ee6');
    assert.equal(sha256(fromRoot('src', 'app', 'opengraph-assets', 'OFL.txt')), '5da8505887d0fa7fe963445fd58852707fda34adfeb65af25c99d152bab285bd');
  });

  it('uses generated icon purposes and the corrected maskable foreground measurement', () => {
    const manifest = JSON.parse(readFileSync(fromRoot('scripts', 'brand-assets-manifest.json'), 'utf8')) as {
      maskable: { background: string; foregroundSafeZoneRatio: number; foregroundMaxDimension: number; sourceResize: number };
      files: Record<string, { dimensions: number[]; mode: string }>;
      socialBundle: { path: string; sha256: string; staticFontPath: string; staticFontSha256: string };
    };
    assert.equal(manifest.maskable.background, '#14284B');
    assert.ok(manifest.maskable.foregroundSafeZoneRatio >= 0.58 && manifest.maskable.foregroundSafeZoneRatio <= 0.62);
    assert.equal(manifest.maskable.foregroundMaxDimension, 246);
    assert.ok(manifest.maskable.sourceResize >= 320 && manifest.maskable.sourceResize <= 400);
    assert.deepEqual(manifest.files['public/icons/ecourier-192.png'].dimensions, [192, 192]);
    assert.deepEqual(manifest.files['public/icons/ecourier-512.png'].dimensions, [512, 512]);
    assert.deepEqual(manifest.files['public/icons/ecourier-maskable-512.png'].dimensions, [512, 512]);
    assert.equal(manifest.files['public/icons/ecourier-maskable-512.png'].mode, 'RGB');
    assert.equal(sha256(fromRoot(manifest.socialBundle.staticFontPath)), manifest.socialBundle.staticFontSha256);
    assert.equal(sha256(fromRoot(manifest.socialBundle.path)), manifest.socialBundle.sha256);
    for (const obsolete of ['portal-192.png', 'portal-512.png', 'portal-maskable-512.png']) {
      assert.equal(existsSync(fromRoot('public', 'icons', obsolete)), false, obsolete);
    }
  });

  it('preserves the upstream tenant-logo component and every existing tenant-surface use', () => {
    const tenantMark = readFileSync(fromRoot('src', 'components', 'brand', 'TenantBrandMark.tsx'), 'utf8');
    assert.match(tenantMark, /vendor\.logo_url/);
    assert.match(tenantMark, /<Avatar\b/);
    for (const path of [
      'src/components/dashboard/DashboardSidebar.tsx',
      'src/components/landing/LandingSections.tsx',
      'src/components/landing/TrackingPortal.tsx',
      'src/components/portal/PortalLoginForm.tsx',
      'src/components/portal/PortalShell.tsx',
    ]) {
      const source = readFileSync(fromRoot(path), 'utf8');
      assert.match(source, /TenantBrandMark/, path);
      assert.match(source, /<TenantBrandMark\b/, path);
    }
  });

  it('keeps the server provisioning fallback and its characterization as the only old-orange exceptions', () => {
    const sourceFiles = filesUnder(fromRoot('src')).filter((path) => /\.(?:ts|tsx)$/.test(path));
    const matches = sourceFiles
      .filter((path) => readFileSync(path, 'utf8').includes(OLD_ORANGE))
      .map((path) => relative(ROOT, path).replaceAll('\\', '/'))
      .sort();
    assert.deepEqual(matches, ['src/lib/platform/__tests__/onboarding.test.ts', 'src/lib/platform/tenants.ts']);
    assert.match(
      readFileSync(fromRoot('src', 'lib', 'platform', 'tenants.ts'), 'utf8'),
      new RegExp(`const color = str\\('theme_color'\\)\\.trim\\(\\) \\|\\| '${OLD_ORANGE}';`)
    );
  });
});

describe('brand implementation guardrails', () => {
  it('activates tenant theme variables at all six existing scopes', () => {
    const directScopes = [
      'src/app/v/[slug]/page.tsx',
      'src/app/v/[slug]/portal/layout.tsx',
      'src/app/v/[slug]/track/page.tsx',
      'src/components/admin/onboarding/TenantWizard.tsx',
      'src/components/admin/tenant/TenantProfile.tsx',
    ];
    for (const path of directScopes) {
      const source = readFileSync(fromRoot(path), 'utf8');
      assert.match(source, /\{\.\.\.vendorThemeProps\(/, path);
      assert.doesNotMatch(source, /vendorThemeStyle/, path);
    }
    const settings = readFileSync(fromRoot('src/components/dashboard/SettingsPanels.tsx'), 'utf8');
    assert.match(settings, /const previewTheme = vendorThemeProps\(/);
    assert.match(settings, /\{\.\.\.previewTheme\}/);
    assert.doesNotMatch(settings, /vendorThemeStyle/);
  });

  it('keeps nested patterns opt-in with an explicit set of parcel screen owners', () => {
    const primitives = readFileSync(fromRoot('src', 'components', 'ui', 'Primitives.tsx'), 'utf8');
    assert.match(primitives, /pattern = false/);
    assert.match(primitives, /pattern\?: 'parcel' \| false/);
    assert.match(primitives, /pattern === 'parcel' && <Pattern name="parcel"/);

    const sections = readFileSync(fromRoot('src', 'components', 'site', 'sections.tsx'), 'utf8');
    assert.match(sections, /const patternOwner = selectSitePatternOwner\(page\)/);
    assert.match(sections, /pattern = false/);
    assert.match(sections, /\{pattern && <Pattern name="grid"/);
    assert.doesNotMatch(sections, /<Zap\b/);

    const parcelOwners: Record<string, number> = {};
    const parcelProp = ['pattern=', '"parcel"'].join('');
    for (const path of filesUnder(fromRoot('src')).filter((path) => /\.(?:ts|tsx)$/.test(path))) {
      const count = readFileSync(path, 'utf8').split(parcelProp).length - 1;
      if (count > 0) parcelOwners[relative(ROOT, path).replaceAll('\\', '/')] = count;
    }
    assert.deepEqual(parcelOwners, {
      'src/app/admin/(console)/tenants/new/page.tsx': 1,
      'src/app/v/[slug]/portal/earnings/page.tsx': 1,
      'src/app/v/[slug]/portal/services/page.tsx': 2,
      'src/components/admin/CouponsManager.tsx': 1,
      'src/components/admin/TenantsTable.tsx': 1,
      'src/components/admin/site/LeadsTable.tsx': 1,
      'src/components/dashboard/KanbanBoard.tsx': 1,
      'src/components/dashboard/ProjectsManager.tsx': 1,
      'src/components/dashboard/ServicesManager.tsx': 1,
      'src/components/dashboard/SettingsPanels.tsx': 1,
      'src/components/dashboard/TeamManager.tsx': 1,
      'src/components/payroll/PayrollView.tsx': 2,
    });
  });

  it('uses accessible contextual roles in the admin and fixed-navy payroll surfaces', () => {
    const sidebar = readFileSync(fromRoot('src', 'components', 'admin', 'AdminSidebar.tsx'), 'utf8');
    assert.equal(
      (sidebar.match(/<Logo variant="horizontal" tone="reversed" size="(?:sm|md)" decorative \/>/g) ?? []).length,
      2
    );
    assert.doesNotMatch(sidebar, /<Logo variant="icon"/);
    assert.equal((sidebar.match(/text-brand-foreground/g) ?? []).length, 2);
    assert.match(sidebar, /bg-warning-bright\/10 text-caption text-warning-bright/);

    const adminOverview = readFileSync(fromRoot('src', 'app', 'admin', '(console)', 'page.tsx'), 'utf8');
    assert.match(adminOverview, /bg-brand text-brand-foreground/);
    const weekEntry = readFileSync(fromRoot('src', 'components', 'payroll', 'WeekEntrySheet.tsx'), 'utf8');
    assert.equal((weekEntry.match(/text-warning-bright/g) ?? []).length, 2);
  });

  it('applies the accessible control boundary role to every enabled shared control', () => {
    const expected: Record<string, RegExp[]> = {
      'src/components/ui/Input.tsx': [/border-control/],
      'src/components/ui/FileDrop.tsx': [/border-(?:solid|dashed) border-control/, /buttonVariants\(\{ variant: 'outline'/],
      'src/components/ui/Switch.tsx': [/border-control bg-muted/],
      'src/components/ui/Button.tsx': [/secondary: 'border border-control/, /outline: 'border border-control/],
    };
    for (const [path, patterns] of Object.entries(expected)) {
      const source = readFileSync(fromRoot(path), 'utf8');
      for (const pattern of patterns) assert.match(source, pattern, path);
    }
    const css = readFileSync(fromRoot('src/app/globals.css'), 'utf8');
    assert.match(css, /:focus-visible\s*\{\s*outline: 2px solid hsl\(var\(--ring\)\)/);
    assert.match(css, /\.range:focus-visible\s*\{\s*outline: 2px solid hsl\(var\(--ring\)\)/);
    assert.match(readFileSync(fromRoot('src/components/ui/Input.tsx'), 'utf8'), /focus:border-ring/);
  });

  it('removes stale identity guidance from active steering and README', () => {
    const active = [
      readFileSync(fromRoot('README.md'), 'utf8'),
      readFileSync(fromRoot('.kiro', 'steering', 'product.md'), 'utf8'),
      readFileSync(fromRoot('.kiro', 'steering', 'structure.md'), 'utf8'),
    ].join('\n');
    assert.doesNotMatch(active, /Brand Guidelines v2\.5|Sekka Design System|IBM Plex Sans Arabic|\bInter\b/);
    assert.match(active, /Lexend/);
    assert.match(active, /Alexandria/);
  });

  it('keeps service-worker caches away from API and navigation responses', () => {
    const worker = readFileSync(fromRoot('public', 'sw.js'), 'utf8');
    const apiExclusion = worker.indexOf("url.pathname.startsWith('/api/')");
    const assetBranch = worker.indexOf('if (isCacheableAsset(url))');
    const navigationBranch = worker.indexOf("request.mode === 'navigate'");
    assert.ok(apiExclusion >= 0 && apiExclusion < assetBranch);
    assert.ok(assetBranch >= 0 && assetBranch < navigationBranch);
    assert.doesNotMatch(worker, /cache\.put\([^\n]*navigate/);
  });

  it('ships no temporary QA route or launcher', () => {
    for (const path of [
      'src/app/__brand-qa',
      'src/app/%5F%5Fbrand-qa',
      'src/app/brand-qa',
      'src/app/brand-qa-loading',
      'src/app/dashboard/(app)/__brand-qa-loading',
      'src/app/dashboard/(app)/%5F%5Fbrand-qa-loading',
      'src/app/dashboard/(app)/brand-qa',
      'src/app/dashboard/(app)/brand-qa-loading',
      'src/app/admin/(console)/__brand-qa-loading',
      'src/app/admin/(console)/%5F%5Fbrand-qa-loading',
      'src/app/admin/(console)/brand-qa',
      'src/app/admin/(console)/brand-qa-loading',
      'src/app/v/[slug]/__brand-qa-loading',
      'src/app/v/[slug]/%5F%5Fbrand-qa-loading',
      'src/app/v/[slug]/brand-qa',
      'src/app/v/[slug]/brand-qa-loading',
    ]) {
      assert.equal(existsSync(fromRoot(path)), false, path);
    }
  });
});
