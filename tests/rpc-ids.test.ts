import { describe, it, expect } from 'vitest';
import { ARTIFACT_TYPE, NB_RPC, NB_URLS, DEFAULT_USER_CONFIG, CHAT_USER_CONFIG, isNotebookHost } from '../src/rpc-ids.js';

describe('NB_RPC', () => {
  it('contains valid and non-empty RPC strings', () => {
    for (const [key, value] of Object.entries(NB_RPC)) {
      expect(typeof value).toBe('string');
      expect(value.length).toBeGreaterThan(0);
      expect(key).toMatch(/^[A-Z_]+$/);
    }
  });

  it('includes newly supported upstream RPCs', () => {
    // Account and Quota
    expect(NB_RPC.GET_ACCOUNT).toBe('SatQRc');
    expect(NB_RPC.LIST_QUOTA_SUMMARY).toBe('EylDcb');
    expect(NB_RPC.GET_QUOTA).toBe('gzAChb');

    // Models
    expect(NB_RPC.LIST_MODEL_OPTIONS).toBe('EnujNd');

    // Toolsets / Web Search Toggle
    expect(NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES).toBe('EEr8Nb');
    expect(NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE).toBe('wT2zQ');
    expect(NB_RPC.LIST_TOOLSET_PREFERENCES).toBe('WW9MQ');
    expect(NB_RPC.UPDATE_TOOLSET_PREFERENCE).toBe('FNCTPd');
    expect(NB_RPC.LIST_TOOLSETS).toBe('x2nnmc');

    // Notebooks
    expect(NB_RPC.COPY_NOTEBOOK).toBe('te3DCe');

    // Sources
    expect(NB_RPC.ADD_SOURCES_ASYNC).toBe('X1snv');
    expect(NB_RPC.APPEND_SOURCE).toBe('QsNTEd');
    expect(NB_RPC.COPY_SOURCES).toBe('R27wvc');
    expect(NB_RPC.RETRIEVE_RELEVANT_CHUNKS).toBe('ASU5Oe');

    // Labels & Collections
    expect(NB_RPC.CREATE_LABEL).toBe('agX4Bc');
    expect(NB_RPC.LIST_LABELS).toBe('I3xc3c');
    expect(NB_RPC.UPDATE_LABEL).toBe('le8sX');
    expect(NB_RPC.DELETE_LABEL).toBe('GyzE7e');

    // Artifacts
    expect(NB_RPC.RETRY_ARTIFACT).toBe('Rytqqe');
    expect(NB_RPC.COPY_ARTIFACTS).toBe('mKDdke');

    // Chat and Research
    expect(NB_RPC.CANCEL_RESEARCH).toBe('Zbrupe');
    expect(NB_RPC.DISCOVER_SOURCES).toBe('Es3dTe');
    expect(NB_RPC.GET_CHAT_SESSION_STATUS).toBe('oXwmh');
    expect(NB_RPC.CANCEL_GENERATION).toBe('XgrPMd');
    expect(NB_RPC.SUGGEST_NEXT_STEPS).toBe('OcvKNc');
    expect(NB_RPC.BATCH_GET_CHAT_TURNS).toBe('jdjZ0c');
  });

  it('uses notebook.google.com endpoints and keeps RotateCookies', () => {
    expect(NB_URLS.BASE).toBe('https://notebook.google.com');
    expect(NB_URLS.DASHBOARD).toBe('https://notebook.google.com/');
    expect(NB_URLS.BATCH_EXECUTE).toBe('https://notebook.google.com/_/LabsTailwindUi/data/batchexecute');
    expect(NB_URLS.CHAT_STREAM).toBe('https://notebook.google.com/_/LabsTailwindUi/data/google.internal.labs.tailwind.orchestration.v1.LabsTailwindOrchestrationService/GenerateFreeFormStreamed');
    expect(NB_URLS.UPLOAD).toBe('https://notebook.google.com/upload/_/');
    expect(NB_URLS.ROTATE_COOKIES).toBe('https://accounts.google.com/RotateCookies');
  });

  it('defines new artifact types including Comic', () => {
    expect(ARTIFACT_TYPE.FANTASY_MAP).toBe(6);
    expect(ARTIFACT_TYPE.FILE).toBe(10);
    expect(ARTIFACT_TYPE.INTERACTIVE_REPORT).toBe(11);
    expect(ARTIFACT_TYPE.COMIC).toBe(12);
  });

  it('exposes updated user config tuples', () => {
    expect(DEFAULT_USER_CONFIG[4]).toEqual([[1, 25, 4, 8, 10, 14, 2, 3, 6]]);
    expect(CHAT_USER_CONFIG).toEqual([2, null, [1], [1, null, null, null, null, null, null, null, null, null, [1, 3]]]);
  });

  it('isNotebookHost accepts both notebook.google.com and notebooklm.google.com only', () => {
    expect(isNotebookHost('https://notebook.google.com/')).toBe(true);
    expect(isNotebookHost('https://notebook.google.com/notebook/abc')).toBe(true);
    expect(isNotebookHost('https://notebooklm.google.com/')).toBe(true);
    expect(isNotebookHost('notebook.google.com')).toBe(true);
    expect(isNotebookHost('notebooklm.google.com')).toBe(true);
    expect(isNotebookHost('https://accounts.google.com/')).toBe(false);
    expect(isNotebookHost('https://notebook.google.com.evil.com/')).toBe(false);
    expect(isNotebookHost('not a url')).toBe(false);
  });
});
