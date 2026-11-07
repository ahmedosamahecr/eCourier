import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { linkProblem, whatsappHref } from '../links.ts';
import { linesOf, parseMarkup } from '../markup.ts';
import { SECTION_DEFINITIONS, SETTINGS_FIELDS, type Field } from '../schema.ts';
import { validateFields } from '../validate.ts';
import { SECTION_TYPES } from '../types.ts';
import { defaultSiteContent, sectionSample } from '../seed.ts';

describe('site links', () => {
  it('accept internal paths, anchors, http(s), mailto and tel', () => {
    for (const ok of ['/', '/pricing', '/v/fast-delivery/track', '#faq', 'https://wa.me/201000000000', 'http://example.com/a?b=1', 'mailto:sales@ecourier.example', 'tel:+201000000000', '']) {
      assert.equal(linkProblem(ok), null, ok);
    }
  });

  it('refuse scripts, data, other hosts disguised as paths, and odd schemes', () => {
    for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil.example', 'ftp://example.com', 'http://localhost', 'pricing', '/with space', `/${'a'.repeat(300)}`]) {
      assert.notEqual(linkProblem(bad), null, bad);
    }
  });

  it('build a WhatsApp link from a local number', () => {
    assert.equal(whatsappHref('010 0000 0000'), 'https://wa.me/201000000000');
    assert.equal(whatsappHref('201000000000'), 'https://wa.me/201000000000');
    assert.equal(whatsappHref('12'), null);
  });
});

describe('site markup', () => {
  it('reads headings, paragraphs and bullet lists', () => {
    assert.deepEqual(parseMarkup('## عنوان\nسطر أول\nسطر ثانٍ\n\n- أ\n- ب\nفقرة'), [
      { type: 'heading', text: 'عنوان' },
      { type: 'paragraph', text: 'سطر أول سطر ثانٍ' },
      { type: 'list', items: ['أ', 'ب'] },
      { type: 'paragraph', text: 'فقرة' },
    ]);
    assert.deepEqual(parseMarkup('\r\n\r\nفقرة\r\n'), [{ type: 'paragraph', text: 'فقرة' }]);
    assert.deepEqual(parseMarkup('## \n- '), []);
  });

  it('splits bullets one per line', () => {
    assert.deepEqual(linesOf('أ\n\n- ب\n• ج  '), ['أ', 'ب', 'ج']);
  });
});

describe('site field validation', () => {
  const fields: Field[] = [
    { kind: 'text', key: 'title', label: 'العنوان', max: 10, required: true },
    { kind: 'text', key: 'email', label: 'البريد', max: 80, pattern: 'email' },
    { kind: 'textarea', key: 'body', label: 'النص', max: 100 },
    { kind: 'link', key: 'button', label: 'زر' },
    { kind: 'image', key: 'image', label: 'صورة' },
    { kind: 'select', key: 'style', label: 'النمط', options: [{ value: 'dark', label: 'داكن' }, { value: 'light', label: 'فاتح' }] },
    { kind: 'icon', key: 'icon', label: 'أيقونة' },
    { kind: 'list', key: 'items', label: 'عناصر', itemLabel: 'عنصر', titleKey: 'name', min: 1, max: 2, fields: [{ kind: 'text', key: 'name', label: 'الاسم', max: 20, required: true }] },
  ];

  it('normalizes values and drops unknown keys', () => {
    const { value, errors } = validateFields(fields, {
      title: '  عنوان   قصير ',
      body: 'سطر  \r\n\r\n\r\n\r\nسطر',
      button: { label: ' اطلب ', href: '/contact' },
      image: { media_id: 'm-0123456789abcdef', alt: ' شعار ' },
      items: [{ name: 'أ', extra: 1 }],
      hacker: '<script>',
    });
    assert.deepEqual(errors, {});
    assert.equal(value.title, 'عنوان قصير');
    assert.equal(value.body, 'سطر\n\nسطر');
    assert.deepEqual(value.button, { label: 'اطلب', href: '/contact' });
    assert.deepEqual(value.image, { media_id: 'm-0123456789abcdef', alt: 'شعار' });
    assert.equal(value.style, 'dark');
    assert.equal(value.icon, 'kanban');
    assert.deepEqual(value.items, [{ name: 'أ' }]);
    assert.equal('hacker' in value, false);
  });

  it('reports every problem by path', () => {
    const { errors } = validateFields(fields, {
      title: '',
      email: 'not-mail',
      button: { label: 'زر', href: 'javascript:alert(1)' },
      image: { media_id: '../../etc/passwd' },
      style: 'neon',
      icon: 'skull',
      items: [{ name: '' }, { name: 'ب' }, { name: 'ج' }],
    });
    assert.deepEqual(Object.keys(errors).sort(), ['button', 'email', 'icon', 'image', 'items', 'items.0.name', 'style', 'title']);
  });

  it('needs a button label and link together', () => {
    assert.ok(validateFields(fields, { title: 'ع', items: [{ name: 'أ' }], button: { label: 'زر', href: '' } }).errors.button);
    assert.ok(validateFields(fields, { title: 'ع', items: [{ name: 'أ' }], button: { label: '', href: '/x' } }).errors.button);
    assert.deepEqual(validateFields(fields, { title: 'ع', items: [{ name: 'أ' }], button: { label: '', href: '' } }).errors, {});
  });
});

describe('site seed', () => {
  const content = defaultSiteContent();

  it('passes its own schema, section by section, already normalized', () => {
    for (const page of content.pages) {
      for (const section of page.sections) {
        const definition = SECTION_DEFINITIONS.find((d) => d.type === section.type);
        assert.ok(definition, section.type);
        const { value, errors } = validateFields(definition.fields, section.data);
        assert.deepEqual(errors, {}, `${page.id}/${section.id}`);
        assert.deepEqual(value, section.data, `${page.id}/${section.id} is not normalized`);
      }
    }
    const settings = validateFields(SETTINGS_FIELDS, content.settings);
    assert.deepEqual(settings.errors, {});
    assert.deepEqual(settings.value, content.settings);
  });

  it('has the home page first and unique page and section ids and slugs', () => {
    assert.equal(content.pages[0].kind, 'home');
    assert.equal(content.pages[0].slug, '');
    assert.equal(new Set(content.pages.map((p) => p.slug)).size, content.pages.length);
    const sectionIds = content.pages.flatMap((p) => p.sections.map((s) => s.id));
    assert.equal(new Set(sectionIds).size, sectionIds.length);
  });

  it('links only to its own pages or to existing app routes', () => {
    const slugs = new Set(content.pages.map((p) => (p.slug ? `/${p.slug}` : '/')));
    const appRoutes = ['/dashboard/login', '/v/fast-delivery', '/v/fast-delivery/track', '/v/fast-delivery/portal/login'];
    const hrefs = JSON.stringify(content).match(/"href":"([^"]*)"/g)?.map((m) => m.slice(8, -1)).filter(Boolean) ?? [];
    for (const href of hrefs) assert.ok(slugs.has(href) || appRoutes.includes(href), href);
  });

  it('gives every section type a valid sample', () => {
    for (const type of SECTION_TYPES) {
      const definition = SECTION_DEFINITIONS.find((d) => d.type === type);
      assert.ok(definition, type);
      assert.deepEqual(validateFields(definition.fields, sectionSample(type)).errors, {}, type);
    }
  });
});
