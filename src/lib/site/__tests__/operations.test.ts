import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addPage,
  addSection,
  changedParts,
  duplicateSection,
  findPublicPage,
  moveSection,
  navPages,
  pageSlugProblem,
  readPagePatch,
  removePage,
  removeSection,
  reorderPages,
  updatePage,
  updateSection,
} from '../operations.ts';
import { defaultSiteContent } from '../seed.ts';

const base = defaultSiteContent();
const home = base.pages[0];

describe('site sections', () => {
  it('adds a section with sample content at the end, without touching the input', () => {
    const added = addSection(base, home.id, 'faq', 'sec-new');
    assert.equal(added.ok, true);
    if (!added.ok) return;
    const page = added.value.content.pages[0];
    assert.equal(page.sections.at(-1)?.id, 'sec-new');
    assert.equal(page.sections.at(-1)?.type, 'faq');
    assert.equal(base.pages[0].sections.length + 1, page.sections.length);
    assert.equal(addSection(base, home.id, 'marquee', 'x').ok, false);
    assert.equal(addSection(base, 'pg-missing', 'faq', 'x').ok, false);
  });

  it('moves, duplicates, hides and removes', () => {
    const [first, second] = home.sections;
    const moved = moveSection(base, home.id, second.id, 'up');
    assert.equal(moved.ok && moved.value.pages[0].sections[0].id, second.id);
    assert.equal(moveSection(base, home.id, first.id, 'up').ok, false);
    const copy = duplicateSection(base, home.id, first.id, 'sec-copy');
    assert.equal(copy.ok && copy.value.content.pages[0].sections[1].id, 'sec-copy');
    assert.deepEqual(copy.ok && copy.value.section.data, first.data);
    const hidden = updateSection(base, home.id, first.id, { visible: false });
    assert.equal(hidden.ok && hidden.value.pages[0].sections[0].visible, false);
    const removed = removeSection(base, home.id, first.id);
    assert.equal(removed.ok && removed.value.pages[0].sections.some((s) => s.id === first.id), false);
  });
});

describe('site pages', () => {
  it('validates slugs: format, reserved paths, uniqueness', () => {
    assert.equal(pageSlugProblem('careers', base.pages), null);
    for (const bad of ['a', '-x', 'x-', 'a--b', 'Careers!', 'وظائف', 'admin', 'api', 'pricing']) assert.notEqual(pageSlugProblem(bad, base.pages), null, bad);
    assert.equal(pageSlugProblem('pricing', base.pages, 'pg-pricing'), null);
  });

  it('keeps the home page visible and built-in slugs fixed', () => {
    assert.equal(updatePage(base, home.id, { visible: false }).ok, false);
    assert.equal(updatePage(base, 'pg-pricing', { slug: 'prices' }).ok, false);
    const hidden = updatePage(base, 'pg-pricing', { visible: false, nav_label: 'باقات' });
    assert.equal(hidden.ok, true);
    if (hidden.ok) {
      assert.equal(findPublicPage(hidden.value, 'pricing'), null);
      assert.equal(navPages(hidden.value).some((p) => p.id === 'pg-pricing'), false);
    }
  });

  it('creates, renames and deletes custom pages; built-in pages cannot be deleted', () => {
    const created = addPage(base, { title: ' الوظائف ', slug: 'Careers' }, { page: 'pg-careers', header: 'sec-a', body: 'sec-b' });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.value.page.slug, 'careers');
    assert.equal(created.value.page.show_in_nav, false);
    assert.equal(created.value.page.sections[0].data.title, 'الوظائف');
    const renamed = updatePage(created.value.content, 'pg-careers', { slug: 'jobs' });
    assert.equal(renamed.ok && findPublicPage(renamed.value, 'jobs')?.id, 'pg-careers');
    assert.equal(addPage(base, { title: 'x', slug: 'ok-slug' }, { page: 'p', header: 'h', body: 'b' }).ok, false);
    assert.equal(removePage(created.value.content, 'pg-careers').ok, true);
    assert.equal(removePage(base, 'pg-pricing').ok, false);
    assert.equal(removePage(base, home.id).ok, false);
  });

  it('reorders only with a full permutation', () => {
    const ids = base.pages.map((p) => p.id);
    const reversed = reorderPages(base, [...ids].reverse());
    assert.equal(reversed.ok && reversed.value.pages[0].id, ids.at(-1));
    assert.equal(reorderPages(base, ids.slice(1)).ok, false);
    assert.equal(reorderPages(base, [...ids.slice(1), ids[1]]).ok, false);
  });

  it('reads page patches strictly', () => {
    assert.deepEqual(readPagePatch({ title: '  عنوان  جديد ', visible: false, unknown: 1 }), { ok: true, value: { title: 'عنوان جديد', visible: false } });
    assert.equal(readPagePatch({ title: 'x' }).ok, false);
    assert.equal(readPagePatch({ visible: 'no' }).ok, false);
    assert.equal(readPagePatch({ seo_description: 'ط'.repeat(161) }).ok, false);
  });

  it('summarizes what changed for the publish record', () => {
    assert.deepEqual(changedParts(base, base), []);
    const edited = updatePage(base, 'pg-pricing', { nav_label: 'باقات' });
    assert.deepEqual(edited.ok && changedParts(base, edited.value), ['الأسعار']);
  });
});
