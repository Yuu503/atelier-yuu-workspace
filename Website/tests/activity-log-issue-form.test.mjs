import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load, JSON_SCHEMA} from 'js-yaml';
import {activityLogIssueContract, validateActivityLogIssueInput} from '../scripts/activity-log-issue-validator.mjs';

const formPath = new URL('../../.github/ISSUE_TEMPLATE/activity-log.yml', import.meta.url);
const registrationPath = new URL('../docs/procedures/activity-log-issue-registration.md', import.meta.url);
const formSource = readFileSync(formPath, 'utf8');

const topLevelKeys = new Set(['name', 'description', 'title', 'labels', 'assignees', 'type', 'projects', 'body']);
const fieldKeys = new Set(['type', 'id', 'attributes', 'validations']);
const attributeKeys = {
  markdown: new Set(['value']),
  input: new Set(['label', 'description', 'placeholder', 'value']),
  textarea: new Set(['label', 'description', 'placeholder', 'value', 'render']),
  dropdown: new Set(['label', 'description', 'multiple', 'options', 'default']),
  checkboxes: new Set(['label', 'description', 'options']),
  upload: new Set(['label', 'description']),
};

function assertAllowedKeys(value, allowed, path) {
  for (const key of Object.keys(value)) {
    assert.ok(allowed.has(key), `${path} contains unsupported key ${key}`);
  }
}

function parseSafeForm(schema = undefined) {
  return schema ? load(formSource, {schema}) : load(formSource);
}

function validateIssueFormSchema(form) {
  assertAllowedKeys(form, topLevelKeys, 'form');
  for (const key of ['name', 'description', 'body']) assert.ok(Object.hasOwn(form, key), `form.${key} is required`);
  assert.equal(typeof form.name, 'string');
  assert.ok(form.name.length > 3);
  assert.equal(typeof form.description, 'string');
  assert.ok(Array.isArray(form.body));
  if (Object.hasOwn(form, 'title')) assert.equal(typeof form.title, 'string');
  if (Object.hasOwn(form, 'type')) assert.equal(typeof form.type, 'string');
  if (Object.hasOwn(form, 'labels')) assert.ok(form.labels.every((label) => typeof label === 'string'));

  const ids = new Set();
  const labels = new Set();
  let hasInputField = false;
  for (const [index, field] of form.body.entries()) {
    assertAllowedKeys(field, fieldKeys, `body[${index}]`);
    assert.ok(Object.hasOwn(attributeKeys, field.type), `body[${index}].type is supported`);
    assert.ok(field.attributes && typeof field.attributes === 'object', `body[${index}].attributes is required`);
    assertAllowedKeys(field.attributes, attributeKeys[field.type], `body[${index}].attributes`);
    if (field.type === 'markdown') {
      assert.equal(typeof field.attributes.value, 'string');
      assert.ok(!Object.hasOwn(field, 'id'));
      continue;
    }

    hasInputField = true;
    assert.equal(typeof field.id, 'string');
    assert.match(field.id, /^[A-Za-z0-9_-]+$/);
    assert.ok(!ids.has(field.id), `body[${index}].id is unique`);
    ids.add(field.id);
    assert.equal(typeof field.attributes.label, 'string');
    assert.ok(!labels.has(field.attributes.label), `body[${index}].label is unique`);
    labels.add(field.attributes.label);

    const validations = field.validations ?? {};
    assert.ok(validations && typeof validations === 'object' && !Array.isArray(validations));
    assert.deepEqual(Object.keys(validations).filter((key) => !['required', 'min_length'].includes(key)), []);
    if (Object.hasOwn(validations, 'required')) assert.equal(typeof validations.required, 'boolean');
    assert.equal(validations.required, true, `body[${index}] is required`);
    if (Object.hasOwn(validations, 'min_length')) assert.ok(Number.isInteger(validations.min_length) && validations.min_length >= 0);
    for (const key of ['description', 'placeholder', 'value', 'render']) {
      if (Object.hasOwn(field.attributes, key)) assert.equal(typeof field.attributes[key], 'string', `body[${index}].attributes.${key} is text`);
    }
    if (field.type === 'dropdown') {
      assert.ok(Array.isArray(field.attributes.options) && field.attributes.options.length > 0);
      assert.ok(field.attributes.options.every((option) => typeof option === 'string'));
      assert.equal(new Set(field.attributes.options).size, field.attributes.options.length);
      if (Object.hasOwn(field.attributes, 'default')) {
        assert.ok(Number.isInteger(field.attributes.default));
        assert.ok(field.attributes.default >= 0 && field.attributes.default < field.attributes.options.length);
      }
      if (Object.hasOwn(field.attributes, 'multiple')) assert.equal(typeof field.attributes.multiple, 'boolean');
    }
    if (field.type === 'checkboxes') {
      assert.ok(Array.isArray(field.attributes.options) && field.attributes.options.length > 0);
      const optionLabels = field.attributes.options.map((option) => {
        assert.deepEqual(Object.keys(option).filter((key) => !['label', 'required'].includes(key)), []);
        assert.equal(typeof option.label, 'string');
        if (Object.hasOwn(option, 'required')) assert.equal(typeof option.required, 'boolean');
        return option.label;
      });
      assert.equal(new Set(optionLabels).size, optionLabels.length);
      assert.ok(field.attributes.options.every((option) => option.required === true));
    }
  }
  assert.ok(hasInputField, 'form must contain a field that accepts user input');
}

test('安全な YAML ローダーでフォームを読み、日付文字列を Date に暗黙変換しない', () => {
  assert.ok(load('value: 2026-11-29').value instanceof Date, 'default YAML schema demonstrates the Date coercion regression');
  const form = parseSafeForm();
  const targetDate = form.body.find((field) => field.id === 'target_date');
  assert.equal(typeof targetDate.attributes.placeholder, 'string');
  assert.equal(targetDate.attributes.placeholder, '2026-11-29');

  const jsonTypedForm = parseSafeForm(JSON_SCHEMA);
  assert.equal(typeof jsonTypedForm.body.find((field) => field.id === 'target_date').attributes.placeholder, 'string');
  assert.throws(() => load('value: !!js/function function () { return true; }'));
});

test('Issue Form の型・キー・必須設定が GitHub Issue Forms のスキーマに沿う', () => {
  validateIssueFormSchema(parseSafeForm());
});

test('Issue Form を正本として Validator と API 本文例の契約を照合する', () => {
  const form = parseSafeForm();
  const inputFields = form.body.filter((field) => field.type !== 'markdown');
  assert.equal(form.title, activityLogIssueContract.titlePrefix);
  assert.equal(form.type, activityLogIssueContract.issueType);
  assert.deepEqual(form.labels, activityLogIssueContract.labels);
  assert.deepEqual(inputFields.map((field) => field.attributes.label), activityLogIssueContract.headings);
  assert.deepEqual(form.body.find((field) => field.id === 'task_kind').attributes.options, activityLogIssueContract.taskKinds);
  assert.deepEqual(form.body.find((field) => field.id === 'collection_result').attributes.options, activityLogIssueContract.collectionResults);
  assert.equal(form.body.find((field) => field.id === 'public_confirmation').attributes.options[0].label, activityLogIssueContract.publicConfirmation);

  const registration = readFileSync(registrationPath, 'utf8').replaceAll('\r\n', '\n');
  const jsonExample = registration.match(/```json\n([\s\S]*?)\n```/)?.[1];
  assert.ok(jsonExample, 'registration document includes a REST API example');
  assert.match(registration, /JSON\s+全体は入力形式を示すための\*\*架空例\*\*/);
  assert.match(registration, /### 良い例・悪い例[\s\S]*例4:/);
  assert.doesNotMatch(registration, /今後の作業範囲/u);
  const request = JSON.parse(jsonExample);
  assert.ok(request.title.startsWith(form.title));
  assert.equal(request.type, form.type);
  assert.deepEqual(request.labels, form.labels);
  assert.ok(registration.includes(`--title "${request.title}"`));
  assert.ok(registration.includes(`--type "${form.type}"`));
  assert.ok(registration.includes(`--label "${form.labels.join(',')}"`));
  const renderedHeadings = [...request.body.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
  assert.deepEqual(renderedHeadings, inputFields.map((field) => field.attributes.label));
  assert.ok(request.body.includes('- [x] 個人として公開可能と確認済み'));
  assert.equal(validateActivityLogIssueInput({title: request.title, body: request.body}).status, 'parsed');
});

test('Issue Form の標準日付と登録仕様の JSON 例が Validator の構文契約を通る', () => {
  const form = parseSafeForm();
  const dateField = form.body.find((field) => field.id === 'target_date');
  const placeholder = dateField.attributes.placeholder;
  assert.match(placeholder, /^\d{4}-\d{2}-\d{2}$/);

  const registration = readFileSync(registrationPath, 'utf8').replaceAll('\r\n', '\n');
  const example = JSON.parse(registration.match(/```json\n([\s\S]*?)\n```/)?.[1]);
  assert.equal(validateActivityLogIssueInput({title: example.title, body: example.body}).status, 'parsed');
  const formDateBody = example.body.replace(/(?<=### 対象日（JST）\n)[^\n]+/, placeholder);
  assert.equal(validateActivityLogIssueInput({title: example.title.replace(/\d{4}-\d{2}-\d{2}$/, placeholder), body: formDateBody}).status, 'parsed');
});
