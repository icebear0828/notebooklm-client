import { describe, it, expect, vi } from 'vitest';
import {
  listModelOptions,
  listNotebookToolsets,
  setNotebookToolsetEnabled,
  setNotebookWebSearch,
  listToolsetPreferences,
  getQuotaSummary,
} from '../src/api.js';
import { saveComic } from '../src/download.js';
import { NB_RPC, CHAT_USER_CONFIG } from '../src/rpc-ids.js';

function wrapEnvelope(rpcId: string, inner: unknown): string {
  return ")]}'\n999\n" + JSON.stringify([['wrb.fr', rpcId, JSON.stringify(inner), null]]);
}

describe('listModelOptions', () => {
  it('calls EnujNd with CHAT_USER_CONFIG and parses available models', async () => {
    const callRpc = vi.fn(async () =>
      wrapEnvelope(NB_RPC.LIST_MODEL_OPTIONS, [
        [
          ['models/gemini-4-pro', 'Gemini 4', null, 'Advanced reasoning'],
          ['models/gemini-4-flash', 'Fast', null, 'Quick answers'],
        ],
        'models/gemini-4-pro',
      ]),
    );

    const res = await listModelOptions(callRpc);
    expect(callRpc).toHaveBeenCalledWith(
      NB_RPC.LIST_MODEL_OPTIONS,
      [[...CHAT_USER_CONFIG]],
      '/',
    );
    expect(res.defaultModel).toBe('models/gemini-4-pro');
    expect(res.models).toHaveLength(2);
    expect(res.models[0]!.displayName).toBe('Gemini 4');
  });
});

describe('ToolManagementService (Web search toggle & connected apps)', () => {
  const sampleToolsetsPayload = [
    [
      [
        'notebooks/nb-1/toolsetPreferences/web_search',
        1,
        1,
        [
          'toolsets/web_search',
          ['toolsets/web_search', ['Web', 'Search the web', 'https://icon/web.svg']],
          null,
          1,
          1,
        ],
      ],
      [
        'notebooks/nb-1/toolsetPreferences/google_drive',
        2,
        2,
        [
          'toolsets/google_drive',
          ['toolsets/google_drive', ['Google Drive', 'Search Drive', 'https://icon/drive.svg']],
          null,
          1,
          1,
        ],
      ],
    ],
  ];

  it('listNotebookToolsets calls EEr8Nb with notebooks/<id>', async () => {
    const callRpc = vi.fn(async () =>
      wrapEnvelope(NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES, sampleToolsetsPayload),
    );

    const toolsets = await listNotebookToolsets(callRpc, 'nb-1');
    expect(callRpc).toHaveBeenCalledWith(
      NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES,
      ['notebooks/nb-1'],
      '/notebook/nb-1',
    );
    expect(toolsets).toHaveLength(2);
    expect(toolsets[0]!.id).toBe('web_search');
    expect(toolsets[0]!.enabled).toBe(true);
    expect(toolsets[1]!.id).toBe('google_drive');
    expect(toolsets[1]!.enabled).toBe(false);
  });

  it('setNotebookToolsetEnabled calls wT2zQ with 1 (enable) or 2 (disable)', async () => {
    const callRpc = vi.fn(async () => wrapEnvelope(NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE, []));

    await setNotebookToolsetEnabled(callRpc, 'nb-1', 'web_search', false);
    expect(callRpc).toHaveBeenLastCalledWith(
      NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE,
      [['notebooks/nb-1/toolsetPreferences/web_search', 2]],
      '/notebook/nb-1',
    );

    await setNotebookToolsetEnabled(callRpc, 'nb-1', 'notebooks/nb-1/toolsetPreferences/web_search', true);
    expect(callRpc).toHaveBeenLastCalledWith(
      NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE,
      [['notebooks/nb-1/toolsetPreferences/web_search', 1]],
      '/notebook/nb-1',
    );
  });

  it('setNotebookWebSearch dynamically resolves the web toolset and toggles it', async () => {
    const callRpc = vi.fn(async (rpcId: string) => {
      if (rpcId === NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES) {
        return wrapEnvelope(rpcId, sampleToolsetsPayload);
      }
      return wrapEnvelope(rpcId, []);
    });

    const updated = await setNotebookWebSearch(callRpc, 'nb-1', false);
    expect(updated.id).toBe('web_search');
    expect(updated.enabled).toBe(false);
    expect(callRpc).toHaveBeenCalledWith(
      NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE,
      [['notebooks/nb-1/toolsetPreferences/web_search', 2]],
      '/notebook/nb-1',
    );
  });

  it('setNotebookWebSearch resolves localized web toolset with UUID id via iconUrl', async () => {
    const localizedPayload = [
      [
        [
          'notebooks/nb-zh/toolsetPreferences/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31',
          null,
          1,
          [
            'toolsets/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31/preference',
            [
              'toolsets/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31',
              ['网页', '搜索网络并读取网页', 'https://www.gstatic.com/tailwind/_/static/external_logos/web_search_logo.png'],
            ],
            1,
            null,
            1,
          ],
        ],
      ],
    ];
    const callRpc = vi.fn(async (rpcId: string) => {
      if (rpcId === NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES) {
        return wrapEnvelope(rpcId, localizedPayload);
      }
      return wrapEnvelope(rpcId, []);
    });

    const updated = await setNotebookWebSearch(callRpc, 'nb-zh', false);
    expect(updated.id).toBe('7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31');
    expect(updated.displayName).toBe('网页');
    expect(updated.enabled).toBe(false);
    expect(callRpc).toHaveBeenCalledWith(
      NB_RPC.UPDATE_NOTEBOOK_TOOLSET_PREFERENCE,
      [['notebooks/nb-zh/toolsetPreferences/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31', 2]],
      '/notebook/nb-zh',
    );
  });

  it('setNotebookWebSearch throws cleanly when no web toolset is exposed for the notebook', async () => {
    const callRpc = vi.fn(async () => wrapEnvelope(NB_RPC.LIST_NOTEBOOK_TOOLSET_PREFERENCES, [[]]));
    await expect(setNotebookWebSearch(callRpc, 'nb-1', false)).rejects.toThrow(/Web search toolset not found/);
  });

  it('listToolsetPreferences calls WW9MQ with empty payload', async () => {
    const callRpc = vi.fn(async () =>
      wrapEnvelope(NB_RPC.LIST_TOOLSET_PREFERENCES, [
        [['toolsets/web_search', ['toolsets/web_search', ['Web', 'Desc', '']], null, 1, 1]],
      ]),
    );
    const prefs = await listToolsetPreferences(callRpc);
    expect(callRpc).toHaveBeenCalledWith(NB_RPC.LIST_TOOLSET_PREFERENCES, [], '/');
    expect(prefs).toHaveLength(1);
    expect(prefs[0]!.id).toBe('web_search');
  });
});

describe('getQuotaSummary', () => {
  it('calls EylDcb with CHAT_USER_CONFIG and parses windows and action cost statuses', async () => {
    const callRpc = vi.fn(async () =>
      wrapEnvelope(NB_RPC.LIST_QUOTA_SUMMARY, [
        1,
        [[null, null, null, null, 1, [1796950800, 0], 25, 75]],
        null,
        [[16, true, null, 1, 1, 0.04]],
      ]),
    );

    const summary = await getQuotaSummary(callRpc);
    expect(callRpc).toHaveBeenCalledWith(
      NB_RPC.LIST_QUOTA_SUMMARY,
      [[...CHAT_USER_CONFIG]],
      '/',
    );
    expect(summary.windows).toHaveLength(1);
    expect(summary.windows[0]!.percentageUsed).toBe(25);
    expect(summary.windows[0]!.percentageRemaining).toBe(75);
    expect(summary.actions).toHaveLength(1);
    expect(summary.actions[0]!.allowed).toBe(true);
    expect(summary.actions[0]!.label).toBe('Chat (Agentic / Gemini 4)');
    expect(summary.actions[0]!.costTier).toBe(1);
    expect(summary.actions[0]!.estimatedCostPercent).toBe(0.04);
    expect(summary.actions[0]!.estimatedRunsPerWindow).toBe(2500);
  });
});

describe('saveComic', () => {
  it('downloads comic PDF from metadata[38][3] and panel images from metadata[38][2]', async () => {
    const meta = new Array<unknown>(39).fill(null);
    meta[0] = 'comic-art-1';
    meta[2] = 12;
    meta[38] = [
      ['prompt', 'en', 6],
      'My Comic',
      [
        [['https://lh3.googleusercontent.com/comic-panel-1', 1024, 1024], 'Panel 1'],
        [['https://lh3.googleusercontent.com/comic-panel-2', 1024, 1024], 'Panel 2'],
      ],
      'https://lh3.googleusercontent.com/comic-full.pdf',
    ];

    const callRpc = vi.fn(async () => wrapEnvelope(NB_RPC.GET_INTERACTIVE_HTML, [meta]));
    const download = vi.fn(async (_url: string, dir: string, filename: string) => `${dir}/${filename}`);

    const result = await saveComic(callRpc, download, 'comic-art-1', '/tmp/comics');
    expect(result.pdfPath).toMatch(/^\/tmp\/comics\/comic_\d+\.pdf$/);
    expect(result.imagePaths).toHaveLength(2);
    expect(download).toHaveBeenCalledWith('https://lh3.googleusercontent.com/comic-full.pdf', '/tmp/comics', expect.stringMatching(/\.pdf$/));
    expect(download).toHaveBeenCalledWith('https://lh3.googleusercontent.com/comic-panel-1', '/tmp/comics', expect.stringMatching(/_panel_1\.png$/));
  });
});
