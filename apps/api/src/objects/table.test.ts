import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { METADATA_ACCEPT, TABLE_ACCEPT } from 'objects';
import { acceptsMetadata, acceptsTable } from './table.ts';

test('a list is asked for as a Table by the Accept value Kubernetes clients send, among others and spaced or not', () => {
  assert.equal(acceptsTable(TABLE_ACCEPT), true);
  assert.equal(acceptsTable(`application/json; as=Table; g=meta.k8s.io; v=v1, application/json`), true);
  assert.equal(acceptsTable('application/json'), false, 'plain JSON is the list itself');
  assert.equal(acceptsTable(undefined), false, 'no Accept header is the list itself');
});

test("one object's metadata is asked for by the Accept value Kubernetes clients send, first among a fallback or spaced or in any case", () => {
  assert.equal(acceptsMetadata(METADATA_ACCEPT), true);
  assert.equal(acceptsMetadata(`${METADATA_ACCEPT}, application/json;q=0.9`), true);
  assert.equal(acceptsMetadata('application/json; as=PartialObjectMetadata; g=meta.k8s.io; v=v1'), true);
  assert.equal(acceptsMetadata(METADATA_ACCEPT.toUpperCase()), true);
  assert.equal(acceptsMetadata(undefined), false);
  assert.equal(acceptsMetadata('application/json'), false);
  assert.equal(acceptsMetadata(TABLE_ACCEPT), false);
  assert.equal(acceptsMetadata('application/json;as=PartialObjectMetadataList;g=meta.k8s.io;v=v1'), false);
});
