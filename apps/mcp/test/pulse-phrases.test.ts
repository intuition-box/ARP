import { describe, expect, it } from 'vitest';
import { phrasesOf } from '../src/handlers/pulse.js';

describe('phrasesOf', () => {
  it('reads the schema names, as a list or a string', () => {
    expect(phrasesOf({ queries: ['code review', 'find bugs'] })).toEqual(['code review', 'find bugs']);
    expect(phrasesOf({ query: 'video editing' })).toEqual(['video editing']);
    expect(phrasesOf({ queries: 'code review' })).toEqual(['code review']);
    expect(phrasesOf({ query: ['a b', 'c d'] })).toEqual(['a b', 'c d']);
  });

  it('reads the names a guessing caller uses, after the schema names', () => {
    expect(phrasesOf({ need: 'trim silence' })).toEqual(['trim silence']);
    expect(phrasesOf({ q: 'pdf' })).toEqual(['pdf']);
    expect(phrasesOf({ search: 'deploy' })).toEqual(['deploy']);
    expect(phrasesOf({ keywords: ['seo', 'audit'] })).toEqual(['seo', 'audit']);
    expect(phrasesOf({ text: 'email' })).toEqual(['email']);
    expect(phrasesOf({ prompt: 'slides' })).toEqual(['slides']);
    expect(phrasesOf({ need: 'b', queries: ['a'] })).toEqual(['a', 'b']);
  });

  it('trims, drops empties and repeats, and keeps four', () => {
    expect(phrasesOf({ queries: ['  a ', 'a', '', 3, null], query: 'a' })).toEqual(['a']);
    expect(phrasesOf({ queries: ['a', 'b', 'c'], query: 'd', need: 'e' })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('finds nothing to search in a call without words', () => {
    expect(phrasesOf({})).toEqual([]);
    expect(phrasesOf({ limit: 5, domain: 'video', foo: 'bar' })).toEqual([]);
  });
});
